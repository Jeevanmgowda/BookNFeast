const { Pool } = require('pg')
const bcrypt = require('bcrypt')
const { randomUUID } = require('crypto')
require('dotenv').config({ path: require('path').join(__dirname, '.env') })

// Postgres store. Each collection is a table of JSONB documents in one schema,
// behind a small document-style query API used by actions.js and operations.js.
let pool
function connect() {
  const url = process.env.DATABASE_URL
  if (!url) throw Error('Set DATABASE_URL first')
  if (!pool) {
    // Small pool per instance: on Vercel each function instance has its own, so the total stays
    // within Neon's limits; use Neon's pooled (-pooler) address in production.
    // Opening a connection takes about six round trips (TCP, TLS, sign-in): over a second when the
    // database is in another region. A long-running server therefore keeps its connections for ten
    // minutes, and two of them for good; keep-alive packets notice a dead one. Idle connections do
    // not stop Neon from scaling to zero. Vercel freezes idle instances, so there they close soon.
    pool = new Pool({
      connectionString: url,
      max: 5,
      connectionTimeoutMillis: 5000,
      ...(process.env.VERCEL ? { idleTimeoutMillis: 10000 } : { idleTimeoutMillis: 600000, min: 2, keepAlive: true, keepAliveInitialDelayMillis: 30000 }),
    })
    pool.on('error', (error) => console.error('Unexpected error on idle PostgreSQL client:', error))
  }
  return pool
}
// Transient failures worth one more try: the connection could not be made (Neon waking from
// scale-to-zero, a pool timeout, a refused connection) or was dropped by the server.
const NOT_SENT = /timeout exceeded when trying to connect|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|57P03/
const DROPPED = /ECONNRESET|EPIPE|ETIMEDOUT|Connection terminated|57P01|08000|08003|08006/
const transient = (e) => (NOT_SENT.test(e.message + ' ' + e.code) ? 'not-sent' : DROPPED.test(e.message + ' ' + e.code) ? 'dropped' : null)
async function run(session, sql, params = []) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await (session?.client || connect()).query(sql, params)
      return { rows: r.rows, count: r.rowCount }
    } catch (e) {
      if (e.code === '23505') e.code = 11000 // unique violation: callers treat it as a conflict
      // Retry once, after a short pause, outside transactions only. A query that never reached the
      // server is safe to repeat; one cut off midway is repeated only if it just reads.
      const kind = !session && attempt === 1 && transient(e)
      if (kind === 'not-sent' || (kind === 'dropped' && /^\s*SELECT\b/i.test(sql))) {
        require('./logger').warn('db retry', { reason: kind, code: e.code })
        await new Promise((r) => setTimeout(r, 200))
        continue
      }
      throw e
    }
  }
}
const quote = (s) => '"' + s + '"'
const ops = { $gt: '>', $gte: '>=', $lt: '<', $lte: '<=' }
// Translate the filter shapes the app uses into SQL over the doc column.
// Field names are written into the SQL as literals, never as parameters, so the planner can use
// the expression indexes below (an index on doc->>'token' only serves a query that says
// doc->>'token'). Names come from code, not from requests; field() still refuses anything but a
// plain identifier.
const field = (k) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(k)) throw Error('Unsupported field name')
  return "doc->>'" + k + "'"
}
function where(filter = {}, params) {
  const add = (v) => '$' + params.push(v)
  const equal = {},
    parts = []
  for (const [k, v] of Object.entries(filter)) {
    if (k === '_id') parts.push('_id = ' + add(v))
    else if (v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v))
      for (const [op, x] of Object.entries(v)) {
        if (op === '$in') {
          parts.push(add(JSON.stringify(x)) + '::jsonb @> jsonb_build_array(' + field(k).replace('->>', '->') + ')')
          // As below: the text comparison lets an index answer, the containment test keeps the exact match.
          if (x.every((i) => typeof i === 'string')) parts.push(field(k) + ' = ANY(' + add(x) + '::text[])')
        }
        else if (op === '$regex') parts.push(field(k) + ' ~ ' + add(x))
        else if (op === '$ne') parts.push(field(k) + ' IS DISTINCT FROM ' + add(String(x)))
        else if (ops[op]) {
          const f = '(' + field(k) + ')'
          if (typeof x === 'number') parts.push(f + '::numeric ' + ops[op] + ' ' + add(x))
          else if (x instanceof Date) parts.push(f + '::timestamptz ' + ops[op] + ' ' + add(x.toISOString()) + '::timestamptz')
          else parts.push(f + ' ' + ops[op] + ' ' + add(String(x)))
        } else throw Error('Unsupported filter ' + op)
      }
    else {
      // Text equality lets an index answer; the containment test below keeps the exact JSON
      // match (a number 2 does not equal the string "2").
      if (typeof v === 'string' || typeof v === 'number') parts.push(field(k) + ' = ' + add(String(v)))
      equal[k] = v
    }
  }
  if (Object.keys(equal).length) parts.push('doc @> ' + add(JSON.stringify(equal)) + '::jsonb')
  return parts.join(' AND ') || 'true'
}
function read(row, projection) {
  const doc = { ...row.doc }
  if (projection?._id !== 0) doc._id = row._id
  // JSONB has no date type; the app compares expires against Date objects.
  if (typeof doc.expires === 'string') doc.expires = new Date(doc.expires)
  return doc
}
// Counts the writes this process made to each table, so a cached read can tell that it is out of
// date (see /api/public in server.js). A write inside a transaction counts again once it commits.
const writes = {}
const wrote = (name, session) => {
  writes[name] = (writes[name] || 0) + 1
  session?.wrote?.add(name)
}
function database(schema) {
  function collection(name) {
    const table = quote(schema) + '.' + quote(name)
    const select = (opts, sql, filter, tail = '') => {
      const params = []
      return run(opts.session, sql + ' WHERE ' + where(filter, params) + tail, params)
    }
    const write = async (session, sql, params) => {
      const r = await run(session, sql, params)
      wrote(name, session)
      return r
    }
    return {
      find(filter, opts = {}) {
        let order = '_id',
          limit = 0
        return {
          // shortcut: sorts compare text, enough for the ISO dates the app sorts by.
          sort(spec) {
            const [[k, dir]] = Object.entries(spec)
            const field = "doc->>'" + k.replace(/\W/g, '') + "'"
            order = dir < 0 ? field + ' DESC NULLS LAST, _id DESC' : field + ' ASC NULLS FIRST, _id'
            return this
          },
          limit(n) {
            limit = Number(n) || 0
            return this
          },
          projection: opts.projection,
          // The SQL of this query; its values are added to params. Used here and by batch().
          sql: (params) => `SELECT _id, doc FROM ${table} WHERE ${where(filter, params)} ORDER BY ${order}${limit ? ' LIMIT ' + limit : ''}`,
          async toArray() {
            const params = []
            const { rows } = await run(opts.session, this.sql(params), params)
            return rows.map((r) => read(r, opts.projection))
          },
        }
      },
      async findOne(filter, opts = {}) {
        const { rows } = await select(opts, `SELECT _id, doc FROM ${table}`, filter, ' LIMIT 1')
        return rows[0] ? read(rows[0], opts.projection) : null
      },
      async countDocuments(filter, opts = {}) {
        const { rows } = await select(opts, `SELECT count(*)::int AS n FROM ${table}`, filter)
        return rows[0].n
      },
      async insertOne(row, opts = {}) {
        const { _id, ...doc } = row
        const { rows } = await write(opts.session, `INSERT INTO ${table} (doc) VALUES ($1::jsonb) RETURNING _id`, [
          JSON.stringify(doc),
        ])
        return { insertedId: rows[0]._id }
      },
      async insertMany(items, opts = {}) {
        const sql = `INSERT INTO ${table} (doc) SELECT value FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY ORDER BY ordinality`
        await write(opts.session, sql, [JSON.stringify(items)])
      },
      async updateOne(filter, update, opts = {}) {
        if (Object.keys(update).some((k) => k !== '$set')) throw Error('Only $set updates are supported')
        const params = [JSON.stringify(update.$set)]
        const cond = where(filter, params)
        // The outer filter is rechecked after waiting on a row lock, which keeps conditional updates safe.
        const sql = `UPDATE ${table} SET doc = doc || $1::jsonb WHERE ${cond} AND _id = (SELECT _id FROM ${table} WHERE ${cond} LIMIT 1)`
        return { matchedCount: (await write(opts.session, sql, params)).count }
      },
      async updateMany(filter, update, opts = {}) {
        if (Object.keys(update).some((k) => k !== '$set')) throw Error('Only $set updates are supported')
        const params = [JSON.stringify(update.$set)]
        return { matchedCount: (await write(opts.session, `UPDATE ${table} SET doc = doc || $1::jsonb WHERE ${where(filter, params)}`, params)).count }
      },
      async deleteOne(filter, opts = {}) {
        const params = []
        const cond = where(filter, params)
        const sql = `DELETE FROM ${table} WHERE ${cond} AND _id = (SELECT _id FROM ${table} WHERE ${cond} LIMIT 1)`
        await write(opts.session, sql, params)
      },
      async deleteMany(filter, opts = {}) {
        const params = []
        await write(opts.session, `DELETE FROM ${table} WHERE ${where(filter, params)}`, params)
      },
      async indexExists(index) {
        const { rows } = await run(null, 'SELECT to_regclass($1) IS NOT NULL AS ok', [
          quote(schema) + '.' + quote(name + '_' + index),
        ])
        return rows[0].ok
      },
    }
  }
  const client = {
    async withSession(fn) {
      const conn = await connect().connect()
      try {
        const session = {
          client: conn,
          wrote: new Set(),
          async withTransaction(work) {
            await conn.query('BEGIN')
            try {
              const result = await work()
              await conn.query('COMMIT')
              for (const name of session.wrote) wrote(name)
              return result
            } catch (e) {
              await conn.query('ROLLBACK')
              throw e
            }
          },
        }
        return await fn(session)
      } finally {
        conn.release()
      }
    },
  }
  // Runs several find() queries in one round trip and returns their rows in the same order. Each
  // query becomes one JSON column, so values and row order are the same as with toArray().
  async function batch(finds, opts = {}) {
    const params = []
    const columns = finds.map((f, i) => `(SELECT json_agg(json_build_array(q._id::text, q.doc)) FROM (${f.sql(params)}) q) AS r${i}`)
    const { rows } = await run(opts.session, 'SELECT ' + columns.join(', '), params)
    return finds.map((f, i) => (rows[0]['r' + i] || []).map(([_id, doc]) => read({ _id, doc }, f.projection)))
  }
  // Inserts rows into several collections in one round trip: [[collection, row], ...]. All or none.
  async function insertAll(items, opts = {}) {
    const byName = {}
    for (const [name, row] of items) (byName[name] ||= []).push(row)
    const names = Object.keys(byName)
    const parts = names.map((name, i) => `i${i} AS (INSERT INTO ${quote(schema)}.${quote(name)} (doc) SELECT value FROM jsonb_array_elements($${i + 1}::jsonb) WITH ORDINALITY ORDER BY ordinality)`)
    await run(opts.session, `WITH ${parts.join(', ')} SELECT 1`, names.map((name) => JSON.stringify(byName[name])))
    for (const name of names) wrote(name, opts.session)
  }
  // Which database this deployment is connected to, as a short one-way hash: on Neon the branch's
  // timeline id (each branch has its own), elsewhere the cluster's system identifier. Lets anyone
  // confirm that a preview deployment uses its own branch, not production, without revealing ids.
  // `source` says which one was used: branches copied from one database share a system identifier,
  // so only a `neon-timeline` fingerprint can tell two Neon branches apart.
  async function fingerprint() {
    const { rows } = await run(null, "SELECT NULLIF(current_setting('neon.timeline_id', true), '') AS timeline, (SELECT system_identifier::text FROM pg_control_system()) AS cluster")
    const { timeline, cluster } = rows[0]
    return { id: require('crypto').createHash('sha256').update(String(timeline || cluster)).digest('hex').slice(0, 10), source: timeline ? 'neon-timeline' : 'system-identifier' }
  }
  // Changes whenever this process writes to one of the named tables.
  const version = (...names) => names.map((n) => writes[n] || 0).join('.')
  return { collection, batch, insertAll, version, client, schema, fingerprint, command: () => run(null, 'SELECT 1') }
}
// Schema name kept from the old live/demo split so existing data stays put.
async function getDb() {
  connect()
  return database('booknfeast_live')
}
async function close() {
  if (pool) await pool.end()
  pool = null
}
// Unique key per table. Index names end in _1 so the readiness check (number_1) finds them.
const keys = {
  users: 'username',
  sessions: 'token',
  rooms: 'number',
  tables: 'number',
  menuItems: 'name',
  bookings: 'id',
  orders: 'id',
  claims: 'slot',
  drafts: 'id',
  activity: 'id',
  guests: 'id',
  staff: 'id',
  reservations: 'id',
  loginAttempts: 'username',
}
// Lookup indexes for the fields the code filters on (see the find/findOne calls in actions.js,
// operations.js and server.js). Created with IF NOT EXISTS, so existing databases gain them on the
// next start without any data change.
const lookups = [
  ['bookings', 'checkIn'],
  ['bookings', 'owner'],
  ['bookings', 'roomId'],
  ['orders', 'completedAt'],
  ['orders', 'createdAt'],
  ['orders', 'owner'],
  ['orders', 'tableId'],
  ['reservations', 'date'],
  ['reservations', 'tableId'],
  ['claims', 'bookingId'],
  ['sessions', 'expires'],
  ['sessions', 'id'],
  ['users', 'id'],
  ['drafts', 'expires'],
]
async function initialize() {
  const db = await getDb()
  const s = quote(db.schema)
  await db.client.withSession((session) =>
    session.withTransaction(async () => {
      // Serialize concurrent cold starts creating the same objects.
      await run(session, 'SELECT pg_advisory_xact_lock(hashtext($1))', [db.schema])
      await run(session, `CREATE SCHEMA IF NOT EXISTS ${s}`)
      for (const [name, key] of Object.entries(keys)) {
        const t = s + '.' + quote(name)
        await run(session, `CREATE TABLE IF NOT EXISTS ${t} (_id bigserial PRIMARY KEY, doc jsonb NOT NULL)`)
        await run(session, `CREATE UNIQUE INDEX IF NOT EXISTS ${quote(name + '_' + key + '_1')} ON ${t} ((doc->>'${key}'))`)
      }
      for (const [name, key] of lookups)
        await run(session, `CREATE INDEX IF NOT EXISTS ${quote(name + '_' + key + '_i')} ON ${s}.${quote(name)} ((doc->>'${key}'))`)
    }),
  )
  const password = process.env.BNF_ADMIN_PASSWORD
  // Any manager counts: the first admin may have been renamed.
  if (!(await db.collection('users').findOne({ role: 'manager' }))) {
    if (!password || password.length < 12)
      throw Error('Set BNF_ADMIN_PASSWORD (12+ characters) before live initialization')
    await db.collection('users').insertOne({
      id: randomUUID(),
      username: 'admin',
      role: 'manager',
      hash: await bcrypt.hash(password, 12),
    })
  }
  await db.command()
}
// where() is exported for the unit tests (test-unit.js).
module.exports = { getDb, initialize, close, where }
