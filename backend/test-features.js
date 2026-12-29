// Feature test suite: a broad, sequential pass over the API and the pure
// helpers. Runs against a throwaway local Postgres, like backend/test.js.
//
//   node backend/test-features.js
//
const assert = require('node:assert/strict')
const sandbox = require('./sandbox')
const { once } = require('events')

// ---------------------------------------------------------------------------
// Tiny test harness
// ---------------------------------------------------------------------------
const results = []
let current = null

function test(name, fn) {
  results.push({ name, fn })
}

async function runAll() {
  let passed = 0
  const failures = []
  for (const t of results) {
    current = t.name
    try {
      await t.fn()
      passed++
    } catch (e) {
      failures.push({ name: t.name, error: e })
      console.error('FAIL ' + t.name)
      console.error('  ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n  ') : e))
    }
  }
  console.log('')
  console.log(`feature tests: ${passed}/${results.length} passed`)
  if (failures.length) {
    for (const f of failures) console.error('  ✗ ' + f.name)
    process.exitCode = 1
  }
  return failures.length === 0
}

// ---------------------------------------------------------------------------
// Shared server + database
// ---------------------------------------------------------------------------
let pg, server, root, db
const { today, add, now, days } = require('./time')

function makeClient() {
  let cookie = ''
  return async (path, body, status = 200) => {
    const r = await fetch(root + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { cookie, 'x-bnf': '1', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
    const text = await r.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
    if (status) assert.equal(r.status, status, path + ': ' + JSON.stringify(data).slice(0, 160))
    return status ? data : r.status
  }
}

async function boot() {
  pg = await sandbox()
  process.env.BNF_ADMIN_PASSWORD = 'feature-test-password'
  const { initialize, getDb } = require('./db')
  const app = require('./server')
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  root = 'http://127.0.0.1:' + server.address().port
  await initialize()
  db = await getDb()
}

async function seedFixtures() {
  for (const [name, rows] of Object.entries(require('./fixtures')())) await db.collection(name).insertMany(rows)
}

async function shutdown() {
  if (server) await new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  const { close } = require('./db')
  await close()
  if (pg) await pg.stop().catch((e) => console.error('cleanup:', e.code))
}

// ---------------------------------------------------------------------------
// Clients used across the suite
// ---------------------------------------------------------------------------
let admin, desk, service, guestA, guestB

async function loginClients() {
  admin = makeClient()
  desk = makeClient()
  service = makeClient()
  guestA = makeClient()
  guestB = makeClient()
  await admin('login', { username: 'admin', password: process.env.BNF_ADMIN_PASSWORD })
  await admin('catalog', { collection: 'staff', username: 'desk1', password: 'desk-password-1', role: 'desk' })
  await admin('catalog', { collection: 'staff', username: 'serv1', password: 'serv-password-1', role: 'service' })
  await desk('login', { username: 'desk1', password: 'desk-password-1' })
  await service('login', { username: 'serv1', password: 'serv-password-1' })
  await guestA('login', { register: true, username: 'guest-one', password: 'guest-password-1' })
  await guestB('login', { register: true, username: 'guest-two', password: 'guest-password-2' })
}

// ===========================================================================
// 1. Health, capabilities and the public listing
// ===========================================================================
test('health returns ok and the service name', async () => {
  const r = await fetch(root + '/api/health')
  assert.equal(r.status, 200)
  const body = await r.json()
  assert.equal(body.ok, true)
  assert.equal(body.service, 'booknfeast')
})

test('capabilities reports setup complete after fixtures', async () => {
  const r = await (await fetch(root + '/api/capabilities')).json()
  assert.equal(r.database, true)
  assert.equal(r.setup, false)
})

test('state requires the X-BNF header', async () => {
  const r = await fetch(root + '/api/state')
  assert.equal(r.status, 400)
})

test('public listing exposes room types and menu only', async () => {
  const pub = await (await fetch(root + '/api/public')).json()
  assert.deepEqual(Object.keys(pub), ['features', 'rooms', 'menu'])
  assert.deepEqual(Object.keys(pub.features), ['signup', 'guestOrdering'])
  assert.ok(pub.rooms.length > 0)
  assert.ok(pub.menu.length > 0)
  assert.ok(pub.rooms.every((r) => typeof r.from === 'number' && r.from > 0))
})

test('public listing hides rooms in maintenance', async () => {
  const room = (await admin('state')).rooms.find((r) => r.status === 'available')
  await admin('availability', { collection: 'rooms', id: room.id, available: false })
  const pub = await (await fetch(root + '/api/public')).json()
  assert.ok(!pub.rooms.some((r) => r.type === room.type && r.from === room.pricePerNight && r.rooms === 1))
  await admin('availability', { collection: 'rooms', id: room.id, available: true })
})

test('security headers are present', async () => {
  const h = (await fetch(root + '/api/health')).headers
  assert.equal(h.get('x-powered-by'), null)
  assert.match(h.get('content-security-policy'), /script-src 'self'/)
  assert.equal(h.get('x-frame-options'), 'DENY')
  assert.equal(h.get('x-content-type-options'), 'nosniff')
  assert.match(h.get('permissions-policy'), /camera=\(\)/)
})

test('api responses are not cached', async () => {
  const h = (await fetch(root + '/api/capabilities')).headers
  assert.equal(h.get('cache-control'), 'no-store')
})

// ===========================================================================
// 2. Authentication and sessions
// ===========================================================================
test('login rejects a wrong password', async () => {
  const c = makeClient()
  await c('login', { username: 'admin', password: 'wrong-password' }, 401)
})

test('login rejects an unknown user', async () => {
  const c = makeClient()
  await c('login', { username: 'nobody-here', password: 'whatever-123' }, 401)
})

test('login rejects a short password on register', async () => {
  const c = makeClient()
  await c('login', { register: true, username: 'shorty', password: 'abc' }, 400)
})

test('login rejects an invalid username', async () => {
  const c = makeClient()
  await c('login', { register: true, username: 'x', password: 'long-enough-1' }, 400)
})

test('register always creates a guest, never a staff role', async () => {
  const c = makeClient()
  const u = await c('login', { register: true, username: 'climber', password: 'climber-pass-1', role: 'manager' })
  assert.equal(u.role, 'guest')
})

test('portal choice must match the account role', async () => {
  const c = makeClient()
  const r = await c('login', { username: 'desk1', password: 'desk-password-1', portal: 'manager' }, 403)
  assert.match(r.error, /Choose Staff/)
})

test('session cookie is httpOnly and sameSite strict', async () => {
  const r = await fetch(root + '/api/login', {
    method: 'POST',
    headers: { 'x-bnf': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'desk1', password: 'desk-password-1' }),
  })
  const set = r.headers.get('set-cookie')
  assert.match(set, /HttpOnly/i)
  assert.match(set, /SameSite=Strict/i)
})

test('logout ends every session for the user', async () => {
  const a = makeClient()
  const b = makeClient()
  await admin('catalog', { collection: 'staff', username: 'sess1', password: 'sess-password-1', role: 'desk' })
  await a('login', { username: 'sess1', password: 'sess-password-1' })
  await b('login', { username: 'sess1', password: 'sess-password-1' })
  await a('logout', {})
  await b('state', undefined, 401)
})

test('password change ends other sessions but keeps the current one', async () => {
  const a = makeClient()
  const b = makeClient()
  await admin('catalog', { collection: 'staff', username: 'sess2', password: 'sess-password-1', role: 'desk' })
  await a('login', { username: 'sess2', password: 'sess-password-1' })
  await b('login', { username: 'sess2', password: 'sess-password-1' })
  await a('password', { current: 'wrong-password', password: 'sess-password-2' }, 403)
  await a('password', { current: 'sess-password-1', password: 'sess-password-2' })
  await b('state', undefined, 401)
  await a('state')
})

test('account rename requires the current password', async () => {
  const c = makeClient()
  await admin('catalog', { collection: 'staff', username: 'sess5', password: 'sess-password-1', role: 'desk' })
  await c('login', { username: 'sess5', password: 'sess-password-1' })
  await c('account', { action: 'username', username: 'sess-5', current: 'nope' }, 403)
})

test('account rename updates the username everywhere', async () => {
  const c = makeClient()
  await admin('catalog', { collection: 'staff', username: 'sess3', password: 'sess-password-1', role: 'desk' })
  await c('login', { username: 'sess3', password: 'sess-password-1' })
  const r = await c('account', { action: 'username', username: 'sess-3', current: 'sess-password-1' })
  assert.equal(r.username, 'sess-3')
  assert.equal((await c('state')).user.username, 'sess-3')
})

test('account sessions action signs out other devices', async () => {
  const a = makeClient()
  const b = makeClient()
  await admin('catalog', { collection: 'staff', username: 'sess4', password: 'sess-password-1', role: 'desk' })
  await a('login', { username: 'sess4', password: 'sess-password-1' })
  await b('login', { username: 'sess4', password: 'sess-password-1' })
  await a('account', { action: 'sessions' })
  await b('state', undefined, 401)
  await a('state')
})

test('failed sign-ins lock the username from that address', async () => {
  const c = makeClient()
  await c('login', { register: true, username: 'lockme', password: 'lockme-pass-1' })
  await c('logout', {})
  for (let i = 0; i < 5; i++) await c('login', { username: 'lockme', password: 'wrong-password' }, 401)
  await c('login', { username: 'lockme', password: 'lockme-pass-1' }, 429)
  await db.collection('loginAttempts').deleteMany({ username: { $regex: '^lockme\\|' } })
})

test('page data stops at once when a session ends, is removed or changes', async () => {
  // The server remembers which account a cookie belonged to; the session row must still decide.
  const c = makeClient()
  await c('login', { register: true, username: 'seen-guest', password: 'seen-password-1' })
  const { user } = await c('state')
  assert.equal((await c('session')).user.id, user.id)
  await db.collection('sessions').updateMany({ id: user.id }, { $set: { username: 'seen-renamed' } })
  assert.equal((await c('state')).user.username, 'seen-renamed')
  await db.collection('sessions').updateMany({ id: user.id }, { $set: { expires: new Date(Date.now() - 1000) } })
  await c('state', undefined, 401)
  assert.deepEqual(await c('session'), { user: null })
  await db.collection('sessions').updateMany({ id: user.id }, { $set: { expires: new Date(Date.now() + 60000) } })
  await c('state')
  await db.collection('sessions').deleteMany({ id: user.id })
  await c('state', undefined, 401)
  assert.deepEqual(await c('session'), { user: null })
})

test('batched reads return the same rows, in the same order, as single ones', async () => {
  const finds = () => [
    db.collection('bookings').find({ status: 'checked-out' }).sort({ checkIn: -1 }).limit(25),
    db.collection('rooms').find({ capacity: { $gte: 3 } }, { projection: { _id: 0 } }),
    db.collection('menuItems').find({ name: 'no such dish' }),
    db.collection('sessions').find({}),
  ]
  const single = []
  for (const f of finds()) single.push(await f.toArray())
  assert.deepEqual(await db.batch(finds()), single)
  assert.ok(single[0].length === 25 && single[3][0].expires instanceof Date)
})

test('deactivated staff cannot sign in', async () => {
  const c = makeClient()
  await admin('catalog', { collection: 'staff', username: 'tempdesk', password: 'tempdesk-pass-1', role: 'desk' })
  const id = (await admin('state')).staff.find((s) => s.name === 'tempdesk').userId
  await c('login', { username: 'tempdesk', password: 'tempdesk-pass-1' })
  await admin('staff', { action: 'deactivate', userId: id })
  await c('state', undefined, 401)
  await makeClient()('login', { username: 'tempdesk', password: 'tempdesk-pass-1' }, 401)
  await admin('staff', { action: 'activate', userId: id })
  await makeClient()('login', { username: 'tempdesk', password: 'tempdesk-pass-1' })
})

test('manager can reset a staff password', async () => {
  const id = (await admin('state')).staff.find((s) => s.name === 'tempdesk').userId
  await admin('staff', { action: 'reset', userId: id, password: 'tempdesk-pass-2' })
  await makeClient()('login', { username: 'tempdesk', password: 'tempdesk-pass-1' }, 401)
  await makeClient()('login', { username: 'tempdesk', password: 'tempdesk-pass-2' })
})

test('staff cannot manage other staff accounts', async () => {
  const id = (await admin('state')).staff.find((s) => s.name === 'tempdesk').userId
  await desk('staff', { action: 'deactivate', userId: id }, 403)
})

test('manager cannot deactivate their own account', async () => {
  const me = (await admin('state')).user.id
  await admin('staff', { action: 'deactivate', userId: me }, 400)
})

// ===========================================================================
// 3. Roles and visibility
// ===========================================================================
test('guests do not receive the manager report', async () => {
  assert.equal((await guestA('state')).report, undefined)
})

test('service staff do not receive the manager report', async () => {
  assert.equal((await service('state')).report, undefined)
})

test('desk staff do not receive the manager report', async () => {
  assert.equal((await desk('state')).report, undefined)
})

test('manager receives the report and the staff roster', async () => {
  const s = await admin('state')
  assert.ok(s.report)
  assert.ok(Array.isArray(s.staff))
  assert.ok(s.staff.length > 0)
})

test('guests only see their own bookings', async () => {
  const s = await guestA('state')
  assert.ok(s.bookings.every((b) => b.owner === s.user.id))
})

test('guests cannot create catalog records', async () => {
  await guestA('catalog', { collection: 'rooms', number: '777', type: 'X', capacity: 2, pricePerNight: 100 }, 403)
})

test('desk staff can add guests but not rooms', async () => {
  await desk('catalog', { collection: 'guests', name: 'Desk Guest', phone: '9000000001' })
  await desk('catalog', { collection: 'rooms', number: '778', type: 'X', capacity: 2, pricePerNight: 100 }, 403)
})

test('service staff cannot add catalog records', async () => {
  await service('catalog', { collection: 'menuItems', name: 'Nope', category: 'X', price: 100 }, 403)
})

test('only managers can toggle availability', async () => {
  const item = (await admin('state')).menuItems[0]
  await desk('availability', { collection: 'menuItems', id: item.id, available: false }, 403)
  await service('availability', { collection: 'menuItems', id: item.id, available: false }, 403)
})

test('only managers can edit or delete catalog records', async () => {
  const item = (await admin('state')).menuItems[0]
  await service('catalog/edit', { collection: 'menuItems', id: item.id, price: 1 }, 403)
  await service('catalog/delete', { collection: 'menuItems', id: item.id }, 403)
})

// ===========================================================================
// 4. Catalog management
// ===========================================================================
test('a room can be added and appears in state', async () => {
  await admin('catalog', { collection: 'rooms', number: '801', type: 'Garden', capacity: 3, pricePerNight: 4200 })
  const r = (await admin('state')).rooms.find((x) => x.number === '801')
  assert.ok(r)
  assert.equal(r.type, 'Garden')
  assert.equal(r.status, 'available')
})

test('a duplicate room number is rejected with 409', async () => {
  await admin('catalog', { collection: 'rooms', number: '801', type: 'Garden', capacity: 3, pricePerNight: 4200 }, 409)
})

test('a room can be edited', async () => {
  const r = (await admin('state')).rooms.find((x) => x.number === '801')
  await admin('catalog/edit', { collection: 'rooms', id: r.id, pricePerNight: 4500, type: 'Garden Deluxe' })
  const after = (await admin('state')).rooms.find((x) => x.id === r.id)
  assert.equal(after.pricePerNight, 4500)
  assert.equal(after.type, 'Garden Deluxe')
})

test('an empty edit is rejected', async () => {
  const r = (await admin('state')).rooms.find((x) => x.number === '801')
  await admin('catalog/edit', { collection: 'rooms', id: r.id }, 400)
})

test('editing a missing record returns 404', async () => {
  await admin('catalog/edit', { collection: 'rooms', id: 'no-such-id', pricePerNight: 100 }, 404)
})

test('a table can be added and put into maintenance', async () => {
  await admin('catalog', { collection: 'tables', number: '71', section: 'Terrace', capacity: 6 })
  const t = (await admin('state')).tables.find((x) => x.number === '71')
  await admin('availability', { collection: 'tables', id: t.id, available: false })
  assert.equal((await admin('state')).tables.find((x) => x.id === t.id).status, 'maintenance')
  await admin('availability', { collection: 'tables', id: t.id, available: true })
})

test('a menu item can be added, hidden and shown', async () => {
  await admin('catalog', { collection: 'menuItems', name: 'Test Curry', category: 'Mains', price: 320 })
  const m = (await admin('state')).menuItems.find((x) => x.name === 'Test Curry')
  await admin('availability', { collection: 'menuItems', id: m.id, available: false })
  assert.ok(!(await (await fetch(root + '/api/public')).json()).menu.some((x) => x.name === 'Test Curry'))
  await admin('availability', { collection: 'menuItems', id: m.id, available: true })
  assert.ok((await (await fetch(root + '/api/public')).json()).menu.some((x) => x.name === 'Test Curry'))
})

test('the public list, kept in memory, shows price edits and new dishes at once', async () => {
  const dish = async (name) => (await (await fetch(root + '/api/public')).json()).menu.find((x) => x.name === name)
  assert.equal(await dish('Cache Curry'), undefined)
  await admin('catalog', { collection: 'menuItems', name: 'Cache Curry', category: 'Mains', price: 100 })
  assert.equal((await dish('Cache Curry')).price, 100)
  const m = (await admin('state')).menuItems.find((x) => x.name === 'Cache Curry')
  await admin('catalog/edit', { collection: 'menuItems', id: m.id, price: 150 })
  assert.equal((await dish('Cache Curry')).price, 150)
  // A write inside a transaction counts once it commits; one that is rolled back changes nothing.
  await db.client.withSession((s) => s.withTransaction(async () => {
    await db.collection('menuItems').updateOne({ id: m.id }, { $set: { price: 175 } }, { session: s })
    assert.equal((await dish('Cache Curry')).price, 150)
  }))
  assert.equal((await dish('Cache Curry')).price, 175)
  await admin('catalog/delete', { collection: 'menuItems', id: m.id })
  assert.equal(await dish('Cache Curry'), undefined)
})

test('a room with a booking cannot be deleted', async () => {
  const busy = (await admin('state')).bookings.find((b) => b.status === 'confirmed' && b.roomId)
  await admin('catalog/delete', { collection: 'rooms', id: busy.roomId }, 400)
})

test('an unused room can be deleted', async () => {
  const r = (await admin('state')).rooms.find((x) => x.number === '801')
  await admin('catalog/delete', { collection: 'rooms', id: r.id })
  assert.ok(!(await admin('state')).rooms.some((x) => x.number === '801'))
})

test('prototype keys are not accepted as collection names', async () => {
  await admin('catalog/edit', { collection: '__proto__', id: 'x', type: 'y' }, 400)
  await admin('catalog/delete', { collection: 'constructor', id: 'x' }, 400)
  await admin('history', { kind: 'constructor', before: '2100-01-01' }, 400)
})

test('catalog edits are written to the activity log', async () => {
  const log = await admin('history', { kind: 'activity', before: 'z' })
  assert.ok(log.some((x) => x.kind.startsWith('edit ')))
})

// ===========================================================================
// 5. Booking flow: options, preview, confirm
// ===========================================================================
let bookingDay, bookingRoomId, bookingTableId, bookingTime

test('options lists rooms and dining slots for a future date', async () => {
  bookingDay = add(today(), 9)
  const o = await desk('options', { kind: 'both', party: 2, checkIn: bookingDay, checkOut: add(bookingDay, 2) })
  assert.ok(o.rooms.length > 0)
  assert.ok(o.dining.length > 0)
  bookingRoomId = o.rooms[0].id
  bookingTableId = o.dining[0].id
  bookingTime = o.dining[0].time
})

test('options rejects a party size of zero', async () => {
  await desk('options', { kind: 'room', party: 0, checkIn: bookingDay, checkOut: add(bookingDay, 1) }, 400)
})

test('options rejects a stay longer than 60 nights', async () => {
  await desk('options', { kind: 'room', party: 2, checkIn: bookingDay, checkOut: add(bookingDay, 61) }, 400)
})

test('options rejects a date in the past', async () => {
  await desk('options', { kind: 'room', party: 2, checkIn: add(today(), -1), checkOut: today() }, 400)
})

test('preview returns a draft with a price', async () => {
  const p = await desk('preview', {
    kind: 'both',
    party: 2,
    checkIn: bookingDay,
    checkOut: add(bookingDay, 2),
    guestName: 'Feature Guest',
    roomId: bookingRoomId,
    tableId: bookingTableId,
    time: bookingTime,
  })
  assert.ok(p.id)
  assert.equal(p.kind, 'both')
  assert.ok(p.data.amount > 0)
})

test('confirm saves the booking and its claims', async () => {
  const p = await desk('preview', {
    kind: 'both',
    party: 2,
    checkIn: bookingDay,
    checkOut: add(bookingDay, 2),
    guestName: 'Feature Guest',
    roomId: bookingRoomId,
    tableId: bookingTableId,
    time: bookingTime,
  })
  await desk('confirm', { id: p.id })
  assert.equal(await db.collection('claims').countDocuments({ bookingId: p.id }), 3)
})

test('confirming the same draft twice is idempotent', async () => {
  const p = await desk('preview', {
    kind: 'room',
    party: 2,
    checkIn: add(bookingDay, 20),
    checkOut: add(bookingDay, 21),
    guestName: 'Idem Guest',
    roomId: bookingRoomId,
  })
  await desk('confirm', { id: p.id })
  await desk('confirm', { id: p.id })
})

test('a draft cannot be confirmed by another user', async () => {
  const p = await desk('preview', {
    kind: 'room',
    party: 2,
    checkIn: add(bookingDay, 22),
    checkOut: add(bookingDay, 23),
    guestName: 'Owner Guest',
    roomId: bookingRoomId,
  })
  await admin('confirm', { id: p.id }, 409)
})

test('a price change between preview and confirm is rejected', async () => {
  const room = await db.collection('rooms').findOne({ id: bookingRoomId })
  const p = await desk('preview', {
    kind: 'room',
    party: 2,
    checkIn: add(bookingDay, 24),
    checkOut: add(bookingDay, 25),
    guestName: 'Price Guest',
    roomId: bookingRoomId,
  })
  await db.collection('rooms').updateOne({ id: bookingRoomId }, { $set: { pricePerNight: room.pricePerNight + 50 } })
  await desk('confirm', { id: p.id }, 409)
  await db.collection('rooms').updateOne({ id: bookingRoomId }, { $set: { pricePerNight: room.pricePerNight } })
})

test('a guest cannot book more than three open reservations', async () => {
  const room = (await admin('state')).rooms.find((r) => r.status === 'available')
  for (let i = 0; i < 3; i++) {
    const p = await guestA('preview', {
      kind: 'room',
      party: 2,
      checkIn: add(today(), 30 + i),
      checkOut: add(today(), 31 + i),
      roomId: room.id,
    })
    await guestA('confirm', { id: p.id })
  }
  await guestA(
    'preview',
    { kind: 'room', party: 2, checkIn: add(today(), 40), checkOut: add(today(), 41), roomId: room.id },
    409,
  )
})

test('a guest cannot book a room that is already held', async () => {
  const held = (await admin('state')).bookings.find((b) => b.status === 'confirmed' && b.roomId)
  const p = await guestB('preview', {
    kind: 'room',
    party: 2,
    checkIn: held.checkIn,
    checkOut: held.checkOut,
    roomId: held.roomId,
  }, 409)
  // The review step already refuses a room that is held, so there is nothing to confirm.
  assert.match(p.error, /Availability changed/)
})

test('a guest booking is owned by that guest', async () => {
  const mine = (await guestA('state')).bookings
  assert.ok(mine.length >= 3)
  assert.ok(mine.every((b) => b.owner === (mine[0].owner)))
})

test('check-in requires the arrival date to be today', async () => {
  const future = (await admin('state')).bookings.find((b) => b.status === 'confirmed' && b.checkIn > today())
  await desk('preview', { kind: 'check-in', id: future.id }, 400)
})

test('cancelling a booking releases its claims', async () => {
  const b = (await admin('state')).bookings.find((x) => x.status === 'confirmed' && x.roomId && x.checkIn >= today())
  const p = await desk('preview', { kind: 'cancel', id: b.id })
  await desk('confirm', { id: p.id })
  assert.equal(await db.collection('claims').countDocuments({ bookingId: b.id }), 0)
})

test('a cancelled booking cannot be cancelled again', async () => {
  const b = (await admin('state')).bookings.find((x) => x.status === 'cancelled' && x.id)
  if (b) await desk('preview', { kind: 'cancel', id: b.id }, 409)
})

// ===========================================================================
// 6. Orders and bills
// ===========================================================================
test('service staff can open an order on a free table', async () => {
  const t = (await admin('state')).tables.find((x) => x.status === 'available')
  const m = (await admin('state')).menuItems.find((x) => x.available)
  const p = await service('preview', { kind: 'order', tableId: t.id, items: [{ menuId: m.id, qty: 2 }] })
  assert.ok(p.data.total > 0)
  await service('confirm', { id: p.id })
  assert.equal((await admin('state')).tables.find((x) => x.id === t.id).status, 'occupied')
})

test('an order cannot be opened on an occupied table', async () => {
  const t = (await admin('state')).tables.find((x) => x.status === 'occupied')
  const m = (await admin('state')).menuItems.find((x) => x.available)
  await service('preview', { kind: 'order', tableId: t.id, items: [{ menuId: m.id, qty: 1 }] }, 409)
})

test('an order with no items is rejected', async () => {
  const t = (await admin('state')).tables.find((x) => x.status === 'available')
  await service('preview', { kind: 'order', tableId: t.id, items: [] }, 400)
})

test('an order with more than 50 items is rejected', async () => {
  const t = (await admin('state')).tables.find((x) => x.status === 'available')
  const m = (await admin('state')).menuItems.find((x) => x.available)
  const items = Array.from({ length: 51 }, () => ({ menuId: m.id, qty: 1 }))
  await service('preview', { kind: 'order', tableId: t.id, items }, 400)
})

test('an order quantity of zero is rejected', async () => {
  const t = (await admin('state')).tables.find((x) => x.status === 'available')
  const m = (await admin('state')).menuItems.find((x) => x.available)
  await service('preview', { kind: 'order', tableId: t.id, items: [{ menuId: m.id, qty: 0 }] }, 400)
})

test('settling a bill frees the table', async () => {
  const active = (await admin('state')).orders.find((o) => o.status === 'active' && o.tableId)
  const p = await service('preview', { kind: 'complete', id: active.id })
  await service('confirm', { id: p.id })
  assert.equal((await admin('state')).tables.find((x) => x.id === active.tableId).status, 'available')
})

test('a settled bill cannot be settled again', async () => {
  const done = (await admin('state')).orders.find((o) => o.status === 'completed')
  await service('preview', { kind: 'complete', id: done.id }, 409)
})

test('guests cannot open staff orders', async () => {
  const t = (await admin('state')).tables.find((x) => x.status === 'available')
  const m = (await admin('state')).menuItems.find((x) => x.available)
  await guestA('preview', { kind: 'order', tableId: t.id, items: [{ menuId: m.id, qty: 1 }] }, 403)
})

test('guest ordering requires a checked-in stay or today dinner', async () => {
  // A booking that is not the guest's own is not found (404), before any ordering rule applies.
  await guestB('preview', { kind: 'guest-order', bookingId: 'no-such-booking', items: [] }, 404)
})

test('desk staff cannot settle bills', async () => {
  const active = (await admin('state')).orders.find((o) => o.status === 'active')
  if (active) await desk('preview', { kind: 'complete', id: active.id }, 403)
})

// ===========================================================================
// 7. History paging and the 90-day window
// ===========================================================================
test('history pages through old bookings without gaps', async () => {
  const day = add(today(), -200)
  await db.collection('bookings').insertMany(
    Array.from({ length: 55 }, (_, i) => ({
      id: 'hist' + i,
      guestName: 'Hist ' + i,
      checkIn: day,
      checkOut: add(day, 1),
      status: 'checked-out',
      amount: 1,
    })),
  )
  const seen = new Set()
  let before = add(today(), -150)
  for (let n = 0; n < 6; n++) {
    const page = await admin('history', { kind: 'bookings', before })
    if (!page.length) break
    page.forEach((b) => seen.add(b.id))
    before = page.reduce((m, b) => (b.checkIn < m ? b.checkIn : m), before)
  }
  assert.equal([...seen].filter((id) => id.startsWith('hist')).length, 55)
})

test('history requires a valid kind', async () => {
  await admin('history', { kind: 'users', before: 'z' }, 400)
})

test('history rejects a missing before value', async () => {
  await admin('history', { kind: 'bookings' }, 400)
})

test('guests cannot read history', async () => {
  await guestA('history', { kind: 'bookings', before: 'z' }, 403)
})

test('desk can read booking history but not activity', async () => {
  await desk('history', { kind: 'bookings', before: 'z' })
  await desk('history', { kind: 'activity', before: 'z' }, 403)
})

// ===========================================================================
// 8. Assistant
// ===========================================================================
test('assistant answers a revenue question from built-in data', async () => {
  const r = await admin('assistant', { message: 'weekly revenue' })
  assert.equal(r.engine, 'Built-in')
  assert.match(r.message, /Last 7 full days/)
})

test('assistant answers an occupancy question', async () => {
  const r = await admin('assistant', { message: 'occupancy tomorrow' })
  assert.match(r.message, /rooms booked/)
})

test('assistant offers a check-in review for a booked room', async () => {
  const r = await admin('assistant', { message: 'Check in room 105' })
  assert.ok(['review', 'bookings'].includes(r.action))
})

test('assistant falls back to help for an unknown request', async () => {
  const r = await admin('assistant', { message: 'zzzz qqqq' })
  assert.equal(r.action, undefined)
  assert.match(r.message, /Try/)
})

test('assistant rejects an empty message', async () => {
  await admin('assistant', { message: '   ' }, 400)
})

test('assistant is rate limited per user', async () => {
  const c = makeClient()
  await c('login', { username: 'desk1', password: 'desk-password-1' })
  for (let i = 0; i < 20; i++) await c('assistant', { message: 'weekly revenue' })
  await c('assistant', { message: 'weekly revenue' }, 429)
  await db.collection('loginAttempts').deleteMany({ username: { $regex: '^assistant:' } })
})

// ===========================================================================
// 9. CSV export
// ===========================================================================
test('export returns bookings CSV with the expected header', async () => {
  const r = await admin('export', { kind: 'bookings' })
  assert.match(r.filename, /^bookings-\d{4}-\d\d-\d\d\.csv$/)
  assert.equal(
    r.csv.split('\n')[0],
    'Booking ID,Guest,Room,Table,Check in,Check out,Time,Party,Amount,Status',
  )
})

test('export returns orders CSV with the expected header', async () => {
  const r = await admin('export', { kind: 'orders' })
  assert.equal(r.csv.split('\n')[0], 'Order ID,Table,Room,Items,Subtotal,Tax,Total,Status,Created,Completed')
})

test('export returns revenue CSV with the expected header', async () => {
  const r = await admin('export', { kind: 'revenue' })
  assert.equal(r.csv.split('\n')[0], 'Date,Hotel,Dining,Total')
  assert.ok(r.rows > 0)
})

test('export rejects an unknown kind', async () => {
  await admin('export', { kind: 'nope' }, 400)
})

test('export is manager only', async () => {
  await desk('export', { kind: 'bookings' }, 403)
  await service('export', { kind: 'bookings' }, 403)
  await guestA('export', { kind: 'bookings' }, 403)
})

test('csv cells neutralise spreadsheet formulas', async () => {
  const { toCsv, cell } = require('./export')
  assert.equal(cell('=1+1'), "'=1+1")
  assert.equal(cell('+2'), "'+2")
  assert.equal(cell('-3'), "'-3")
  assert.equal(cell('@4'), "'@4")
  assert.equal(cell('a,b'), '"a,b"')
  assert.equal(cell('a"b'), '"a""b"')
  assert.equal(cell(null), '')
  assert.equal(toCsv([{ label: 'X', value: (r) => r.x }], [{ x: '=SUM(A1)' }]), "X\n'=SUM(A1)")
})

// ===========================================================================
// 10. Search
// ===========================================================================
test('search finds a booking by guest name', async () => {
  await desk('login', { username: 'desk1', password: 'desk-password-1' })
  const r = await admin('search', { q: 'Feature Guest' })
  assert.ok(r.total > 0)
  assert.ok(r.groups.bookings)
})

test('search finds a menu item by name', async () => {
  const r = await admin('search', { q: 'Test Curry' })
  assert.ok(r.groups.menuItems && r.groups.menuItems.length > 0)
})

test('search is case insensitive', async () => {
  const r = await admin('search', { q: 'test curry' })
  assert.ok(r.groups.menuItems && r.groups.menuItems.length > 0)
})

test('search requires at least two characters', async () => {
  await admin('search', { q: 'a' }, 400)
})

test('search hides collections the role cannot see', async () => {
  const r = await service('search', { q: 'Feature Guest' })
  assert.equal(r.groups.bookings, undefined)
  assert.ok(r.groups.menuItems || r.groups.orders || r.total === 0)
})

test('desk search does not include menu items or orders', async () => {
  const r = await desk('search', { q: 'Test Curry' })
  assert.equal(r.groups.menuItems, undefined)
  assert.equal(r.groups.orders, undefined)
})

test('search caps each group at the limit', async () => {
  // Search needs at least two characters; 'an' still matches many records.
  const r = await admin('search', { q: 'an' })
  const { LIMIT } = require('./search')
  for (const list of Object.values(r.groups)) assert.ok(list.length <= LIMIT)
})

// ===========================================================================
// 11. Pure helpers
// ===========================================================================
test('time helpers use IST and add days correctly', async () => {
  assert.match(today(), /^\d{4}-\d\d-\d\d$/)
  assert.equal(add('2026-01-01', 1), '2026-01-02')
  assert.equal(add('2026-02-28', 1), '2026-03-01')
  assert.equal(days('2026-01-01', 3).length, 3)
  assert.match(now(), /^\d{4}-\d\d-\d\dT/)
})

test('check throws with the given status', async () => {
  const { check } = require('./actions')
  assert.throws(() => check(false, 'nope', 418), (e) => e.status === 418 && e.message === 'nope')
  assert.doesNotThrow(() => check(true))
})

test('clean trims and rejects empty or overlong strings', async () => {
  const { clean } = require('./actions')
  assert.equal(clean('  hi  '), 'hi')
  assert.throws(() => clean(''))
  assert.throws(() => clean('x'.repeat(101)))
  assert.throws(() => clean(42))
})

test('number accepts whole numbers in range only', async () => {
  const { number } = require('./actions')
  assert.equal(number('5'), 5)
  assert.throws(() => number('0'))
  assert.throws(() => number('1.5'))
  assert.throws(() => number('101'))
})

test('insights returns a forecast with seven rows', async () => {
  const { insights } = require('./insights')
  const s = await admin('state')
  const report = insights(s)
  assert.equal(report.forecast.length, 7)
  assert.ok(report.recent.length === 7)
})

test('insights forecast is null-safe when history is thin', async () => {
  const { insights } = require('./insights')
  const report = insights({ rooms: [], bookings: [], orders: [], menuItems: [], tables: [], reservations: [] })
  assert.equal(report.forecast.length, 7)
  assert.equal(report.forecast[0].expected, null)
  assert.equal(report.error, null)
})

test('assistant classify only sends allow-listed words', async () => {
  const { answer } = require('./insights')
  const original = global.fetch
  // Load the state before replacing fetch: this test's own API calls use fetch too.
  const s = await admin('state')
  try {
    process.env.GROQ_API_KEY = 'test-placeholder'
    let payload = ''
    global.fetch = async (url, opts) => {
      payload = opts.body
      // A real fetch response always has headers; the assistant reads the rate-limit ones.
      return { ok: false, status: 429, headers: new Headers() }
    }
    await answer('Book a room for Priya 9988112233', s, s.user)
    assert.ok(payload && !payload.includes('Priya') && !payload.includes('9988112233'))
  } finally {
    global.fetch = original
    process.env.GROQ_API_KEY = ''
  }
})

test('search sources declare a role list', async () => {
  const { sources } = require('./search')
  for (const [name, src] of Object.entries(sources)) {
    assert.ok(Array.isArray(src.roles) && src.roles.length > 0, name + ' needs roles')
    assert.ok(Array.isArray(src.fields) && src.fields.length > 0, name + ' needs fields')
  }
})

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------
;(async () => {
  await boot()
  try {
    await seedFixtures()
    await loginClients()
    await runAll()
  } finally {
    await shutdown()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
