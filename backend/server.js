const express = require('express')
const path = require('path')
const bcrypt = require('bcrypt')
const { randomUUID, randomBytes, createHash } = require('crypto')
const { getDb, initialize } = require('./db')
const totp = require('./totp')

const { preview, confirm, options, check, clean } = require('./actions')
const { answer } = require('./insights')
const log = require('./logger')
const config = require('./config')
const app = express()
app.disable('x-powered-by')
// Settings are checked once per process. Malformed ones stop the API (503) until they are fixed;
// missing recommended ones are logged as warnings.
const settings = config.validate()
for (const w of settings.warnings) log.warn('config', { problem: w })
for (const e of settings.errors) log.error('config', { problem: e })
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
// Request ID: Vercel's own when there is one, so a line here matches Vercel's request log.
// Every API call gets one access-log line with method, path, status and time; never the body,
// query values, cookies or user names.
app.use((req, res, next) => {
  req.id = String(req.headers['x-vercel-id'] || randomUUID()).slice(0, 80)
  res.set('X-Request-Id', req.id)
  if (req.path.startsWith('/api/')) {
    const start = process.hrtime.bigint()
    res.on('finish', () =>
      log[res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info']('request', {
        requestId: req.id,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Number((process.hrtime.bigint() - start) / 100000n) / 10,
        role: req.user?.role,
        stage: config.stage(),
      }),
    )
  }
  next()
})
app.use((req, res, next) => {
  // Vercel adds HSTS itself; elsewhere (Render, a VM) the app sends it in production.
  if (config.production() && !process.env.VERCEL) res.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains')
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
// Same caching as vercel.json: CSS and JS addresses carry a content hash (?v=…, written by
// build-ui.js), so they can be cached for a year; photos for a week; pages are always revalidated.
const cacheFor = (res, file) =>
  res.set('Cache-Control', /[\\/](css|js)[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : /\.html$/.test(file) ? 'no-cache' : 'public, max-age=604800, stale-while-revalidate=86400')
app.use('/assets', express.static(path.join(__dirname, '../assets'), { setHeaders: cacheFor }))
app.use(express.static(path.join(__dirname, '../frontend'), { setHeaders: cacheFor }))
// Liveness: the process is up and its settings are valid. No database call, so it stays cheap.
app.get('/api/health', (req, res) => res.status(settings.errors.length ? 503 : 200).json({ ok: !settings.errors.length, service: 'booknfeast' }))
app.use('/api', (req, res, next) => {
  if (!settings.errors.length) return next()
  res.status(503).json({ error: 'The server is misconfigured. Check the deployment logs.', requestId: req.id })
})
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
// Readiness, for uptime monitors and deploy checks: the database answers and its tables exist.
// Public and read-only; it reports timings, not data.
app.get(
  '/api/ready',
  route(async (req, res) => {
    const start = Date.now()
    try {
      const db = await ready()
      await db.command({ ping: 1 })
      const schema = await db.collection('rooms').indexExists('number_1')
      if (!schema) res.status(503)
      return { ready: schema, database: 'up', schema: schema ? 'ok' : 'initialization required', branch: await db.fingerprint(), ms: Date.now() - start, stage: config.stage() }
    } catch (e) {
      log.error('ready', { requestId: req.id, error: e })
      res.status(503)
      return { ready: false, database: 'down', ms: Date.now() - start, stage: config.stage() }
    }
  }),
)
app.get(
  '/api/capabilities',
  route(async () => {
    const database = !!process.env.DATABASE_URL
    const f = config.flags()
    return { database, cloud: !!process.env.GROQ_API_KEY && f['assistant-cloud'], setup: database && !(await configured(await ready())), features: f }
  }),
)
// Public guest-site data: room types and the available menu, nothing personal.
// Every visitor asks for the same lists, so they are kept in memory. Any write to rooms or menu
// items by this process makes the copy out of date at once. Changes made elsewhere (SQL run by
// hand, a second server) show within a minute of traffic: after 60 s the copy is still served
// while a new one loads, after 10 minutes it is not used. Vercel runs many instances: no copy.
let listing
function publicLists(db) {
  const version = db.version('rooms', 'menuItems')
  const load = () => {
    const entry = { version, at: Date.now() }
    entry.data = loadPublicLists(db)
    return entry
  }
  if (process.env.VERCEL) return loadPublicLists(db)
  const age = Date.now() - (listing?.at ?? 0)
  if (!listing || listing.version !== version || age > 600000) {
    const entry = (listing = load())
    // A failed load is not kept; the next visitor tries again.
    entry.data.catch(() => listing === entry && (listing = null))
  } else if (age > 60000 && !listing.refreshing) {
    const old = listing,
      entry = load()
    old.refreshing = true
    entry.data.then(
      () => listing === old && (listing = entry),
      () => (old.refreshing = false),
    )
  }
  return listing.data
}
async function loadPublicLists(db) {
    // Rooms in maintenance are not bookable, so they must not set the public
    // "from" price or appear as an available room type.
    const [rooms, menu] = await db.batch([db.collection('rooms').find({ status: { $ne: 'maintenance' } }), db.collection('menuItems').find({ available: true })])
    const types = {}
    for (const r of rooms) {
      const t = (types[r.type] ||= { type: r.type, from: r.pricePerNight, capacity: r.capacity, rooms: 0, amenities: r.amenities || '' })
      t.from = Math.min(t.from, r.pricePerNight)
      t.capacity = Math.max(t.capacity, r.capacity)
      t.rooms++
    }
    return {
      rooms: Object.values(types).sort((a, b) => a.from - b.from),
      menu: menu.map(({ name, category, price, description, veg }) => ({ name, category, price, description: description || '', veg: typeof veg === 'boolean' ? veg : null })),
    }
}
app.get(
  '/api/public',
  route(async () => ({ features: { signup: config.flag('signup'), guestOrdering: config.flag('guest-ordering') }, ...(await publicLists(await ready())) })),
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
const { identity, state, catalog, availability, edit, remove, restore, history } = require('./operations')
const { exportReport } = require('./export')
const { search } = require('./search')
// Vercel sets x-vercel-forwarded-for itself; elsewhere a client could fake that header, so use the socket.
const address = (req) => String((process.env.VERCEL && req.headers['x-vercel-forwarded-for']) || req.socket.remoteAddress || '').split(',')[0].trim()
// Counters in 15-minute windows, stored in loginAttempts under a key such as "name|address".
const WINDOW_MS = 900000
const over = (r, max) => !!r && r.start > Date.now() - WINDOW_MS && r.count >= max
const tooMany = async (db, key, max) => over(await db.collection('loginAttempts').findOne({ username: key }), max)
async function bump(db, key) {
  const c = db.collection('loginAttempts')
  const r = await c.findOne({ username: key })
  const fresh = !(r?.start > Date.now() - WINDOW_MS)
  const next = { count: fresh ? 1 : r.count + 1, start: fresh ? Date.now() : r.start }
  if (r) await c.updateOne({ username: key }, { $set: next })
  // A parallel request may have created the row first; losing one count is fine.
  else await c.insertOne({ username: key, ...next }).catch((e) => { if (e.code !== 11000) throw e })
}
// Browser error reports (centralized error tracking without a third-party service): the pages
// send uncaught errors here and they land in the same searchable logs as server errors.
// Capped per address, trimmed, and stripped of anything but the message, source and stack.
api.post(
  '/client-error',
  route(async (req) => {
    const key = 'client-error:' + address(req)
    if (await tooMany(req.db, key, 20)) return { ok: false }
    await bump(req.db, key)
    const b = req.body || {}
    const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined)
    log.error('client', {
      requestId: req.id,
      message: text(b.message, 300),
      source: text(b.source, 200)?.replace(/[?#].*$/, ''),
      line: Number.isInteger(b.line) ? b.line : undefined,
      stack: text(b.stack, 1500),
      page: text(b.page, 60),
    })
    return { ok: true }
  }),
)
// Checks an authenticator code (each 30-second code works once) or uses up a recovery code.
// Both writes are conditional, so two requests racing with the same code cannot both pass.
async function secondStep(db, u, input) {
  const users = db.collection('users')
  const step = totp.verify(totp.open(u.totp), input, u.totpStep ?? -1)
  if (step != null) return (await users.updateOne({ id: u.id, totpStep: u.totpStep }, { $set: { totpStep: step } })).matchedCount === 1
  const left = (u.recovery || []).filter((h) => h !== totp.digest(input))
  if (left.length === (u.recovery || []).length) return false
  return (await users.updateOne({ id: u.id, totpStep: u.totpStep }, { $set: { recovery: left } })).matchedCount === 1
}
// The account each session cookie belonged to when last seen. Only a guess that saves a round
// trip: the page data is loaded for that account together with the session row, and thrown away
// unless the row is still there and matches. It never signs anyone in by itself.
const seen = new Map()
function remember(token, user) {
  if (seen.size >= 1000) seen.delete(seen.keys().next().value)
  seen.set(token, identity(user))
}
const sessionOf = (token) => ({ token, expires: { $gt: new Date() } })
// The page data for the request's session, or null when it is not signed in.
async function signedInState(req) {
  if (!cookie(req)) return null
  const { db } = req,
    token = hash(cookie(req)),
    guess = seen.get(token)
  if (guess) {
    const data = await state({ user: guess, db }, db.collection('sessions').find(sessionOf(token)))
    if (data) {
      req.user = guess
      return data
    }
    seen.delete(token)
  }
  const user = await db.collection('sessions').findOne(sessionOf(token))
  if (!user) return null
  req.user = user
  remember(token, user)
  return state({ user, db })
}
// The tables exist: asked until the first yes, then remembered.
let schemaReady = false
api.post(
  '/login',
  route(async (req, res) => {
    const { db } = req,
      { username, password, register, portal } = req.body
    schemaReady ||= await db.collection('rooms').indexExists('number_1')
    check(schemaReady, 'Run database setup first', 503)
    let u
    const ip = address(req)
    if (register) {
      // Caps scripted sign-ups from one address: 10 per 15 minutes.
      check(config.flag('signup'), 'New guest accounts are paused right now. Please try again later.', 503)
      check(!(await tooMany(db, 'signup:' + ip, 10)), 'Too many new accounts from this network. Try again in 15 minutes.', 429)
      await bump(db, 'signup:' + ip)
      u = await userRecord(db, username, password, 'guest')
    } else {
      const name = clean(username).toLowerCase()
      // Failures count per username and address, so a stranger cannot lock an account for everyone,
      // and per address, so one network cannot try passwords across many accounts.
      const userKey = name + '|' + ip,
        ipKey = 'ip:' + ip
      const attempts = (key) => db.collection('loginAttempts').find({ username: key }).limit(1)
      const [[byUser], [byIp], [found]] = await db.batch([attempts(userKey), attempts(ipKey), db.collection('users').find({ username: name }).limit(1)])
      check(!over(byUser, 5) && !over(byIp, 30), 'Too many failed sign-ins. Try again in 15 minutes.', 429)
      u = found
      const ok = u && u.active !== false && typeof password === 'string' && (await bcrypt.compare(password, u.hash))
      if (!ok) await Promise.all([bump(db, userKey), bump(db, ipKey)])
      check(ok, 'Check username and password', 401)
      // The choice never grants a role: it only has to match the account's own.
      if (portals[portal] && !portals[portal].includes(u.role))
        check(false, `This is a ${{ guest: 'guest', manager: 'manager', staff: 'staff' }[portalOf(u.role)]} account. Choose ${{ guest: 'Guest', manager: 'Manager', staff: 'Staff' }[portalOf(u.role)]} to sign in.`, 403)
      // Two-step sign-in: the password was right, so ask for the code. A wrong code counts as a
      // failed sign-in, under the same limits as a wrong password.
      if (u.totp) {
        if (!req.body.code) throw Object.assign(Error('Enter the 6-digit code from your authenticator app, or a recovery code.'), { status: 401, twoFactor: true })
        if (!(await secondStep(db, u, req.body.code))) {
          await bump(db, userKey)
          await bump(db, ipKey)
          throw Object.assign(Error('That code is not right. Codes change every 30 seconds.'), { status: 401, twoFactor: true })
        }
      }
      // Clear the failure count only once every step has passed.
      if (byUser) await db.collection('loginAttempts').deleteMany({ username: userKey })
    }
    // Expired rows are already refused everywhere, so removing them need not hold up the sign-in.
    // Vercel stops an instance once it has answered, so there it is awaited.
    const stale = { expires: { $lt: new Date() } }
    const sweep = Promise.all(['sessions', 'drafts'].map((c) => db.collection(c).deleteMany(stale))).catch((e) => log.warn('sweep', { requestId: req.id, error: e }))
    if (process.env.VERCEL) await sweep
    const token = randomBytes(32).toString('hex')
    await db
      .collection('sessions')
      .insertOne({
        ...identity(u),
        sessionId: randomUUID(),
        token: hash(token),
        expires: new Date(Date.now() + 28800000),
      })
    remember(hash(token), u)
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
  route(async (req) => (await signedInState(req)) || { user: null }),
)
api.get(
  '/state',
  route(async (req) => {
    const data = await signedInState(req)
    check(data, 'Please sign in again', 401)
    return data
  }),
)
api.use(async (req, res, next) => {
  try {
    req.user = cookie(req) && (await req.db.collection('sessions').findOne(sessionOf(hash(cookie(req)))))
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
// Two-step sign-in for your own account. Setting it up and turning it off both need your
// password; turning it off also needs a current code or a recovery code.
api.post(
  '/twofactor',
  route(async ({ db, user, body }) => {
    check(totp.available(), 'Two-step sign-in is not set up on this server', 503)
    const key = 'twofactor:' + user.id
    check(!(await tooMany(db, key, 10)), 'Too many tries. Try again in 15 minutes.', 429)
    const users = db.collection('users')
    const u = await users.findOne({ id: user.id })
    const password = async () => {
      const ok = typeof body.current === 'string' && (await bcrypt.compare(body.current, u.hash))
      if (!ok) await bump(db, key)
      check(ok, 'Current password is wrong', 403)
    }
    if (body.action === 'setup') {
      check(!u.totp, 'Two-step sign-in is already on')
      await password()
      const secret = totp.newSecret()
      await users.updateOne({ id: u.id }, { $set: { totpPending: totp.seal(secret) } })
      return { secret, uri: totp.uri(u.username, secret) }
    }
    if (body.action === 'enable') {
      check(u.totpPending && !u.totp, 'Start the setup again')
      const step = totp.verify(totp.open(u.totpPending), body.code)
      if (step == null) await bump(db, key)
      check(step != null, 'That code is not right. Check that the time on your phone is set automatically.')
      const { codes, hashes } = totp.recoveryCodes()
      await users.updateOne({ id: u.id }, { $set: { totp: u.totpPending, totpStep: step, recovery: hashes, totpPending: null } })
      await db.collection('sessions').deleteMany({ id: u.id, sessionId: { $ne: user.sessionId } })
      return { codes }
    }
    check(body.action === 'disable' && u.totp, 'Two-step sign-in is not on')
    await password()
    const ok = typeof body.code === 'string' && (await secondStep(db, u, body.code))
    if (!ok) await bump(db, key)
    check(ok, 'That code is not right', 403)
    await users.updateOne({ id: u.id }, { $set: { totp: null, totpStep: null, recovery: null, totpPending: null } })
    return { ok: true }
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
    // A reset is also how staff recover from a lost phone: it turns two-step sign-in off.
    if (body.action === 'reset')
      await db.collection('users').updateOne({ id }, { $set: { hash: await newHash(body.password), totp: null, totpStep: null, recovery: null, totpPending: null } })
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
api.post('/catalog/restore', route(restore))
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
  // Only real failures are logged as errors: refusals made on purpose (check() sets a status, such
  // as 503 for a paused feature) already show in the access log line.
  if (!e.status && e.code !== 11000 && !e.type) log.error('unhandled', { requestId: req.id, method: req.method, path: req.path, error: e })
  res
    .status(e.code === 11000 ? 409 : e.status || 503)
    .json({
      ...(e.twoFactor && { twoFactor: true }),
      error:
        e.code === 11000
          ? 'Already exists. Please refresh.'
          : bad && e.type == null
            ? e.message
            : e.status === 503 && e.message
              ? e.message
              : 'Something went wrong on our side. Please try again in a moment.',
      ...(!bad && e.code !== 11000 && { requestId: req.id }),
    })
})
// Opens two database connections and loads the public lists, so the first visitor after a start
// does not wait for them. If it fails the server still runs, and requests connect as usual.
async function warm() {
  if (!process.env.DATABASE_URL) return
  const db = await getDb()
  await Promise.all([db.command(), publicLists(db)])
}
// Outside Vercel: stop taking new connections on SIGTERM, let running requests finish, then close
// the database pool, so a redeploy does not cut requests off.
if (require.main === module) {
  const server = app.listen(process.env.PORT || 3000, () => {
    log.info('listening', { port: Number(process.env.PORT || 3000), stage: config.stage() })
    warm().catch((e) => log.warn('warm-up', { error: e }))
  })
  const stop = (signal) => {
    log.info('shutdown', { signal })
    server.close(() => require('./db').close().finally(() => process.exit(0)))
    setTimeout(() => process.exit(1), 10000).unref()
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
}
module.exports = app


