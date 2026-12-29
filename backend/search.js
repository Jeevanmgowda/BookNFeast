// Staff-wide search across the collections a staff member can see. Each hit
// carries the collection, a label and the record id so the UI can jump to it.
const { check, clean } = require('./actions')

const LIMIT = 8

// Case-insensitive substring match on a few fields of one record.
function matches(row, fields, needle) {
  for (const f of fields) {
    const v = row[f]
    if (v != null && String(v).toLowerCase().includes(needle)) return true
  }
  return false
}

const sources = {
  bookings: {
    fields: ['guestName', 'roomNumber', 'tableNumber', 'id'],
    label: (b) => b.guestName || 'Booking ' + b.id,
    detail: (b) => [b.roomNumber && 'Room ' + b.roomNumber, b.tableNumber && 'Table ' + b.tableNumber, b.checkIn, b.status]
      .filter(Boolean)
      .join(' · '),
    roles: ['manager', 'desk'],
  },
  guests: {
    fields: ['name', 'phone'],
    label: (g) => g.name,
    detail: (g) => g.phone || '',
    roles: ['manager', 'desk'],
  },
  rooms: {
    fields: ['number', 'type'],
    label: (r) => 'Room ' + r.number,
    detail: (r) => [r.type, r.status].filter(Boolean).join(' · '),
    roles: ['manager', 'desk'],
  },
  tables: {
    fields: ['number', 'section'],
    label: (t) => 'Table ' + t.number,
    detail: (t) => [t.section, t.status].filter(Boolean).join(' · '),
    roles: ['manager', 'service'],
  },
  menuItems: {
    fields: ['name', 'category'],
    label: (m) => m.name,
    detail: (m) => [m.category, m.available ? 'available' : 'unavailable'].filter(Boolean).join(' · '),
    roles: ['manager', 'service'],
  },
  orders: {
    fields: ['id', 'tableNumber', 'roomNumber'],
    label: (o) => 'Order ' + String(o.id).slice(0, 8),
    detail: (o) => [o.tableNumber && 'Table ' + o.tableNumber, o.roomNumber && 'Room ' + o.roomNumber, o.status]
      .filter(Boolean)
      .join(' · '),
    roles: ['manager', 'service'],
  },
}

// Search every collection the caller's role may see. Returns hits grouped by
// collection, each capped at LIMIT, plus the total count.
async function search({ db, user, body: p }) {
  const q = clean(p.q).toLowerCase()
  check(q.length >= 2, 'Type at least two characters')
  const needle = q.slice(0, 60)
  const groups = {}
  let total = 0
  const visible = Object.entries(sources).filter(([, src]) => src.roles.includes(user.role))
  const lists = visible.length ? await db.batch(visible.map(([name]) => db.collection(name).find({}))) : []
  for (const [i, [name, src]] of visible.entries()) {
    const hits = lists[i].filter((r) => matches(r, src.fields, needle)).slice(0, LIMIT)
    if (!hits.length) continue
    groups[name] = hits.map((r) => ({ id: r.id, label: src.label(r), detail: src.detail(r) }))
    total += hits.length
  }
  return { query: q, total, groups }
}

module.exports = { search, sources, LIMIT }
