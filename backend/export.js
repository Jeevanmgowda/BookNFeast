// CSV exports for the manager's reports. Each export returns the file as a
// string so the client can download it without a second request.
const { today, add } = require('./time')
const { check } = require('./actions')

// One CSV cell. Quotes are doubled, and a leading = + - @ is prefixed with a
// single quote so a spreadsheet does not treat a guest name as a formula.
function cell(v) {
  if (v == null) return ''
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function toCsv(columns, rows) {
  const head = columns.map((c) => cell(c.label)).join(',')
  const body = rows.map((r) => columns.map((c) => cell(c.value(r))).join(',')).join('\n')
  return body ? head + '\n' + body : head
}

const money = (n) => (Number.isFinite(+n) ? Math.round(+n) : 0)

async function exportBookings(db) {
  const rows = await db.collection('bookings').find({}).sort({ checkIn: -1 }).toArray()
  const columns = [
    { label: 'Booking ID', value: (b) => b.id },
    { label: 'Guest', value: (b) => b.guestName },
    { label: 'Room', value: (b) => b.roomNumber },
    { label: 'Table', value: (b) => b.tableNumber },
    { label: 'Check in', value: (b) => b.checkIn },
    { label: 'Check out', value: (b) => b.checkOut },
    { label: 'Time', value: (b) => b.time },
    { label: 'Party', value: (b) => b.party },
    { label: 'Amount', value: (b) => money(b.amount) },
    { label: 'Status', value: (b) => b.status },
  ]
  return { filename: 'bookings-' + today() + '.csv', csv: toCsv(columns, rows), rows: rows.length }
}

async function exportOrders(db) {
  const rows = await db.collection('orders').find({}).sort({ createdAt: -1 }).toArray()
  const columns = [
    { label: 'Order ID', value: (o) => o.id },
    { label: 'Table', value: (o) => o.tableNumber },
    { label: 'Room', value: (o) => o.roomNumber },
    { label: 'Items', value: (o) => (o.items || []).map((i) => i.qty + 'x ' + i.name).join('; ') },
    { label: 'Subtotal', value: (o) => money(o.subtotal) },
    { label: 'Tax', value: (o) => money(o.tax) },
    { label: 'Total', value: (o) => money(o.total) },
    { label: 'Status', value: (o) => o.status },
    { label: 'Created', value: (o) => o.createdAt },
    { label: 'Completed', value: (o) => o.completedAt },
  ]
  return { filename: 'orders-' + today() + '.csv', csv: toCsv(columns, rows), rows: rows.length }
}

// Daily revenue for the same 63-day window the dashboard reports use: hotel
// income from checked-out stays and dining income from completed orders.
async function exportRevenue(db) {
  const t = today()
  const from = add(t, -63)
  const bookings = await db.collection('bookings').find({ status: 'checked-out' }).toArray()
  const orders = await db.collection('orders').find({ status: 'completed' }).toArray()
  const hotel = {},
    food = {}
  for (const b of bookings) {
    const d = String(b.checkedOutAt || '').slice(0, 10)
    if (d >= from && d <= t) hotel[d] = (hotel[d] || 0) + money(b.amount)
  }
  for (const o of orders) {
    const d = String(o.completedAt || '').slice(0, 10)
    if (d >= from && d <= t) food[d] = (food[d] || 0) + money(o.total)
  }
  const rows = []
  for (let i = 0; i <= 63; i++) {
    const d = add(from, i)
    if (!hotel[d] && !food[d]) continue
    rows.push({ date: d, hotel: hotel[d] || 0, food: food[d] || 0, total: (hotel[d] || 0) + (food[d] || 0) })
  }
  const columns = [
    { label: 'Date', value: (r) => r.date },
    { label: 'Hotel', value: (r) => r.hotel },
    { label: 'Dining', value: (r) => r.food },
    { label: 'Total', value: (r) => r.total },
  ]
  return { filename: 'revenue-' + t + '.csv', csv: toCsv(columns, rows), rows: rows.length }
}

const kinds = { bookings: exportBookings, orders: exportOrders, revenue: exportRevenue }

// Manager-only export. Returns { filename, csv, rows } for the chosen kind.
async function exportReport({ db, user, body: p }) {
  check(user.role === 'manager', 'Access denied', 403)
  const run = Object.hasOwn(kinds, p.kind) && kinds[p.kind]
  check(run, 'Choose bookings, orders or revenue')
  return run(db)
}

module.exports = { exportReport, toCsv, cell }
