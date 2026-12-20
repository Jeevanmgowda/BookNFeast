const {today,now}=require('./time')
const {check,clean,number}=require('./actions')
const {insights}=require('./insights')
const identity=({id,role,username})=>({id,role,username})
async function state({ user, db, mode }) {
  const role = user.role,
    manager = role === 'manager',
    guest = role === 'guest'
  const data = { user: identity(user), today: today(), mode }
  async function read(name, filter = {}, limit = 0) {
    data[name] = await db
      .collection(name)
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray()
  }
  await read('menuItems', guest ? { available: true } : {})
  if (role !== 'service') await read('bookings', guest ? { owner: user.id } : {})
  if (!guest) {
    await read('tables')
    await read('reservations')
    if (role === 'service')
      data.bookings = await db
        .collection('bookings')
        .find({ kind: 'dinner' }, { projection: { _id: 0 } })
        .toArray()
    if (role !== 'service') {
      await read('rooms')
      await read('guests')
    }
    if (role !== 'desk') await read('orders')
  }
  if (manager) {
    await read('staff')
    await read('activity', {}, 20)
    data.report = insights(data)
  }
  return data
}

async function catalog({db,user,body:p},userRecord){
    check(
      user.role === 'manager' || (user.role === 'desk' && p.collection === 'guests'),
      'Access denied',
      403,
    )
    const c = p.collection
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
    else {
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
module.exports={identity,state,catalog,availability}
