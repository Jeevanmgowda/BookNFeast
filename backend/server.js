const express = require('express')
const path = require('path')
const bcrypt = require('bcryptjs')
const { randomUUID, randomBytes, createHash } = require('crypto')
const { getDb, initialize } = require('./db')

const { preview, confirm, options, check, clean } = require('./actions')
const { answer } = require('./insights')
const app = express()
const hash = (s) => createHash('sha256').update(s).digest('hex')
const route = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req, res))
  } catch (e) {
    next(e)
  }
}
app.use(express.json({ limit: '24kb' }))
app.use('/assets', express.static(path.join(__dirname, '../assets')))
app.use(express.static(path.join(__dirname, '../frontend')))
app.get(
  '/api/health',
  route(async () => ({ ok: true, service: 'booknfeast' })),
)
// On Vercel, create tables and the admin user once per warm instance.
let setup
const ready = async () => {
  const db = await getDb()
  if (process.env.VERCEL && !process.env.BNF_SANDBOX) await (setup ||= initialize().catch((e) => ((setup = null), Promise.reject(e))))
  return db
}
const configured = async (db) => {
  for (const name of ['rooms', 'tables', 'menuItems']) if (!(await db.collection(name).countDocuments({}))) return false
  return true
}
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
app.get(
  '/api/capabilities',
  route(async () => {
    const database = !!process.env.DATABASE_URL
    return { database, cloud: !!process.env.GROQ_API_KEY, setup: database && !(await configured(await ready())) }
  }),
)
// Public guest-site data: room types and the available menu, nothing personal.
app.get(
  '/api/public',
  route(async () => {
    const db = await ready()
    const rooms = await db.collection('rooms').find({}).toArray()
    const types = {}
    for (const r of rooms) {
      const t = (types[r.type] ||= { type: r.type, from: r.pricePerNight, capacity: r.capacity, rooms: 0 })
      t.from = Math.min(t.from, r.pricePerNight)
      t.capacity = Math.max(t.capacity, r.capacity)
      t.rooms++
    }
    const menu = await db.collection('menuItems').find({ available: true }).toArray()
    return {
      rooms: Object.values(types).sort((a, b) => a.from - b.from),
      menu: menu.map(({ name, category, price }) => ({ name, category, price })),
    }
  }),
)
// A custom header forces a CORS preflight, so other sites cannot send these requests.
app.use('/api', async (req, res, next) => {
  try {
    check(req.headers['x-bnf'] === '1', 'Missing request header', 400)
    req.db = await ready()
    next()
  } catch (e) {
    next(e)
  }
})
const api = express.Router()
app.use('/api', api)
api.get(
  '/ready',
  route(async ({ db }) => {
    await db.command({ ping: 1 })
    const ready = await db.collection('rooms').indexExists('number_1')
    check(ready, 'Database initialization required', 503)
    return { ready }
  }),
)
async function userRecord(db, username, password, role) {
  username = clean(username).toLowerCase()
  check(/^[a-z0-9_.@-]{3,80}$/.test(username), 'Use a valid username of at least three letters')
  check(
    typeof password === 'string' && password.length >= 10 && Buffer.byteLength(password) <= 72,
    'Use 10–72 password characters',
  )
  const user = { id: randomUUID(), username, role, hash: await bcrypt.hash(password, 12) }
  await db.collection('users').insertOne(user)
  return user
}
const cookie = (req) =>
  req.headers.cookie
    ?.split('; ')
    .find((x) => x.startsWith('bnf='))
    ?.slice(4) || ''
const {identity,state,catalog,availability}=require('./operations')
api.post(
  '/login',
  route(async (req, res) => {
    const { db } = req,
      { username, password, register } = req.body
    check(await db.collection('rooms').indexExists('number_1'), 'Run database setup first', 503)
    let u
    if (register) u = await userRecord(db, username, password, 'guest')
    else {
      u = await db.collection('users').findOne({ username: clean(username).toLowerCase() })
      check(
        u && typeof password === 'string' && (await bcrypt.compare(password, u.hash)),
        'Check username and password',
        401,
      )
    }
    const stale = { expires: { $lt: new Date() } }
    await db.collection('sessions').deleteMany(stale)
    await db.collection('drafts').deleteMany(stale)
    const token = randomBytes(32).toString('hex')
    await db
      .collection('sessions')
      .insertOne({
        ...identity(u),
        sessionId: randomUUID(),
        token: hash(token),
        expires: new Date(Date.now() + 28800000),
      })
    res.cookie('bnf', token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: !!process.env.VERCEL || process.env.NODE_ENV === 'production',
      maxAge: 28800000,
    })
    return identity(u)
  }),
)
api.use(async (req, res, next) => {
  try {
    req.user = await req.db
      .collection('sessions')
      .findOne({ token: hash(cookie(req)), expires: { $gt: new Date() } })
    check(req.user, 'Please sign in again', 401)
    next()
  } catch (e) {
    next(e)
  }
})
api.post(
  '/logout',
  route(async (req, res) => {
    await req.db.collection('sessions').deleteOne({ _id: req.user._id })
    res.clearCookie('bnf')
    return { ok: true }
  }),
)
api.get('/state', route(state))
api.post(
  '/options',
  route((req) => options(req.db, req.body)),
)
api.post(
  '/preview',
  route((req) => preview(req.db, req.user, req.body)),
)
api.post(
  '/confirm',
  route((req) => confirm(req.db, req.user, req.body.id)),
)
api.post(
  '/assistant',
  route(async (req) => answer(clean(req.body.message), await state(req), req.user)),
)
api.post('/catalog',route(req=>catalog(req,userRecord)))
api.post('/availability',route(availability))
api.use((req, res) => res.status(404).json({ error: 'Unknown endpoint' }))
app.use((e, req, res, next) => {
  const bad = e.status && e.status < 500
  res
    .status(e.code === 11000 ? 409 : e.status || 503)
    .json({
      error:
        e.code === 11000
          ? 'Already exists. Please refresh.'
          : bad && e.type == null
            ? e.message
            : 'Service unavailable. Check database readiness before retrying.',
    })
})
if (require.main === module) app.listen(process.env.PORT || 3000, () => console.log('BookNFeast listening'))
module.exports = app


