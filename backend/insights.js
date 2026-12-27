const { days, today, add, now } = require('./time')
const sum = (a) => a.reduce((s, x) => s + x, 0)
const mean = (a) => (a.length ? sum(a) / a.length : 0)
const rank = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])
const dayOf = (t) => t?.slice(0, 10)
// Manager extras over the last 30 days. Each part is null when there is too little data to say anything.
function extras({ rooms = [], tables = [], bookings = [], orders = [], reservations = [] }, t) {
  const start = add(t, -30)
  const month = days(start, 30)
  const sold = orders.filter((o) => o.status === 'completed' && dayOf(o.completedAt) >= start && dayOf(o.completedAt) < t)
  const qty = {}
  for (const o of sold) for (const i of o.items) qty[i.name] = (qty[i.name] || 0) + i.qty
  const popular = rank(qty)
    .slice(0, 5)
    .map(([name, n]) => ({ name, qty: n }))
  // Cancellations per week, by check-in date, for the last 8 full weeks.
  const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map((w) => {
    const from = add(t, -7 * (w + 1)),
      to = add(t, -7 * w)
    const inWeek = bookings.filter((b) => b.checkIn >= from && b.checkIn < to)
    return { from, total: inWeek.length, cancelled: inWeek.filter((b) => b.status === 'cancelled').length }
  })
  const kept = bookings.filter((b) => b.status !== 'cancelled' && b.checkIn >= add(t, -90) && b.checkIn < t)
  const per = {}
  for (const b of kept) if (b.guestName) per[b.guestName] = (per[b.guestName] || 0) + 1
  const guests = Object.values(per)
  const stays = bookings.filter((b) => b.roomId && b.status !== 'cancelled')
  const nightsUsed = sum(month.map((d) => new Set(stays.filter((b) => b.checkIn <= d && d < b.checkOut).map((b) => b.roomId)).size))
  const seatings = reservations.filter((r) => r.status !== 'cancelled' && r.date >= start && r.date < t).length
  return {
    popular: popular.length ? popular : null,
    cancellations: sum(weeks.map((w) => w.total)) >= 5 ? weeks : null,
    returning: guests.length >= 5 ? { guests: guests.length, returning: guests.filter((n) => n > 1).length } : null,
    roomUse: rooms.length && stays.length ? Math.round((nightsUsed / (rooms.length * 30)) * 100) : null,
    tableUse: tables.length && seatings ? Math.round((seatings / (tables.length * 30)) * 10) / 10 : null,
  }
}
function insights({ rooms, bookings, orders, menuItems, tables, reservations }, t = today()) {
  const stays = bookings.filter((b) => b.roomId && b.status !== 'cancelled')
  const occupied = (d) =>
    new Set(stays.filter((b) => b.checkIn <= d && d < b.checkOut).map((b) => b.roomId)).size
  const history = days(add(t, -63), 63).map((date) => {
    const sold = orders.filter((o) => o.status === 'completed' && dayOf(o.completedAt) === date)
    const portions = {}
    for (const order of sold)
      for (const i of order.items) portions[i.menuId] = (portions[i.menuId] || 0) + i.qty
    const hotel = sum(
      stays.filter((b) => b.status === 'checked-out' && dayOf(b.checkedOutAt) === date).map((b) => b.amount),
    )
    const food = sum(sold.map((o) => o.total))
    return { date, hotel, food, total: hotel + food, portions, rooms: occupied(date) }
  })
  const recent = history.slice(-7),
    hours = {}
  for (const o of orders)
    if (o.createdAt >= history[0].date && o.createdAt < t && o.status !== 'cancelled') {
      const h = o.createdAt.slice(11, 13)
      hours[h] = (hours[h] || 0) + 1
    }
  const ready = history.filter((x) => x.total > 0).length >= 35
  const hotelReady = history.filter((x) => x.hotel > 0).length >= 28
  const foodReady = history.filter((x) => x.food > 0).length >= 28
  const forecast = days(t, 7).map((date, i) => {
    const samples = [0, 1, 2, 3].map((k) => history.at(i - 7 * (k + 1)))
    const estimate = (fn) => Math.round(mean(samples.map(fn)))
    const booked = occupied(date)
    return {
      date,
      booked,
      expected: hotelReady
        ? Math.max(
            booked,
            estimate((x) => x.rooms),
          )
        : null,
      hotel: hotelReady ? estimate((x) => x.hotel) : null,
      food: foodReady ? estimate((x) => x.food) : null,
      dishes: foodReady
        ? menuItems
            .filter((m) => m.available)
            .map((m) => ({ name: m.name, qty: estimate((x) => x.portions[m.id] || 0) }))
            .filter((m) => m.qty)
            .sort((a, b) => b.qty - a.qty)
        : [],
    }
  })
  const anomalies = []
  for (let i = 56; i < 63; i++) {
    const base = mean([7, 14, 21, 28].map((k) => history[i - k].total))
    if (ready && base && Math.abs(history[i].total / base - 1) > 0.4)
      anomalies.push({ date: history[i].date, value: history[i].total, baseline: Math.round(base) })
  }
  const errors = recent.map((r, i) =>
    Math.abs(r.total - mean([7, 14, 21, 28].map((k) => history[56 + i - k].total))),
  )
  const baseline = recent.map((r, i) => Math.abs(r.total - history[49 + i].total))
  const error = ready ? { model: Math.round(mean(errors)), prior: Math.round(mean(baseline)) } : null
  if (error && error.model > error.prior) for (const row of forecast) row.hotel = row.food = null
  return {
    recent,
    forecast,
    anomalies,
    error,
    peak: foodReady ? rank(hours)[0]?.[0] : null,
    days: history.filter((x) => x.total).length,
    more: extras({ rooms, tables, bookings, orders, reservations }, t),
  }
}
// Only a fixed vocabulary can leave the server. No raw user text or database data.
const words = new Set(
  'show what when how many much do we need for today tomorrow week dinner table room book reserve stay available check in out arrivals sales revenue occupancy order food dish popular top peak hours demand portions prepare menu change cancel update an the a and guest booking'.split(
    ' ',
  ),
)
const intents = ['booking', 'order', 'arrivals', 'revenue', 'occupancy', 'food', 'peak', 'help']
async function classify(text) {
  const q = text.toLowerCase().match(/[a-z]+/g) || []
  const safe = q
    .filter((w) => words.has(w))
    .slice(0, 28)
    .join(' ')
  // The assistant-cloud flag switches the paid Groq call off; the built-in rules still answer.
  if (process.env.GROQ_API_KEY && safe && require('./config').flag('assistant-cloud')) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        signal: AbortSignal.timeout(6000),
        headers: { Authorization: 'Bearer ' + process.env.GROQ_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
          temperature: 0,
          max_completion_tokens: 300,
          messages: [
            {
              role: 'system',
              content: 'Classify the hotel request. Return exactly one label: ' + intents.join(', '),
            },
            { role: 'user', content: safe },
          ],
        }),
      })
      if (r.ok) {
        const intent = (await r.json()).choices[0].message.content.trim().toLowerCase()
        if (intents.includes(intent) && intent !== 'help') return { intent, engine: 'Cloud' }
      }
    } catch {}
  }
  const rules = {
    revenue: /sales|revenue|earn/,
    peak: /peak|busiest/,
    food: /dish|prepare|menu|food|popular|portion|biryani/,
    occupancy: /occup|how many rooms/,
    arrivals: /arrival|check.in|check.out|cancel|update/,
    order: /order/,
    booking: /book|reserve|stay|table|room|dinner|availability/,
  }
  return {
    intent: Object.keys(rules).find((k) => rules[k].test(text.toLowerCase())) || 'help',
    engine: 'Built-in',
  }
}
async function answer(text, state, user) {
  const { intent, engine } = await classify(text)
  const report = state.report
  const t = today(),
    q = text.toLowerCase()
  const weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].findIndex(
    (w) => q.includes(w),
  )
  const hour = q.match(/(\d{1,2})(?::00)?\s*pm/)?.[1],
    time = hour ? String((+hour % 12) + 12) + ':00' : ''
  // A table asked for at an hour that has passed today (or after the last 21:00 seating) means tomorrow.
  const late = /dinner|table|dining/.test(q) && !(t + 'T' + (time || '21:00') > now())
  const offset = weekday >= 0 ? (weekday - new Date(t).getUTCDay() + 7) % 7 : q.includes('tomorrow') || late ? 1 : 0
  const date = add(t, offset),
    row = report?.forecast[offset]
  const result = (message, action, fields) => ({ engine, message, action, fields })
  if (['desk', 'manager'].includes(user.role) && /check[ -]?(in|out)|cancel/.test(q)) {
    const number = q.match(/room\s*([0-9]+)/)?.[1]
    const kind = q.includes('cancel') ? 'cancel' : q.includes('out') ? 'check-out' : 'check-in'
    const matches = state.bookings.filter(
      (b) =>
        String(b.roomNumber) === number &&
        b.status === (kind === 'check-out' ? 'checked-in' : 'confirmed') &&
        (kind !== 'check-in' || b.checkIn === t),
    )
    if (number && matches.length === 1)
      return result('Review the ' + kind + ' for room ' + number + '.', 'review', { kind, id: matches[0].id })
    return result('Choose the exact stay before approving any change.', 'bookings')
  }
  if (intent === 'booking') {
    const dinner = /dinner|table|dining/.test(q),
      hotel = /room|stay|hotel/.test(q)
    const party = q.match(/(?:for|party of) (\d+|two|three|four)/)?.[1] || '2'
    return result('Check dates, party size and availability before reviewing.', 'book', {
      kind: dinner ? (hotel ? 'both' : 'dinner') : 'room',
      party: { two: 2, three: 3, four: 4 }[party] || Number(party),
      checkIn: date,
      checkOut: add(date, Number(q.match(/(\d+) nights?/)?.[1] || 1)),
      time,
    })
  }
  if (intent === 'order' && ['service', 'manager'].includes(user.role)) {
    const dish = state.menuItems.find((m) => q.includes(m.name.toLowerCase()))
    return result('Review your table and portions.', 'orders', {
      menuId: dish?.id,
      qty: Number(q.match(/(?:order|add)\s+(\d+)/)?.[1] || 1),
      table: q.match(/table\s+(\d+)/)?.[1],
    })
  }
  if (intent === 'arrivals' && ['desk', 'manager'].includes(user.role))
    return result(
      date +
        ' · ' +
        state.bookings.filter((b) => b.roomId && b.status === 'confirmed' && b.checkIn === date).length +
        ' expected arrivals. Select a stay to review a change.',
      'bookings',
    )
  if (report) {
    if (intent === 'revenue')
      return result(
        'Last 7 full days: ₹' +
          sum(report.recent.map((r) => r.total)).toLocaleString('en-IN') +
          ' in completed sales.',
        'reports',
      )
    if (intent === 'occupancy')
      return result(
        date +
          ' · ' +
          row.booked +
          ' rooms booked. Expected occupancy: ' +
          (row.expected ?? 'insufficient history') +
          '.',
        'reports',
      )
    if (intent === 'peak')
      return result(
        report.peak
          ? 'Busiest ordering hour starts at ' + report.peak + ':00 IST.'
          : 'More order history needed.',
        'reports',
      )
    if (intent === 'food') {
      const m = state.menuItems.find((m) => q.includes(m.name.toLowerCase()))
      const dish = m ? row.dishes.find((d) => d.name === m.name) : row.dishes[0]
      return result(
        dish
          ? date +
              ' · ' +
              dish.name +
              ': about ' +
              dish.qty +
              ' portions, based on the last four comparable weekdays.'
          : 'No supported estimate for that dish yet.',
        'reports',
      )
    }
  }
  return result('Try “Book a room for two tomorrow” or choose an available task from the menu.')
}
module.exports = { insights, answer }
