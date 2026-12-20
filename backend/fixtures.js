const { buildSeedRecords } = require('./seed-data')
const { today, add } = require('./time')
// Sample property with two months of sales history. Tests only.
module.exports = function fixtures() {
  const data = {
    rooms: [],
    tables: [],
    guests: [],
    menuItems: [],
    staff: [],
    bookings: [],
    orders: [],
    claims: [],
  }
  for (const { collection, record } of buildSeedRecords()) {
    if (!['rooms', 'tables', 'guests', 'menuItems', 'staff'].includes(collection)) continue
    const i = data[collection].length
    record.id = collection + i
    if (collection === 'rooms')
      Object.assign(record, {
        type: ['Standard', 'Deluxe', 'Suite'][i % 3],
        capacity: i % 3 === 2 ? 4 : 2,
        pricePerNight: [2500, 4500, 8000][i % 3],
      })
    if (['rooms', 'tables'].includes(collection)) record.status = 'available'
    data[collection].push(record)
  }
  const t = today()
  for (let i = -64; i <= 6; i++) {
    const d = add(t, i),
      weekend = [5, 6].includes(new Date(d).getUTCDay())
    const count = i === -2 ? 1 : i > 0 ? 7 - i : weekend ? 12 : 7 + ((i + 66) % 3)
    for (let j = 0; j < count; j++) {
      const room = data.rooms[j],
        guest = data.guests[(j + i + 70) % 10],
        id = 'stay' + i + '-' + j
      const past = i < 0
      data.bookings.push({
        id,
        guestName: guest.name,
        guestId: guest.id,
        roomId: room.id,
        roomNumber: room.number,
        checkIn: d,
        checkOut: add(d, 1),
        party: 2,
        amount: room.pricePerNight,
        status: past ? 'checked-out' : i === 0 && j < 4 ? 'checked-in' : 'confirmed',
        checkedOutAt: past ? add(d, 1) + 'T09:30:00' : null,
      })
      if (!past) data.claims.push({ slot: room.id + ':' + d, bookingId: id })
    }
    if (i >= 0) continue
    for (let j = 0; j < count; j++) {
      const m = data.menuItems[[8, 2, 4, 9, 10, 17][j % 6]],
        qty = 1 + (j % 3),
        total = Math.round(m.price * qty * 1.05)
      const time = d + 'T' + [12, 13, 19, 20, 20, 21][j % 6] + ':15:00'
      data.orders.push({
        id: 'sale' + i + '-' + j,
        tableId: data.tables[j].id,
        tableNumber: j + 1,
        items: [{ menuId: m.id, name: m.name, price: m.price, qty }],
        createdAt: time,
        completedAt: time,
        total,
        status: 'completed',
      })
    }
  }
  data.bookings.push({
    id: 'cancel-sample',
    status: 'cancelled',
    checkIn: t,
    checkOut: add(t, 1),
    roomNumber: '101',
    guestName: 'Sample',
    amount: 2500,
  })
  return data
}
