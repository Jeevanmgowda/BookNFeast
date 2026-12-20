const express = require('express')
const path = require('path')
const bcrypt = require('bcryptjs')
const { randomUUID, randomBytes, createHash } = require('crypto')
const { getDb, initialize } = require('./db')

const { preview, confirm, options, check, clean } = require('./actions')
const { answer } = require('./insights')
const app = express()
app.disable('x-powered-by')
// Same policy as vercel.json. Inline styles stay allowed for chart and card sizing.
const csp =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https: data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
const hash = (s) => createHash('sha256').update(s).digest('hex')
const route = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req, res))
  } catch (e) {
    next(e)
  }
}
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  })
  next()
})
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
    // Rooms in maintenance are not bookable, so they must not set the public
    // "from" price or appear as an available room type.
    const rooms = await db.collection('rooms').find({ status: { $ne: 'maintenance' } }).toArray()
    const types = {}
    for (const r of rooms) {
      const t = (types[r.type] ||= { type: r.type, from: r.pricePerNight, capacity: r.capacity, rooms: 0, amenities: r.amenities || '' })
      t.from = Math.min(t.from, r.pricePerNight)
      t.capacity = Math.max(t.capacity, r.capacity)
      t.rooms++
    }
    const menu = await db.collection('menuItems').find({ available: true }).toArray()
    return {
      rooms: Object.values(types).sort((a, b) => a.from - b.from),
      menu: menu.map(({ name, category, price, description, veg }) => ({ name, category, price, description: description || '', veg: typeof veg === 'boolean' ? veg : null })),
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
async function newHash(password) {
  check(
    typeof password === 'string' && password.length >= 10 && Buffer.byteLength(password) <= 72,
    'Use 10–72 password characters',
  )
  return bcrypt.hash(password, 12)
}
function validName(username) {
  username = clean(username).toLowerCase()
  check(/^[a-z0-9_.@-]{3,80}$/.test(username), 'Use a valid username of at least three letters')
  return username
}
// Sign-in choice to the roles it accepts.
const portals = { guest: ['guest'], manager: ['manager'], staff: ['desk', 'service'] }
const portalOf = (role) => Object.keys(portals).find((k) => portals[k].includes(role))
// Rename an account everywhere its username is copied.
async function rename(db, id, username) {
  username = validName(username)
  await db.collection('users').updateOne({ id }, { $set: { username } })
  await db.collection('sessions').updateMany({ id }, { $set: { username } })
  await db.collection('staff').updateMany({ userId: id }, { $set: { name: username } })
  return username
}
async function userRecord(db, username, password, role) {
  username = validName(username)
  const user = { id: randomUUID(), username, role, hash: await newHash(password) }
  await db.collection('users').insertOne(user)
  return user
}
const cookie = (req) =>
  req.headers.cookie
    ?.split('; ')
    .find((x) => x.startsWith('bnf='))
    ?.slice(4) || ''
const { identity, state, catalog, availability, edit, remove, history } = require('./operations')
const { exportReport } = require('./export')
const { search } = require('./search')
// Vercel sets x-vercel-forwarded-for itself; elsewhere a client could fake that header, so use the socket.
const address = (req) => String((process.env.VERCEL && req.headers['x-vercel-forwarded-for']) || req.socket.remoteAddress || '').split(',')[0].trim()
// Counters in 15-minute windows, stored in loginAttempts under a key such as "name|address".
const WINDOW_MS = 900000
async function tooMany(db, key, max) {
  const r = await db.collection('loginAttempts').findOne({ username: key })
  return !!r && r.start > Date.now() - WINDOW_MS && r.count >= max
}
async function bump(db, key) {
  const c = db.collection('loginAttempts')
  const r = await c.findOne({ username: key })
  const fresh = !(r?.start > Date.now() - WINDOW_MS)
  const next = { count: fresh ? 1 : r.count + 1, start: fresh ? Date.now() : r.start }
  if (r) await c.updateOne({ username: key }, { $set: next })
  // A parallel request may have created the row first; losing one count is fine.
  else await c.insertOne({ username: key, ...next }).catch((e) => { if (e.code !== 11000) throw e })
}
api.post(
  '/login',
  route(async (req, res) => {
    const { db } = req,
      { username, password, register, portal } = req.body
    check(await db.collection('rooms').indexExists('number_1'), 'Run database setup first', 503)
    let u
    const ip = address(req)
    if (register) {
      // Caps scripted sign-ups from one address: 10 per 15 minutes.
      check(!(await tooMany(db, 'signup:' + ip, 10)), 'Too many new accounts from this network. Try again in 15 minutes.', 429)
      await bump(db, 'signup:' + ip)
      u = await userRecord(db, username, password, 'guest')
    } else {
      const name = clean(username).toLowerCase()
      // Failures count per username and address, so a stranger cannot lock an account for everyone,
      // and per address, so one network cannot try passwords across many accounts.
      const userKey = name + '|' + ip,
        ipKey = 'ip:' + ip
      check(!(await tooMany(db, userKey, 5)) && !(await tooMany(db, ipKey, 30)), 'Too many failed sign-ins. Try again in 15 minutes.', 429)
      u = await db.collection('users').findOne({ username: name })
      const ok = u && u.active !== false && typeof password === 'string' && (await bcrypt.compare(password, u.hash))
      if (!ok) {
        await bump(db, userKey)
        await bump(db, ipKey)
      } else await db.collection('loginAttempts').deleteMany({ username: userKey })
      check(ok, 'Check username and password', 401)
      // The choice never grants a role: it only has to match the account's own.
      if (portals[portal] && !portals[portal].includes(u.role))
        check(false, `This is a ${{ guest: 'guest', manager: 'manager', staff: 'staff' }[portalOf(u.role)]} account. Choose ${{ guest: 'Guest', manager: 'Manager', staff: 'Staff' }[portalOf(u.role)]} to sign in.`, 403)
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
// The guest site asks this on every page load. It answers 200 for signed-out visitors (user: null)
// instead of the 401 that /state gives, so a normal visit logs no error in the browser console.
api.get(
  '/session',
  route(async (req) => {
    const user = await req.db.collection('sessions').findOne({ token: hash(cookie(req)), expires: { $gt: new Date() } })
    return user ? state({ user, db: req.db }) : { user: null }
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
    // Signing out ends the user's sessions on every device.
    await req.db.collection('sessions').deleteMany({ id: req.user.id })
    res.clearCookie('bnf')
    return { ok: true }
  }),
)
api.post(
  '/password',
  route(async ({ db, user, body }) => {
    const u = await db.collection('users').findOne({ id: user.id })
    check(typeof body.current === 'string' && (await bcrypt.compare(body.current, u.hash)), 'Current password is wrong', 403)
    await db.collection('users').updateOne({ id: u.id }, { $set: { hash: await newHash(body.password) } })
    await db.collection('sessions').deleteMany({ id: u.id, sessionId: { $ne: user.sessionId } })
    return { ok: true }
  }),
)
// Your own account: change your username (needs your password) or sign out your other devices.
api.post(
  '/account',
  route(async ({ db, user, body }) => {
    if (body.action === 'sessions') {
      await db.collection('sessions').deleteMany({ id: user.id, sessionId: { $ne: user.sessionId } })
      return { ok: true }
    }
    check(body.action === 'username')
    const u = await db.collection('users').findOne({ id: user.id })
    check(typeof body.current === 'string' && (await bcrypt.compare(body.current, u.hash)), 'Current password is wrong', 403)
    return { username: await rename(db, u.id, body.username) }
  }),
)
// Manager actions on staff accounts: reset a password, rename, or switch an account off and on.
api.post(
  '/staff',
  route(async ({ db, user, body }) => {
    check(user.role === 'manager', 'Access denied', 403)
    const id = clean(body.userId)
    check(id !== user.id, 'Use Change password for your own account')
    const target = await db.collection('users').findOne({ id })
    check(target && target.role !== 'guest', 'Staff account not found', 404)
    if (body.action === 'reset') await db.collection('users').updateOne({ id }, { $set: { hash: await newHash(body.password) } })
    else if (body.action === 'rename') await rename(db, id, body.username)
    else {
      check(['deactivate', 'activate'].includes(body.action))
      const active = body.action === 'activate'
      await db.collection('users').updateOne({ id }, { $set: { active } })
      await db.collection('staff').updateOne({ userId: id }, { $set: { active } })
    }
    await db.collection('sessions').deleteMany({ id })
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
  route(async (req) => {
    // The assistant can call the paid Groq API, so cap it per signed-in user:
    // 20 questions per 15 minutes. The local built-in answers are free, but the
    // same endpoint serves both, so the limit covers every call.
    const key = 'assistant:' + req.user.id
    check(!(await tooMany(req.db, key, 20)), 'Too many assistant questions. Try again in 15 minutes.', 429)
    await bump(req.db, key)
    return answer(clean(req.body.message), await state(req), req.user)
  }),
)
api.post('/catalog',route(req=>catalog(req,userRecord)))
api.post('/availability',route(availability))
api.post('/catalog/edit', route(edit))
api.post('/catalog/delete', route(remove))
api.post('/history', route(history))
api.post('/export', route(exportReport))
api.post('/search', route(search))
api.use((req, res) => res.status(404).json({ error: 'Unknown endpoint' }))
app.use((e, req, res, next) => {
  // Body-parser failures carry a type and a 4xx status. They are the caller's
  // mistake, not a database outage, so answer with a message that says so.
  if (e.type === 'entity.parse.failed')
    return res.status(400).json({ error: 'Send valid JSON in the request body.' })
  if (e.type === 'entity.too.large')
    return res.status(413).json({ error: 'Request body is too large.' })
  const bad = e.status && e.status < 500
  if (!bad && e.code !== 11000) console.error(req.method, req.path, e)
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


