const randomUUID = () => globalThis.crypto.randomUUID()
const { now, today, days } = require('./time')
function check(ok, message = 'Check your entries', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
function clean(v) {
  check(typeof v === 'string' && v.trim() && v.length <= 100)
  return v.trim()
}
function number(v, max = 100) {
  check(Number.isInteger(+v) && +v >= 1 && +v <= max)
  return +v
}
function date(v) {
  check(
    typeof v === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().startsWith(v) &&
      v >= today(),
    'Select a valid date from today onward',
  )
  return v
}
const conflict = 'Availability changed. Review another option before approving.'
function windows(d) {
  return Array.from({ length: 10 }, (_, i) => String(12 + i) + ':00').filter((t) => d + 'T' + t > now())
}
// Each claim covers one room night or one hour of table service.
async function options(db, p, s) {
  const party = number(p.party),
    start = date(p.checkIn)
  const n = p.kind === 'dinner' ? 0 : (Date.parse(date(p.checkOut)) - Date.parse(start)) / 86400000
  check(p.kind === 'dinner' || (n >= 1 && n <= 60), 'Choose a stay of 1–60 nights')
  const nights = days(start, n),
    hours = windows(start)
  const [rooms, tables] = await db.batch(
    [
      db.collection('rooms').find({ status: 'available', capacity: { $gte: party } }),
      db.collection('tables').find({ status: { $in: ['available', 'occupied'] }, capacity: { $gte: party } }),
    ],
    { session: s },
  )
  const slots = rooms
    .flatMap((r) => nights.map((d) => r.id + ':' + d))
    .concat(tables.flatMap((t) => hours.map((h) => t.id + ':' + start + 'T' + h)))
  const used = new Set(
    (
      await db
        .collection('claims')
        .find({ slot: { $in: slots } }, { session: s })
        .toArray()
    ).map((c) => c.slot),
  )
  return {
    rooms: rooms
      .filter((r) => nights.every((d) => !used.has(r.id + ':' + d)))
      .map(({ id, number, type, pricePerNight, capacity, floor, amenities }) => ({ id, number, type, pricePerNight, capacity, floor, amenities })),
    dining: hours.flatMap((time) =>
      tables
        .filter(
          (t) =>
            (t.status === 'available' ||
              start > today() ||
              start + 'T' + time > new Date(Date.parse(now()) + 3600000).toISOString()) &&
            !used.has(t.id + ':' + start + 'T' + time),
        )
        .map((t) => ({ time, id: t.id, number: t.number, section: t.section })),
    ),
    nights,
  }
}
async function prepare(db, user, p, s) {
  const { kind } = p
  const manager = user.role === 'manager',
    hotel = manager || user.role === 'desk',
    food = manager || user.role === 'service'
  const get = async (col, id) => {
    const row = await db.collection(col).findOne({ id: clean(id) }, { session: s })
    check(row, conflict, 409)
    return row
  }
  if (['room', 'both', 'dinner'].includes(kind)) {
    check(hotel || user.role === 'guest' || (kind === 'dinner' && food), 'Access denied', 403)
    // Bookings need no payment, so one guest account cannot hold more than a few at once.
    if (user.role === 'guest')
      check(
        (await db.collection('bookings').countDocuments({ owner: user.id, status: { $in: ['confirmed', 'checked-in'] } }, { session: s })) < 3,
        'You can hold up to 3 open reservations. Contact the front desk to change one.',
        409,
      )
    const { rooms, dining, nights } = await options(db, p, s)
    const room = rooms.find((r) => r.id === p.roomId),
      table = dining.find((t) => t.id === p.tableId && t.time === p.time)
    check((!nights.length || room) && (kind === 'room' || table), conflict, 409)
    const data = {
      kind,
      guestName: user.role === 'guest' ? user.username : clean(p.guestName),
      party: +p.party,
      checkIn: p.checkIn,
      amount: 0,
    }
    const slots = []
    if (nights.length) {
      Object.assign(data, {
        roomId: room.id,
        roomNumber: room.number,
        checkOut: p.checkOut,
        amount: nights.length * room.pricePerNight,
      })
      slots.push(...nights.map((d) => room.id + ':' + d))
    }
    if (kind !== 'room') {
      Object.assign(data, { tableId: table.id, tableNumber: table.number, time: table.time })
      slots.push(table.id + ':' + p.checkIn + 'T' + table.time)
    }
    return { kind, data, slots }
  }
  // Dishes are priced from the menu on the server; the client only sends ids and quantities.
  const priced = async (list) => {
    check(Array.isArray(list) && list.length && list.length <= 50, 'Choose a dish')
    const items = []
    const ids = list.map((i) => clean(i.menuId))
    const menu = new Map((await db.collection('menuItems').find({ id: { $in: ids } }, { session: s }).toArray()).map((m) => [m.id, m]))
    for (const [n, i] of list.entries()) {
      const m = menu.get(ids[n])
      check(m?.available, conflict, 409)
      items.push({ menuId: m.id, name: m.name, qty: number(i.qty), price: m.price })
    }
    const subtotal = items.reduce((a, i) => a + i.qty * i.price, 0),
      tax = Math.round(subtotal * 0.05)
    return { items, subtotal, tax, total: subtotal + tax }
  }
  // Guests order to their room while checked in, or ahead for today's dinner table.
  if (kind === 'guest-order') {
    check(user.role === 'guest', 'Access denied', 403)
    check(require('./config').flag('guest-ordering'), 'Online food ordering is paused right now. Please order with the restaurant staff.', 503)
    const b = await db.collection('bookings').findOne({ id: clean(p.bookingId), owner: user.id }, { session: s })
    check(b, 'Choose one of your reservations', 404)
    const room = b.status === 'checked-in' && b.roomId,
      table = b.tableId && b.checkIn === today() && b.status === 'confirmed'
    check(room || table, 'Ordering opens when you are checked in, or on the day of your dinner reservation.', 409)
    check(
      (await db.collection('orders').countDocuments({ owner: user.id, status: 'active' }, { session: s })) < 3,
      'You have 3 orders in progress. Wait for one to be served first.',
      409,
    )
    return {
      kind,
      data: {
        bookingId: b.id,
        ...(room ? { roomNumber: b.roomNumber } : { tableNumber: b.tableNumber, time: b.time }),
        ...(await priced(p.items)),
      },
    }
  }
  if (kind === 'order') {
    check(food, 'Access denied', 403)
    const table = await get('tables', p.tableId)
    check(table.status === 'available', conflict, 409)
    const booking = p.reservationId ? await get('reservations', p.reservationId) : null
    if (booking)
      check(
        booking.status === 'confirmed' && booking.tableId === table.id && booking.date === today(),
        'Review the seating again',
        409,
      )
    return {
      kind,
      data: {
        reservationId: booking?.id || null,
        tableId: table.id,
        tableNumber: table.number,
        ...(await priced(p.items)),
      },
    }
  }
  if (kind === 'complete') {
    check(food, 'Access denied', 403)
    const o = await get('orders', p.id)
    check(o.status === 'active', conflict, 409)
    // Guest orders never hold a table; staff orders free theirs when the bill is settled.
    return {
      kind,
      data: {
        id: o.id,
        tableId: o.owner ? null : o.tableId,
        tableNumber: o.tableNumber ?? null,
        roomNumber: o.roomNumber ?? null,
        reservationId: o.reservationId || null,
        total: o.total,
      },
    }
  }
  check(hotel, 'Access denied', 403)
  check(['check-in', 'check-out', 'cancel'].includes(kind))
  const b = await get('bookings', p.id)
  if (kind === 'cancel' && b.tableId)
    check(
      !(await db.collection('reservations').findOne({ id: b.id, status: 'seated' }, { session: s })),
      'The party is already seated',
      409,
    )
  check(b.status === (kind === 'check-out' ? 'checked-in' : 'confirmed'), conflict, 409)
  if (kind === 'check-in') {
    check(b.roomId && b.checkIn <= today() && b.checkOut > today(), 'Check the arrival date')
    check(
      !(await db.collection('bookings').findOne({ roomId: b.roomId, status: 'checked-in' }, { session: s })),
      'Room still occupied',
      409,
    )
  }
  return {
    kind,
    data: {
      id: b.id,
      guestName: b.guestName,
      roomNumber: b.roomNumber ?? null,
      tableNumber: b.tableNumber ?? null,
      amount: b.amount,
    },
  }
}
async function save(db, user, draft, s) {
  const { kind, data, slots } = draft.preview,
    id = draft.id,
    createdAt = now()
  // New rows are collected and saved together at the end, in one round trip: the locks taken by
  // the updates are held for less time.
  const rows = []
  const insert = (c, row) => rows.push([c, row])
  const update = async (c, query, patch) => {
    const r = await db.collection(c).updateOne(query, { $set: patch }, { session: s })
    check(r.matchedCount, conflict, 409)
  }
  if (slots) {
    // Compete with maintenance changes on the same room document.
    if (data.roomId) await update('rooms', { id: data.roomId, status: 'available' }, { lastBooking: id })
    // Same for tables: this row lock orders the booking against a switch into maintenance.
    if (data.tableId) await update('tables', { id: data.tableId, status: { $ne: 'maintenance' } }, { lastBooking: id })
    for (const slot of slots) insert('claims', { slot, bookingId: id })
    insert('bookings', { ...data, id, owner: user.id, createdAt, status: 'confirmed' })
    if (data.tableId)
      insert('reservations', {
        id,
        tableId: data.tableId,
        date: data.checkIn,
        time: data.time,
        party: data.party,
        status: 'confirmed',
      })
  } else if (kind === 'order') {
    await update('tables', { id: data.tableId, status: 'available' }, { status: 'occupied' })
    if (data.reservationId) {
      await update('reservations', { id: data.reservationId, status: 'confirmed' }, { status: 'seated' })
      await db
        .collection('bookings')
        .updateOne({ id: data.reservationId, kind: 'dinner' }, { $set: { status: 'seated' } }, { session: s })
    }
    insert('orders', { ...data, id, createdAt, status: 'active' })
  } else if (kind === 'guest-order') {
    insert('orders', { ...data, id, owner: user.id, createdAt, status: 'active' })
  } else if (kind === 'complete') {
    await update('orders', { id: data.id, status: 'active' }, { status: 'completed', completedAt: createdAt })
    if (data.tableId) await update('tables', { id: data.tableId }, { status: 'available' })
    // The seating is over once its bill is paid.
    if (data.reservationId) {
      await db.collection('reservations').updateOne({ id: data.reservationId, status: 'seated' }, { $set: { status: 'completed' } }, { session: s })
      await db.collection('bookings').updateOne({ id: data.reservationId, status: 'seated' }, { $set: { status: 'completed' } }, { session: s })
    }
  } else {
    const patch =
      kind === 'check-in'
        ? { status: 'checked-in', checkedInAt: createdAt }
        : kind === 'check-out'
          ? { status: 'checked-out', checkedOutAt: createdAt }
          : { status: 'cancelled' }
    await update('bookings', { id: data.id }, patch)
    if (kind === 'cancel') {
      await db.collection('claims').deleteMany({ bookingId: data.id }, { session: s })
      await db
        .collection('reservations')
        .updateOne({ id: data.id }, { $set: { status: 'cancelled' } }, { session: s })
    }
    if (kind === 'check-out')
      await db
        .collection('claims')
        .deleteMany({ bookingId: data.id, slot: { $regex: ':\\d{4}-\\d{2}-\\d{2}$' } }, { session: s })
  }
  const summary = data.guestName || (data.roomNumber ? 'Room ' + data.roomNumber : data.tableNumber ? 'Table ' + data.tableNumber : '')
  insert('activity', { id, kind, actor: user.id, actorName: user.username, summary, createdAt, outcome: 'approved' })
  await db.insertAll(rows, { session: s })
  await update('drafts', { id }, { saved: true })
}
async function confirm(db, user, id) {
  const query = { id: clean(id), owner: user.id, sessionId: user.sessionId }
  try {
    await db.client.withSession((s) =>
      s.withTransaction(async () => {
        const draft = await db.collection('drafts').findOne(query, { session: s })
        check(draft && draft.expires > new Date(), 'Draft expired. Review again.', 409)
        if (draft.saved) return
        const current = await prepare(db, user, draft.input, s)
        // Compare against the stored string: JSONB storage does not keep object key order.
        check(JSON.stringify(current) === draft.fingerprint, conflict, 409)
        await save(db, user, draft, s)
      }),
    )
  } catch (e) {
    if (e.code !== 11000) throw e
    check(await db.collection('drafts').findOne({ ...query, saved: true }), conflict, 409)
  }
  return { id, saved: true }
}
async function preview(db, user, input) {
  const result = await prepare(db, user, input)
  const id = randomUUID()
  await db
    .collection('drafts')
    .insertOne({
      id,
      owner: user.id,
      sessionId: user.sessionId,
      input,
      preview: result,
      fingerprint: JSON.stringify(result),
      expires: new Date(Date.now() + 900000),
    })
  return { id, kind: result.kind, data: result.data }
}
module.exports = { preview, confirm, options, check, number, clean }
