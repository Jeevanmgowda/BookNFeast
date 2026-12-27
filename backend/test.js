const assert = require('node:assert/strict')
const sandbox = require('./sandbox')
const { once } = require('events')
async function run() {
  require('./build-ui').build()
  const pg = await sandbox()
  process.env.BNF_ADMIN_PASSWORD = 'local-test-only-pass'
  // Request logs are on in production; the test run only shows errors.
  process.env.LOG_LEVEL ||= 'error'
  // A throwaway encryption key for two-step sign-in secrets, made fresh for each run.
  process.env.BNF_TOTP_KEY = require('crypto').randomBytes(32).toString('hex')
  const { initialize, getDb, close } = require('./db')
  const app = require('./server')
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const root = 'http://127.0.0.1:' + server.address().port
  try {
    await initialize()
    await initialize()
    function client() {
      let cookie = ''
      return async (path, body, status = 200) => {
        const r = await fetch(root + '/api/' + path, {
          method: body ? 'POST' : 'GET',
          headers: { cookie, 'x-bnf': '1', 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined,
        })
        if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
        const data = await r.json()
        if (status) assert.equal(r.status, status, path + ': ' + JSON.stringify(data).slice(0, 140))
        return status ? data : r.status
      }
    }
    const live = client(),
      staff = client(),
      guest = client(),
      service = client()
    const json = async (path) => (await fetch(root + '/api/' + path)).json()
    assert.equal((await json('capabilities')).setup, true)
    assert.deepEqual(await json('public'), { features: { signup: true, guestOrdering: true }, rooms: [], menu: [] })
    assert.equal((await fetch(root + '/api/state')).status, 400)
    // Signed out: /session answers 200 with no user, while /state still refuses.
    assert.deepEqual(await client()('session'), { user: null })
    await client()('state', undefined, 401)
    assert.equal((await fetch(root + '/admin/')).status, 200)
    await live('login', { username: 'admin', password: process.env.BNF_ADMIN_PASSWORD })
    assert.equal((await live('state')).rooms.length, 0)
    await live('catalog', {
      collection: 'rooms',
      number: '900',
      type: 'King',
      capacity: 2,
      pricePerNight: 5000,
    })
    await initialize()
    assert.equal((await live('state')).rooms.length, 1)
    assert.equal((await json('capabilities')).setup, true)
    const browser = process.env.BROWSER_TEST || process.argv.includes('--browser')
    if (browser) await require('./browser-test').setup(root)
    const db = await getDb()
    // Standard catalog fills only empty collections (room 900, and table 99 in the browser run, already exist).
    assert.deepEqual((await live('catalog', { collection: 'starter' })).added, { ...(browser ? {} : { tables: 20 }), menuItems: 40, guests: 10, staff: 10 })
    assert.deepEqual((await live('catalog', { collection: 'starter' })).added, {})
    const listed = await json('public')
    assert.equal(listed.menu.length, 40)
    assert.equal(listed.menu.find((m) => m.name === 'Mutton Rogan Josh').veg, false)
    // A removed sample dish comes back on the next click; nothing else is duplicated.
    await db.collection('menuItems').deleteOne({ name: 'Kheer' })
    assert.deepEqual((await live('catalog', { collection: 'starter' })).added, { menuItems: 1 })
    // Starter dishes carry a verified veg flag; chicken and fish are the non-veg ones.
    assert.equal(listed.menu.find((m) => m.name === 'Butter Chicken').veg, false)
    assert.equal(listed.menu.find((m) => m.name === 'Dal Tadka').veg, true)
    assert.ok(listed.rooms.every((r) => typeof r.amenities === 'string'))
    assert.ok((await db.collection('staff').find({}).toArray()).every((s) => !s.password && !s.passwordHash))
    await db.collection('menuItems').deleteMany({})
    await db.collection('guests').deleteMany({})
    await db.collection('staff').deleteMany({})
    if (!browser) await db.collection('tables').deleteMany({})
    for (const [name, rows] of Object.entries(require('./fixtures')())) await db.collection(name).insertMany(rows)
    assert.equal((await json('capabilities')).setup, false)
    const pub = await json('public')
    assert.ok(pub.rooms.some((r) => r.type === 'King') && pub.menu.length)
    assert.deepEqual(Object.keys(pub), ['features', 'rooms', 'menu'])
    assert.ok(!JSON.stringify(pub).includes(require('./fixtures')().guests[0].name))
    // A room in maintenance must not appear in the public listing.
    await live('catalog', { collection: 'rooms', number: '991', type: 'Loft', capacity: 2, pricePerNight: 100 })
    const loft = (await live('state')).rooms.find((r) => r.number === '991')
    assert.ok((await json('public')).rooms.some((r) => r.type === 'Loft'))
    await live('availability', { collection: 'rooms', id: loft.id, available: false })
    assert.ok(!(await json('public')).rooms.some((r) => r.type === 'Loft'))
    await live('availability', { collection: 'rooms', id: loft.id, available: true })
    assert.ok((await json('public')).rooms.some((r) => r.type === 'Loft'))
    await live('catalog/delete', { collection: 'rooms', id: loft.id })
    for (const [username, role] of [['frontdesk', 'desk'], ['kitchen', 'service']])
      await live('catalog', { collection: 'staff', username, password: 'local-only-' + role, role })
    await staff('login', { username: 'frontdesk', password: 'local-only-desk' })
    await service('login', { username: 'kitchen', password: 'local-only-service' })
    await guest('login', { register: true, username: 'traveller', password: 'local-only-traveller' })
    assert.match((await fetch(root + '/')).headers.get('content-security-policy'), /script-src 'self'/)
    const head = (await fetch(root + '/api/health')).headers
    assert.equal(head.get('x-powered-by'), null)
    assert.match(head.get('permissions-policy'), /camera=\(\)/)
    // A malformed JSON body is the caller's error (400), not a database outage (503).
    const broken = await fetch(root + '/api/login', {
      method: 'POST',
      headers: { 'x-bnf': '1', 'Content-Type': 'application/json' },
      body: '{not json',
    })
    assert.equal(broken.status, 400)
    assert.match((await broken.json()).error, /valid JSON/)
    // Search engines: guest page is described, staff app and API are kept out.
    const home = await (await fetch(root + '/')).text()
    assert.match(home, /rel="canonical"/)
    JSON.parse(home.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])
    assert.match(await (await fetch(root + '/admin/')).text(), /noindex/)
    assert.match(await (await fetch(root + '/robots.txt')).text(), /Disallow: \/admin/)
    assert.match(await (await fetch(root + '/sitemap.xml')).text(), /<urlset/)
    // Staff accounts: reset, deactivate, own password change and sign-out everywhere.
    await live('catalog', { collection: 'staff', username: 'temp', password: 'local-only-temp1', role: 'desk' })
    const tempId = (await live('state')).staff.find((x) => x.name === 'temp').userId
    const temp = client(),
      temp2 = client()
    await temp('login', { username: 'temp', password: 'local-only-temp1' })
    await temp2('login', { username: 'temp', password: 'local-only-temp1' })
    await temp('password', { current: 'wrong-one-here', password: 'local-only-temp2' }, 403)
    await temp('password', { current: 'local-only-temp1', password: 'local-only-temp2' })
    await temp2('state', undefined, 401)
    await temp('state')
    await staff('staff', { action: 'deactivate', userId: tempId }, 403)
    await live('staff', { action: 'deactivate', userId: (await live('state')).user.id }, 400)
    await live('staff', { action: 'deactivate', userId: tempId })
    await temp('state', undefined, 401)
    await temp('login', { username: 'temp', password: 'local-only-temp2' }, 401)
    assert.equal((await live('state')).staff.find((x) => x.userId === tempId).active, false)
    await live('staff', { action: 'activate', userId: tempId })
    await live('staff', { action: 'reset', userId: tempId, password: 'local-only-temp3' })
    await temp('login', { username: 'temp', password: 'local-only-temp3' })
    await temp2('login', { username: 'temp', password: 'local-only-temp3' })
    await temp('logout', {})
    await temp2('state', undefined, 401)
    // Sign-in choice must match the account's role; it never grants one.
    {
      const probe = client()
      assert.match((await probe('login', { username: 'frontdesk', password: 'local-only-desk', portal: 'manager' }, 403)).error, /Choose Staff/)
      assert.match((await probe('login', { username: 'traveller', password: 'local-only-traveller', portal: 'staff' }, 403)).error, /Choose Guest/)
      await probe('state', undefined, 401)
      await probe('login', { username: 'frontdesk', password: 'wrong-password', portal: 'manager' }, 401)
      assert.equal((await probe('login', { username: 'kitchen', password: 'local-only-service', portal: 'staff' })).role, 'service')
      assert.equal((await client()('login', { register: true, portal: 'manager', username: 'climber', password: 'local-only-climb' })).role, 'guest')
    }
    // Settings: rename yourself (needs your password), sign out other devices, manager renames staff.
    await temp('login', { username: 'temp', password: 'local-only-temp3' })
    await temp2('login', { username: 'temp', password: 'local-only-temp3' })
    await temp('account', { action: 'username', username: 'temp-two', current: 'wrong-one-here' }, 403)
    await temp('account', { action: 'username', username: 'frontdesk', current: 'local-only-temp3' }, 409)
    assert.equal((await temp('account', { action: 'username', username: 'Temp-Two', current: 'local-only-temp3' })).username, 'temp-two')
    assert.equal((await temp2('state')).user.username, 'temp-two')
    assert.ok((await live('state')).staff.find((x) => x.userId === tempId && x.name === 'temp-two'))
    await client()('login', { username: 'temp', password: 'local-only-temp3' }, 401)
    await temp('account', { action: 'sessions' })
    await temp2('state', undefined, 401)
    await temp('state')
    await staff('staff', { action: 'rename', userId: tempId, username: 'nope' }, 403)
    await live('staff', { action: 'rename', userId: tempId, username: 'temp-three' })
    await temp('state', undefined, 401)
    await temp('login', { username: 'temp-three', password: 'local-only-temp3' })
    // A renamed admin is still the manager: startup must not create a second one.
    {
      const managers = async () => (await (await getDb()).collection('users').find({ role: 'manager' }).toArray()).length
      await live('account', { action: 'username', username: 'owner', current: process.env.BNF_ADMIN_PASSWORD })
      await initialize()
      assert.equal(await managers(), 1)
      await live('account', { action: 'username', username: 'admin', current: process.env.BNF_ADMIN_PASSWORD })
    }
    await guest('catalog', { collection: 'rooms', number: '901', type: 'King', capacity: 2, pricePerNight: 1 }, 403)
    await staff('catalog', { collection: 'starter' }, 403)
    await staff('catalog', { collection: 'staff', username: 'sneaky', password: 'local-only-sneaky', role: 'manager' }, 403)
    assert.equal((await guest('state')).report, undefined)
    assert.deepEqual(await guest('session'), await guest('state'))
    assert.equal((await service('state')).report, undefined)
    const { today, add } = require('./time')
    const day = add(today(), 8)
    const req = { kind: 'both', party: 2, checkIn: day, checkOut: add(day, 2), guestName: 'Sample test' }
    const options = await staff('options', req)
    const roomId = options.rooms[0].id,
      tableId = options.dining[0].id
    Object.assign(req, { roomId, tableId, time: options.dining[0].time })
    const a = await staff('preview', req),
      b = await guest('preview', { ...req, roomId: options.rooms[1].id })
    await live('confirm', { id: a.id }, 409)
    await guest('confirm', { id: a.id }, 409)
    assert.equal((await staff('options', req)).rooms.length, options.rooms.length)
    const results = await Promise.all([staff('confirm', { id: a.id }, 0), guest('confirm', { id: b.id }, 0)])
    assert.deepEqual([...results].sort(), [200, 409])
    const winner = results[0] === 200 ? staff : guest,
      id = winner === staff ? a.id : b.id
    await winner('confirm', { id })
    assert.equal((await staff('options', req)).rooms.length, options.rooms.length - 1)
    const saved = (await staff('state')).bookings.filter((x) => x.checkIn === day)
    assert.equal(saved.length, 1)
    assert.equal((await guest('state')).bookings.length, winner === guest ? 1 : 0)
    assert.equal(await db.collection('claims').countDocuments({ bookingId: id }), 3)
    assert.equal(
      (await staff('options', { ...req, checkIn: req.checkOut, checkOut: add(day, 3) })).rooms.length,
      options.rooms.length,
    )
    const cancel = await staff('preview', { kind: 'cancel', id })
    await staff('confirm', { id: cancel.id })
    assert.equal(await db.collection('claims').countDocuments({ bookingId: id }), 0)
    console.log(
      'PASS setup checklist data, public listing, CSP, staff accounts and passwords, sign-in roles, account settings, role filtering, competing approvals, idempotency, checkout turnover, cancellation',
    )
    await guest('preview', { kind: 'order', tableId, items: [] }, 403)
    const expiring = {
      kind: 'room',
      checkIn: day,
      checkOut: add(day, 1),
      guestName: 'Sample guest',
      party: 1,
      roomId,
    }
    const old = await staff('preview', expiring)
    const priced = await db.collection('rooms').findOne({ id: roomId })
    await db.collection('rooms').updateOne({ id: roomId }, { $set: { pricePerNight: priced.pricePerNight + 100 } })
    await staff('confirm', { id: old.id }, 409)
    await staff('options', { ...req, party: 0 }, 400)
    assert.equal((await staff('options', { ...req, party: 9 })).rooms.length, 0)
    const checkIn = await staff('assistant', { message: 'Check in room 105' })
    assert.equal(checkIn.action, 'review')
    const stay = await staff('preview', checkIn.fields)
    await staff('confirm', { id: stay.id })
    const checkout = await staff('preview', { kind: 'check-out', id: checkIn.fields.id })
    await staff('confirm', { id: checkout.id })
    assert.ok((await staff('state')).bookings.find((b) => b.id === checkIn.fields.id).checkedOutAt)
    const liveGuest = client()
    await liveGuest('login', { register: true, username: 'visiting', password: 'local-only-guest' })
    const liveRoom = (await liveGuest('options', expiring)).rooms[0]
    const signed = await liveGuest('preview', { ...expiring, roomId: liveRoom.id })
    await liveGuest('confirm', { id: signed.id })
    assert.equal((await liveGuest('state')).bookings.length, 1)
    // A guest holds at most 3 open bookings; the 4th is refused at review.
    for (let i = 1; i < 3; i++) {
      const more = { ...expiring, checkIn: add(day, i), checkOut: add(day, i + 1) }
      const r = await liveGuest('preview', { ...more, roomId: (await liveGuest('options', more)).rooms[0].id })
      await liveGuest('confirm', { id: r.id })
    }
    const fourth = { ...expiring, checkIn: add(day, 3), checkOut: add(day, 4) }
    await liveGuest('preview', { ...fourth, roomId: (await liveGuest('options', fourth)).rooms[0].id }, 409)
    await liveGuest('logout', {})
    await liveGuest('state', undefined, 401)
    for (let i = 0; i < 5; i++) await liveGuest('login', { username: 'visiting', password: 'wrong-password' }, 401)
    await liveGuest('login', { username: 'visiting', password: 'local-only-guest' }, 429)
    // The lock is keyed to this username from this address only, never the bare username.
    assert.equal(await db.collection('loginAttempts').countDocuments({ username: 'visiting' }), 0)
    const lockKey = { username: { $regex: '^visiting\\|' } }
    assert.equal(await db.collection('loginAttempts').countDocuments(lockKey), 1)
    await db.collection('loginAttempts').updateMany(lockKey, { $set: { start: Date.now() - 900001 } })
    await liveGuest('login', { username: 'visiting', password: 'local-only-guest' })
    assert.equal(await db.collection('loginAttempts').countDocuments(lockKey), 0)
    // One address trying many accounts is stopped too, and so are scripted sign-ups.
    const network = { username: { $regex: '^(ip|signup):' } }
    await db.collection('loginAttempts').updateMany(network, { $set: { count: 30, start: Date.now() } })
    await client()('login', { username: 'admin', password: 'local-only-wrong' }, 429)
    await client()('login', { register: true, username: 'bulk-guest', password: 'local-only-bulk1' }, 429)
    await db.collection('loginAttempts').deleteMany(network)
    console.log('PASS repricing, guest registration, capacity, assistant check-in, checkout, sign-out and failed sign-in lockout')
    const before = await live('state')
    assert.ok(before.report.anomalies.length && before.report.forecast[0].dishes.length)
    // Manager extras come from the seeded history: top dishes, room use and weekly cancellations.
    const more = before.report.more
    assert.ok(more.popular.length && more.popular[0].qty >= more.popular.at(-1).qty)
    assert.ok(more.roomUse >= 0 && more.roomUse <= 100)
    assert.equal(more.cancellations.length, 8)
    const preview = await service('preview', {
      kind: 'order',
      tableId,
      items: [{ menuId: before.menuItems[0].id, qty: 2 }],
    })
    await service('confirm', { id: preview.id })
    const active = await live('state')
    assert.equal(active.tables.find((t) => t.id === tableId).status, 'occupied')
    assert.deepEqual(before.report.recent, active.report.recent)
    const settle = await service('preview', { kind: 'complete', id: preview.id })
    await service('confirm', { id: settle.id })
    assert.equal((await staff('state')).tables.find((t) => t.id === tableId).status, 'available')
    // Guests order to their room once checked in; prices come from the menu, and settling touches no table.
    const diner = client()
    await diner('login', { register: true, username: 'room-diner', password: 'local-only-diner1' })
    const tonight = { kind: 'room', party: 1, checkIn: today(), checkOut: add(today(), 1) }
    const held = await diner('preview', { ...tonight, roomId: (await diner('options', tonight)).rooms[0].id })
    await diner('confirm', { id: held.id })
    const dish = before.menuItems[0]
    const ask = (items, status) => diner('preview', { kind: 'guest-order', bookingId: held.id, items }, status)
    await ask([{ menuId: dish.id, qty: 1 }], 409)
    await diner('preview', { kind: 'guest-order', bookingId: preview.id, items: [{ menuId: dish.id, qty: 1 }] }, 404)
    await service('preview', { kind: 'guest-order', bookingId: held.id, items: [{ menuId: dish.id, qty: 1 }] }, 403)
    const arrive = await staff('preview', { kind: 'check-in', id: held.id })
    await staff('confirm', { id: arrive.id })
    await diner('preview', { kind: 'guest-order', bookingId: held.id, items: [{ menuId: dish.id, qty: 0 }] }, 400)
    const food = await diner('preview', { kind: 'guest-order', bookingId: held.id, items: [{ menuId: dish.id, qty: 2, price: 1 }] })
    assert.equal(food.data.subtotal, dish.price * 2)
    assert.equal(food.data.total, food.data.subtotal + Math.round(food.data.subtotal * 0.05))
    await diner('confirm', { id: food.id })
    assert.ok((await service('state')).orders.some((o) => o.id === food.id && o.roomNumber))
    const floor = JSON.stringify((await staff('state')).tables.map((t) => t.status))
    const served = await service('preview', { kind: 'complete', id: food.id })
    await service('confirm', { id: served.id })
    assert.equal(JSON.stringify((await staff('state')).tables.map((t) => t.status)), floor)
    assert.equal((await diner('state')).orders.find((o) => o.id === food.id).status, 'completed')
    // At most 3 guest orders in progress.
    for (let i = 0; i < 3; i++) await diner('confirm', { id: (await ask([{ menuId: dish.id, qty: 1 }])).id })
    await diner('preview', { kind: 'guest-order', bookingId: held.id, items: [{ menuId: dish.id, qty: 1 }] }, 409)
    const msg = await live('assistant', { message: 'weekly revenue' })
    assert.equal(msg.engine, 'Built-in')
    assert.ok(
      msg.message.includes(before.report.recent.reduce((s, r) => s + r.total, 0).toLocaleString('en-IN')),
    )
    // The assistant is capped per user so it cannot be used to burn the paid Groq quota.
    for (let i = 0; i < 19; i++) await live('assistant', { message: 'weekly revenue' })
    await live('assistant', { message: 'weekly revenue' }, 429)
    await db.collection('loginAttempts').deleteMany({ username: { $regex: '^assistant:' } })
    const { answer } = require('./insights')
    const original = global.fetch
    try {
      process.env.GROQ_API_KEY = 'test-placeholder'
      let payload = ''
      global.fetch = async (url, opts) => {
        payload = opts.body
        return { ok: false, status: 429 }
      }
      const response = await answer('Book a room for Priya 9988112233', before, before.user)
      assert.ok(
        payload &&
          !payload.includes('Priya') &&
          !payload.includes('priya') &&
          !payload.includes('9988112233'),
      )
      assert.equal(response.engine, 'Built-in')
      global.fetch = async () => ({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'revenue' } }] }),
      })
      const cloud = await answer('weekly revenue', before, before.user)
      assert.equal(cloud.engine, 'Cloud')
      assert.equal(cloud.message, msg.message)
    } finally {
      global.fetch = original
      process.env.GROQ_API_KEY = ''
    }
    // Tonight's 8 pm table once 8 pm has passed means tomorrow.
    const table = await answer('Reserve a table for 4 at 8 pm', before, before.user)
    const { now } = require('./time')
    assert.equal(table.fields.checkIn, today() + 'T20:00' > now() ? today() : add(today(), 1))
    assert.equal(table.fields.time, '20:00')
    console.log('PASS dining, sales, analytics, chat parity, simulated quota fallback and private fields')
    // Catalog edits and deletes, the 90-day state window, older history and the activity log.
    const room = (await live('state')).rooms.find((r) => r.number === '900')
    await live('catalog/edit', { collection: 'rooms', id: room.id, pricePerNight: 6000, type: 'King Deluxe' })
    assert.equal((await live('state')).rooms.find((r) => r.id === room.id).pricePerNight, 6000)
    await staff('catalog/edit', { collection: 'rooms', id: room.id, pricePerNight: 1 }, 403)
    const someGuest = (await staff('state')).guests[0]
    await staff('catalog/edit', { collection: 'guests', id: someGuest.id, phone: '9000000000' })
    await live('catalog/edit', { collection: 'rooms', id: room.id }, 400)
    // Inherited object keys are not collection names.
    await live('catalog/delete', { collection: 'constructor', id: room.id }, 400)
    await live('catalog/edit', { collection: '__proto__', id: room.id, type: 'x' }, 400)
    await live('history', { kind: 'constructor', before: '2100-01-01' }, 400)
    const busy = (await live('state')).bookings.find((b) => b.status === 'confirmed' && b.roomId).roomId
    await live('catalog/delete', { collection: 'rooms', id: busy }, 400)
    await live('catalog', { collection: 'rooms', number: '950', type: 'Spare', capacity: 1, pricePerNight: 1000 })
    const spare = (await live('state')).rooms.find((r) => r.number === '950')
    await live('catalog/delete', { collection: 'rooms', id: spare.id })
    assert.ok(!(await live('state')).rooms.some((r) => r.number === '950'))
    // Tables: a free table goes into maintenance and drops out of dining search; a booked one cannot.
    await live('catalog', { collection: 'tables', number: '95', section: 'Patio', capacity: 12 })
    const patio = (await live('state')).tables.find((t) => t.number === '95')
    await live('availability', { collection: 'tables', id: patio.id, available: false })
    assert.equal((await live('state')).tables.find((t) => t.id === patio.id).status, 'maintenance')
    assert.ok(!(await live('options', { kind: 'dinner', party: 12, checkIn: add(today(), 1) })).dining.some((d) => d.id === patio.id))
    await staff('availability', { collection: 'tables', id: patio.id, available: true }, 403)
    await live('availability', { collection: 'tables', id: patio.id, available: true })
    assert.ok((await live('options', { kind: 'dinner', party: 12, checkIn: add(today(), 1) })).dining.some((d) => d.id === patio.id))
    const seated = (await live('state')).reservations.find((r) => r.status === 'confirmed' && r.date >= today())
    if (seated) await live('availability', { collection: 'tables', id: seated.tableId, available: false }, 400)
    await service('catalog/delete', { collection: 'menuItems', id: before.menuItems[0].id }, 403)
    await db.collection('bookings').insertOne({ id: 'ancient', guestName: 'Old stay', roomNumber: '101', checkIn: add(today(), -120), checkOut: add(today(), -119), status: 'checked-out', amount: 1 })
    const windowed = await live('state')
    assert.ok(!windowed.bookings.some((b) => b.id === 'ancient'))
    assert.ok((await live('history', { kind: 'bookings', before: windowed.since })).some((b) => b.id === 'ancient'))
    // 60 old stays on one date: paging must not skip any of them at the page boundary.
    const busyDay = add(today(), -150)
    await db.collection('bookings').insertMany(Array.from({ length: 60 }, (_, i) => ({ id: 'old' + i, guestName: 'Old ' + i, checkIn: busyDay, checkOut: add(busyDay, 1), status: 'checked-out', amount: 1 })))
    const seen = new Set()
    for (let before = windowed.since, n = 0; n < 10; n++) {
      const page = await live('history', { kind: 'bookings', before })
      if (!page.length) break
      page.forEach((b) => seen.add(b.id))
      before = page.reduce((m, b) => (b.checkIn < m ? b.checkIn : m), before)
    }
    assert.equal([...seen].filter((id) => id.startsWith('old')).length, 60)
    await guest('history', { kind: 'bookings', before: windowed.since }, 403)
    await staff('history', { kind: 'activity', before: 'z' }, 403)
    const log = await live('history', { kind: 'activity', before: 'z' })
    assert.ok(log.some((x) => x.kind === 'delete rooms' && x.actorName === 'admin'))
    assert.ok(log.some((x) => x.kind === 'order' && x.actorName === 'kitchen'))
    console.log('PASS catalog edit and delete rules, 90-day window, older history, activity log')
    // Manager CSV exports: bookings, orders and revenue; staff and guests are refused.
    {
      const bookingsCsv = await live('export', { kind: 'bookings' })
      assert.match(bookingsCsv.filename, /^bookings-\d{4}-\d\d-\d\d\.csv$/)
      assert.ok(bookingsCsv.rows > 0)
      assert.match(bookingsCsv.csv.split('\n')[0], /^Booking ID,Guest,Room,Table,Check in,Check out,Time,Party,Amount,Status$/)
      const ordersCsv = await live('export', { kind: 'orders' })
      assert.match(ordersCsv.csv.split('\n')[0], /^Order ID,Table,Room,Items,Subtotal,Tax,Total,Status,Created,Completed$/)
      const revenueCsv = await live('export', { kind: 'revenue' })
      assert.match(revenueCsv.csv.split('\n')[0], /^Date,Hotel,Dining,Total$/)
      assert.ok(revenueCsv.rows > 0)
      await live('export', { kind: 'constructor' }, 400)
      await staff('export', { kind: 'bookings' }, 403)
      await guest('export', { kind: 'bookings' }, 403)
      // A guest name that looks like a spreadsheet formula is neutralised.
      const { toCsv } = require('./export')
      assert.equal(toCsv([{ label: 'Guest', value: (r) => r.name }], [{ name: '=1+1' }]), "Guest\n'=1+1")
      assert.equal(toCsv([{ label: 'Guest', value: (r) => r.name }], [{ name: 'A, "B"' }]), 'Guest\n"A, ""B"""')
    }
    console.log('PASS manager CSV exports and formula-injection guard')
    {
      // Two-step sign-in: setup needs the password, a code proves the app works, codes work once,
      // recovery codes work once, wrong codes lock out like wrong passwords.
      const totp = require('./totp')
      const pw = 'local-only-twostep-pass',
        tf = client()
      await tf('login', { username: 'twostep1', password: pw, register: true })
      await tf('twofactor', { action: 'setup', current: 'wrong-password' }, 403)
      const setup = await tf('twofactor', { action: 'setup', current: pw })
      assert.match(setup.secret, /^[A-Z2-7]{32}$/)
      assert.ok(setup.uri.startsWith('otpauth://totp/BookNFeast%3Atwostep1?secret=' + setup.secret))
      const wrong = totp.code(setup.secret, totp.stepAt()) === '000000' ? '111111' : '000000'
      await tf('twofactor', { action: 'enable', code: wrong }, 400)
      const enabled = await tf('twofactor', { action: 'enable', code: totp.code(setup.secret, totp.stepAt()) })
      assert.equal(enabled.codes.length, 8)
      assert.equal((await tf('state')).user.twoFactor, true)
      // Stored encrypted, never as the plain secret; recovery codes stored as hashes.
      const row = await db.collection('users').findOne({ username: 'twostep1' })
      assert.ok(row.totp && !row.totp.includes(setup.secret) && !JSON.stringify(row).includes(enabled.codes[0]))
      assert.equal(totp.open(row.totp), setup.secret)
      const signIn = (extra, status) => client()('login', { username: 'twostep1', password: pw, ...extra }, status)
      assert.deepEqual(await signIn({}, 401), { twoFactor: true, error: 'Enter the 6-digit code from your authenticator app, or a recovery code.' })
      // The code used to turn it on cannot be replayed; the next step's code (clock drift) works once.
      await signIn({ code: totp.code(setup.secret, totp.stepAt()) }, 401)
      const next = totp.code(setup.secret, totp.stepAt() + 1)
      assert.equal((await signIn({ code: next })).username, 'twostep1')
      await signIn({ code: next }, 401)
      assert.equal((await signIn({ code: enabled.codes[0] })).username, 'twostep1')
      await signIn({ code: enabled.codes[0] }, 401)
      assert.equal((await signIn({ code: enabled.codes[1].toUpperCase().replace('-', ' ') })).username, 'twostep1')
      // Turning it off needs the password and a valid code.
      await tf('twofactor', { action: 'disable', current: pw, code: wrong }, 403)
      await tf('twofactor', { action: 'disable', current: pw, code: enabled.codes[2] })
      assert.equal((await tf('state')).user.twoFactor, false)
      assert.equal((await signIn({})).username, 'twostep1')
      // Wrong codes count as failed sign-ins: after five, even the right code is refused.
      const again = await tf('twofactor', { action: 'setup', current: pw })
      await tf('twofactor', { action: 'enable', code: totp.code(again.secret, totp.stepAt()) })
      for (let i = 0; i < 4; i++) await signIn({ code: '123456' === totp.code(again.secret, totp.stepAt()) ? '654321' : '123456' }, 401)
      await signIn({ code: 'zzzzz-zzzzz' }, 401)
      await signIn({ code: totp.code(again.secret, totp.stepAt() + 1) }, 429)
      // A manager password reset turns two-step sign-in off (staff with a lost phone).
      const { id } = await db.collection('users').findOne({ username: 'twostep1' })
      await db.collection('users').updateOne({ id }, { $set: { role: 'desk' } })
      await live('staff', { action: 'reset', userId: id, password: 'local-only-reset-pass' })
      assert.equal((await db.collection('users').findOne({ id })).totp, null)
      await db.collection('loginAttempts').deleteMany({})
      // The reset also signed the account out everywhere.
      await tf('state', undefined, 401)
      await tf('login', { username: 'twostep1', password: 'local-only-reset-pass' })
      // Without the server key, two-step sign-in is not offered.
      const key = process.env.BNF_TOTP_KEY
      delete process.env.BNF_TOTP_KEY
      assert.equal((await tf('state')).twoFactorAvailable, false)
      await tf('twofactor', { action: 'setup', current: 'local-only-reset-pass' }, 503)
      process.env.BNF_TOTP_KEY = key
    }
    console.log('PASS two-step sign-in: setup, encrypted secret, codes once, recovery codes, lockout, reset, disable')
    {
      // Feature flags switch features off without a code change.
      process.env.BNF_FLAGS = 'signup=off,guest-ordering=off'
      assert.deepEqual((await json('public')).features, { signup: false, guestOrdering: false })
      await client()('login', { username: 'flagged1', password: 'local-only-flag-pass', register: true }, 503)
      await guest('preview', { kind: 'guest-order', bookingId: 'x', items: [] }, 503)
      delete process.env.BNF_FLAGS
      assert.equal((await json('public')).features.signup, true)
      // Health and readiness need no header or session, and return no data.
      const ready = await fetch(root + '/api/ready')
      assert.equal(ready.status, 200)
      const r = await ready.json()
      assert.equal(r.ready, true)
      assert.equal(r.database, 'up')
      assert.match(r.branch.id, /^[0-9a-f]{10}$/)
      assert.equal(r.branch.source, 'system-identifier')
      assert.deepEqual(await json('health'), { ok: true, service: 'booknfeast' })
      assert.match(ready.headers.get('x-request-id'), /^[\w-]{8,}/)
      // Browser error reports: need the header, are capped per address.
      const report = (body) => fetch(root + '/api/client-error', { method: 'POST', headers: { 'x-bnf': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json())
      assert.equal((await fetch(root + '/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400)
      for (let i = 0; i < 20; i++) assert.equal((await report({ message: 'test error ' + i, line: i })).ok, true)
      assert.equal((await report({ message: 'one too many' })).ok, false)
      // Logs mask secrets and personal fields at any depth.
      const { redact } = require('./logger')
      assert.deepEqual(redact({ password: 'p', nested: { token: 't', phone: '9', count: 2 }, path: '/api/x' }), { password: '[redacted]', nested: { token: '[redacted]', phone: '[redacted]', count: 2 }, path: '/api/x' })
      // Settings checks name the problem, never the value.
      const config = require('./config')
      const saved = { ...process.env }
      Object.assign(process.env, { DATABASE_URL: 'mysql://user:s3cret@host/db', BNF_TOTP_KEY: 'short', BNF_FLAGS: 'signup=maybe' })
      const v = config.validate()
      assert.equal(v.errors.length, 3)
      assert.ok(!JSON.stringify(v).includes('s3cret'))
      for (const k of ['DATABASE_URL', 'BNF_TOTP_KEY', 'BNF_FLAGS']) if (k in saved) process.env[k] = saved[k]
      else delete process.env[k]
      assert.deepEqual(config.validate().errors, [])
    }
    {
      // Every versioned asset address in the two pages resolves; CSS and JS are cacheable for a
      // year, pages always revalidate, photos for a week.
      for (const pagePath of ['/', '/admin/']) {
        const page = await fetch(root + pagePath)
        assert.equal(page.headers.get('cache-control'), 'no-cache')
        const urls = [...(await page.text()).matchAll(/"(\/(?:css|js)\/[\w.-]+\?v=[0-9a-f]{8})"/g)].map((m) => m[1])
        assert.ok(urls.length >= 5, pagePath + ' has versioned assets')
        for (const u of urls) {
          const r = await fetch(root + u)
          assert.equal(r.status, 200, u)
          assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable', u)
        }
      }
      assert.match((await fetch(root + '/assets/butter-chicken.webp')).headers.get('cache-control'), /max-age=604800/)
      // The staff page no longer downloads Chart.js up front.
      assert.ok(!/<script[^>]+chart\.umd\.js/.test(await (await fetch(root + '/admin/')).text()))
    }
    {
      // A dropped connection is retried once for reads, never for writes.
      const { Pool } = require('pg')
      const real = Pool.prototype.query
      let calls = 0
      const failOnce = () => {
        calls = 0
        Pool.prototype.query = function (...args) {
          if (calls++ === 0) return Promise.reject(Object.assign(Error('Connection terminated unexpectedly'), { code: undefined }))
          return real.apply(this, args)
        }
      }
      try {
        failOnce()
        assert.ok((await db.collection('rooms').find({}).toArray()).length > 0)
        assert.equal(calls, 2)
        failOnce()
        await assert.rejects(db.collection('activity').insertOne({ id: 'retry-check' }), /Connection terminated/)
        assert.equal(calls, 1)
        assert.equal(await db.collection('activity').countDocuments({ id: 'retry-check' }), 0)
      } finally {
        Pool.prototype.query = real
      }
    }
    {
      // Undo a delete: same record and id come back, only for the person who deleted it, once,
      // and not over a record that has taken its name since.
      await live('catalog', { collection: 'menuItems', name: 'Undo Test Dish', category: 'Mains', price: 99 })
      const dish = (await live('state')).menuItems.find((m) => m.name === 'Undo Test Dish')
      const del = await live('catalog/delete', { collection: 'menuItems', id: dish.id })
      assert.match(del.undo, /^undo-/)
      await staff('catalog/restore', { undo: del.undo }, 410)
      await live('catalog/restore', { undo: del.undo })
      assert.equal((await live('state')).menuItems.find((m) => m.name === 'Undo Test Dish').id, dish.id)
      await live('catalog/restore', { undo: del.undo }, 410)
      const again = await live('catalog/delete', { collection: 'menuItems', id: dish.id })
      await live('catalog', { collection: 'menuItems', name: 'Undo Test Dish', category: 'Mains', price: 120 })
      await live('catalog/restore', { undo: again.undo }, 409)
      assert.ok((await live('state')).activity.some((a) => a.kind === 'restore menuItems'))
    }
    console.log('PASS feature flags, health and readiness, browser error reports, log redaction, settings validation, asset caching, database retry, undo delete')
    if (browser) await require('./browser-test').full(root)
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    await close()
    // Windows can hold the temp database folder briefly; a cleanup error must not hide a test failure.
    await pg.stop().catch((e) => console.error('cleanup:', e.code))
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
