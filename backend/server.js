const express = require('express')
const path = require('path')
const bcrypt = require('bcryptjs')
const { randomUUID, randomBytes, createHash } = require('crypto')
const { getDb, initialize } = require('./db')

const { preview, confirm, options, check, clean } = require('./actions')
const { answer } = require('./insights')
const app = express()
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
    const rooms = await db.collection('rooms').find({}).toArray()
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
// Client address for the per-IP sign-in throttle. Behind a proxy (Vercel) the
// first X-Forwarded-For entry is the caller; locally fall back to the socket.
const clientIp = (req) =>
  (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown'
// Per-IP failures allowed before the address is locked, over the same 15-minute
// window as the per-username limit. Higher than the per-username cap so a single
// account's lockout still triggers first, while spraying across many usernames
// from one address is caught.
const IP_FAIL_LIMIT = 20
const { identity, state, catalog, availability, edit, remove, history } = require('./operations')
api.post(
  '/login',
  route(async (req, res) => {
    const { db } = req,
      { username, password, register, portal } = req.body
    check(await db.collection('rooms').indexExists('number_1'), 'Run database setup first', 503)
    let u
    if (register) u = await userRecord(db, username, password, 'guest')
    else {
      const name = clean(username).toLowerCase()
      const attempts = db.collection('loginAttempts')
      const ipKey = 'ip:' + clientIp(req)
      const ipTries = await attempts.findOne({ username: ipKey })
      check(!(ipTries?.until > Date.now()), 'Too many failed sign-ins. Try again in 15 minutes.', 429)
      const tries = await attempts.findOne({ username: name })
      check(!(tries?.until > Date.now()), 'Too many failed sign-ins. Try again in 15 minutes.', 429)
      u = await db.collection('users').findOne({ username: name })
      const ok = u && u.active !== false && typeof password === 'string' && (await bcrypt.compare(password, u.hash))
      if (!ok) {
        // Count failures per username and per client IP, so one address cannot
        // spray guesses across many accounts. Both share the 15-minute window.
        const bump = async (key, prev, limit) => {
          const count = (prev && !prev.until ? prev.count : 0) + 1
          const next = { count, until: count >= limit ? Date.now() + 900000 : null }
          if (prev) await attempts.updateOne({ username: key }, { $set: next })
          else await attempts.insertOne({ username: key, ...next })
        }
        await bump(name, tries, 5)
        await bump(ipKey, ipTries, IP_FAIL_LIMIT)
      } else {
        if (tries) await attempts.deleteOne({ username: name })
        if (ipTries) await attempts.deleteOne({ username: ipKey })
      }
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
  route(async (req) => answer(clean(req.body.message), await state(req), req.user)),
)
api.post('/catalog',route(req=>catalog(req,userRecord)))
api.post('/availability',route(availability))
api.post('/catalog/edit', route(edit))
api.post('/catalog/delete', route(remove))
api.post('/history', route(history))
api.use((req, res) => res.status(404).json({ error: 'Unknown endpoint' }))
app.use((e, req, res, next) => {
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


