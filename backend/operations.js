const {today,now,add}=require('./time')
// Staff screens load this many days of history; older records come from /history.
const WINDOW = 90
const {check,clean,number}=require('./actions')
const {insights}=require('./insights')
const identity=({id,role,username})=>({id,role,username})
// Everything a signed-in page shows. `session` is an optional query for the caller's session row:
// it runs in the same round trip, and state() returns null when it finds nothing or when the
// account no longer matches `user` (server.js then starts over from the current session).
async function state({ user, db }, session) {
  const role = user.role,
    manager = role === 'manager',
    guest = role === 'guest'
  const data = { user: identity(user), today: today() }
  // Each list is one query; they do not depend on each other, so they go to the database together
  // (one round trip instead of up to eleven).
  const reads = []
  const read = (name, filter = {}, limit = 0) =>
    reads.push([
      db.collection(name).find(filter, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(limit),
      (rows) => (data[name] = rows),
    ])
  const since = add(today(), -WINDOW)
  data.since = since
  read('menuItems', guest ? { available: true } : {})
  if (guest) read('orders', { owner: user.id })
  if (role !== 'service') read('bookings', guest ? { owner: user.id } : { checkIn: { $gte: since } })
  let old = []
  if (!guest) {
    read('tables')
    read('reservations', { date: { $gte: since } })
    if (role === 'service')
      reads.push([db.collection('bookings').find({ kind: 'dinner', checkIn: { $gte: since } }, { projection: { _id: 0 } }), (rows) => (data.bookings = rows)])
    if (role !== 'service') {
      read('rooms')
      read('guests')
    }
    if (role !== 'desk') {
      read('orders', { createdAt: { $gte: since } })
      // Open bills stay visible however old they are.
      reads.push([db.collection('orders').find({ status: 'active', createdAt: { $lt: since } }, { projection: { _id: 0 } }), (rows) => (old = rows)])
    }
  }
  if (manager) {
    read('staff')
    read('activity', {}, 20)
  }
  // Whether this account uses two-step sign-in, for the Settings page; never the secret itself.
  reads.push([db.collection('users').find({ id: user.id }).limit(1), ([u]) => (data.user.twoFactor = !!u?.totp)])
  let current = user
  if (session) reads.push([session.limit(1), ([row]) => (current = row)])
  data.twoFactorAvailable = require('./totp').available()
  const results = await db.batch(reads.map(([find]) => find))
  reads.forEach(([, done], i) => done(results[i]))
  if (!current || ['id', 'role', 'username'].some((k) => current[k] !== user[k])) return null
  if (old.length) data.orders.push(...old)
  if (manager) data.report = insights(data)
  return data
}

// The sample catalog: 15 rooms, 20 tables, 40 dishes. Fills empty collections; dishes are added by name.
async function starter(db) {
  const { buildSeedRecords } = require('./seed-data')
  const rows = { rooms: [], tables: [], menuItems: [], guests: [], staff: [] }
  // Four room categories; sample guests and a staff roster (no sign-in accounts) for demos.
  const types = [
    ['Standard', 2, 2500, 'AC, WiFi, TV'],
    ['Deluxe', 2, 4500, 'AC, WiFi, TV, city view'],
    ['Suite', 4, 8000, 'AC, WiFi, TV, lounge, bathtub'],
    ['Presidential', 4, 15000, 'AC, WiFi, TV, lounge, terrace, butler'],
  ]
  for (const { collection: c, record: r } of buildSeedRecords()) {
    if (c === 'rooms') {
      const [type, capacity, pricePerNight, amenities] = types[rows.rooms.length % 4]
      rows.rooms.push({ number: r.number, floor: r.floor, type, capacity, pricePerNight, amenities, status: 'available' })
    } else if (c === 'tables') rows.tables.push({ number: String(r.number), capacity: r.capacity, section: r.section, status: 'available' })
    else if (c === 'menuItems') rows.menuItems.push({ name: r.name, category: r.category, price: r.price, description: r.description, veg: r.veg, available: true })
    else if (c === 'guests' || c === 'staff') rows[c].push({ ...r, id: undefined, createdAt: undefined })
  }
  const added = {}
  for (const [c, list] of Object.entries(rows)) {
    // Staff sign-in accounts don't count: the roster is added once, beside them.
    const existing = await db.collection(c).find({}).toArray()
    // Dishes merge by name, so a menu set up earlier still gets sample dishes added later.
    const names = new Set(existing.map((x) => x.name))
    const fresh = c === 'menuItems' ? list.filter((x) => !names.has(x.name)) : list
    if (!fresh.length || (c === 'staff' ? existing.some((s) => !s.userId) : c !== 'menuItems' && existing.length)) continue
    await db.collection(c).insertMany(fresh.map((x) => ({ ...x, id: crypto.randomUUID(), createdAt: now() })))
    added[c] = fresh.length
  }
  return { ok: true, added }
}
async function catalog({db,user,body:p},userRecord){
    check(
      user.role === 'manager' || (user.role === 'desk' && p.collection === 'guests'),
      'Access denied',
      403,
    )
    const c = p.collection
    if (c === 'starter') return starter(db)
    let row
    if (c === 'rooms' || c === 'tables') {
      row = { number: clean(p.number), capacity: number(p.capacity), status: 'available' }
      if (c === 'rooms')
        Object.assign(row, { type: clean(p.type), pricePerNight: number(p.pricePerNight, 1000000) })
      else row.section = clean(p.section)
    } else if (c === 'menuItems')
      row = {
        name: clean(p.name),
        category: clean(p.category),
        price: number(p.price, 100000),
        available: true,
      }
    else if (c === 'guests') row = { name: clean(p.name), phone: clean(p.phone) }
    else if (c === 'staff') {
      check(['service', 'desk', 'manager'].includes(p.role), 'Select role')
      check(user.role === 'manager', 'Access denied', 403)
      const u = userRecord ? await userRecord(db, p.username, p.password, p.role) : {id:crypto.randomUUID(),username:clean(p.username),role:p.role}
      row = {
        name: u.username,
        role: u.role,
        department: p.role === 'service' ? 'Restaurant' : 'Hotel',
        userId: u.id,
      }
    } else check(false)
    await db.collection(c).insertOne({ ...row, id: crypto.randomUUID(), createdAt: now() })
    return { ok: true }
}
async function availability({db,user,body:p}){
    check(user.role === 'manager', 'Access denied', 403)
    const id = clean(p.id)
    if (p.collection === 'menuItems')
      await db.collection('menuItems').updateOne({ id }, { $set: { available: p.available === true } })
    else if (p.collection === 'tables') {
      // Only a free table can go into maintenance; upcoming seatings must be moved first.
      // Lock the table row first, then check, so a booking saved at the same moment is seen.
      await db.client.withSession((session) =>
        session.withTransaction(async () => {
          const r = await db.collection('tables').updateOne({ id, status: { $ne: 'occupied' } }, { $set: { status: p.available ? 'available' : 'maintenance' } }, { session })
          check(r.matchedCount, 'Table has an open bill')
          if (!p.available)
            check(!(await db.collection('reservations').findOne({ tableId: id, status: 'confirmed', date: { $gte: today() } }, { session })), 'Table has an upcoming reservation')
        }),
      )
    } else {
      check(p.collection === 'rooms')
      await db.client.withSession((session) =>
        session.withTransaction(async () => {
          check(
            !(await db
              .collection('bookings')
              .findOne({ roomId: id, status: { $in: ['confirmed', 'checked-in'] } }, { session })),
            'Room has a reservation',
          )
          await db
            .collection('rooms')
            .updateOne({ id }, { $set: { status: p.available ? 'available' : 'maintenance' } }, { session })
        }),
      )
    }
    return { ok: true }
}
const editable = {
  rooms: { type: clean, capacity: (v) => number(v), pricePerNight: (v) => number(v, 1000000) },
  tables: { section: clean, capacity: (v) => number(v) },
  menuItems: { category: clean, price: (v) => number(v, 100000) },
  guests: { name: clean, phone: clean },
}
const canEdit = (user, c) => user.role === 'manager' || (user.role === 'desk' && c === 'guests')
async function log(db, user, kind, summary) {
  await db.collection('activity').insertOne({ id: crypto.randomUUID(), kind, actor: user.id, actorName: user.username, summary, createdAt: now(), outcome: 'approved' })
}
async function edit({ db, user, body: p }) {
  const fields = Object.hasOwn(editable, p.collection) && editable[p.collection]
  check(fields, 'Choose what to edit')
  check(canEdit(user, p.collection), 'Access denied', 403)
  const patch = {}
  for (const [k, parse] of Object.entries(fields)) if (p[k] != null && p[k] !== '') patch[k] = parse(p[k])
  check(Object.keys(patch).length, 'Nothing to change')
  const r = await db.collection(p.collection).updateOne({ id: clean(p.id) }, { $set: { ...patch, updatedAt: now() } })
  check(r.matchedCount, 'Record not found', 404)
  await log(db, user, 'edit ' + p.collection, Object.keys(patch).join(', '))
  return { ok: true }
}
async function remove({ db, user, body: p }) {
  const c = p.collection,
    id = clean(p.id)
  check(Object.hasOwn(editable, c), 'Choose what to delete')
  check(canEdit(user, c), 'Access denied', 403)
  const row = await db.collection(c).findOne({ id })
  check(row, 'Record not found', 404)
  if (c === 'rooms')
    check(!(await db.collection('bookings').findOne({ roomId: id, status: { $in: ['confirmed', 'checked-in'] } })), 'Room has a current or upcoming booking')
  if (c === 'tables') {
    check(!(await db.collection('orders').findOne({ tableId: id, status: 'active' })), 'Table has an open bill')
    check(!(await db.collection('reservations').findOne({ tableId: id, status: 'confirmed', date: { $gte: today() } })), 'Table has an upcoming reservation')
  }
  await db.collection(c).deleteOne({ id })
  await log(db, user, 'delete ' + c, row.name || row.number || id)
  // Keep the deleted row for ten minutes so the person who deleted it can undo. It is a private
  // draft: only that user can restore it, and expired drafts are cleaned up at sign-in.
  const undo = 'undo-' + crypto.randomUUID()
  const { _id, ...copy } = row
  await db.collection('drafts').insertOne({ id: undo, kind: 'undo-delete', owner: user.id, collection: c, row: copy, expires: new Date(Date.now() + 600000) })
  return { ok: true, undo }
}
// Undo a delete: puts the same record back, with the same id, if nothing has taken its place.
async function restore({ db, user, body: p }) {
  const d = await db.collection('drafts').findOne({ id: clean(p.undo), owner: user.id, kind: 'undo-delete' })
  check(d && d.expires > new Date(), 'Undo is no longer available', 410)
  check(canEdit(user, d.collection), 'Access denied', 403)
  // The unique index on number or name refuses the insert if a new record already uses it.
  await db.collection(d.collection).insertOne(d.row)
  await db.collection('drafts').deleteOne({ id: d.id })
  await log(db, user, 'restore ' + d.collection, d.row.name || d.row.number || d.row.id)
  return { ok: true }
}
// Older records than the state window, newest first, about 50 at a time.
async function history({ db, user, body: p }) {
  const field = { bookings: 'checkIn', activity: 'createdAt' }[p.kind]
  check(['bookings', 'activity'].includes(p.kind), 'Choose bookings or activity')
  check(field, 'Choose bookings or activity')
  check(user.role === 'manager' || (user.role === 'desk' && p.kind === 'bookings'), 'Access denied', 403)
  check(typeof p.before === 'string' && p.before.length <= 30, 'Check your entries')
  const col = db.collection(p.kind),
    opts = { projection: { _id: 0 } }
  const rows = await col.find({ [field]: { $lt: p.before } }, opts).sort({ [field]: -1 }).limit(50).toArray()
  if (rows.length < 50) return rows
  // The next page starts before the oldest value, so return every row sharing it.
  const last = rows[rows.length - 1][field]
  const ids = new Set(rows.map((r) => r.id))
  return rows.concat((await col.find({ [field]: last }, opts).toArray()).filter((r) => !ids.has(r.id)))
}
module.exports={identity,state,catalog,availability,edit,remove,restore,history}
