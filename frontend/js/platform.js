'use strict'
const $ = (q) => document.querySelector(q),
  app = $('#page-content'),
  modal = $('#modal')
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const money = (v) => (v == null ? 'Pending' : '₹' + v.toLocaleString('en-IN'))
const sum = (a) => a.reduce((s, n) => s + n, 0)
const add = (d, i) => new Date(Date.parse(d) + 86400000 * i).toISOString().slice(0, 10)
const fmt = (d) =>
  new Date(d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })

const btn = (title, action, cls = '', value = '') =>
  `<button type="button" class="btn ${/primary|accent/.test(cls) ? 'btn-primary' : 'btn-secondary'} ${cls.includes('mini') ? 'btn-sm' : ''}" data-act="${action}" data-value="${esc(value)}">${esc(title)}</button>`
const field = (label, key, v = '', type = 'text', extra = '') =>
  `<label>${label}<input required name="${key}" type="${type}" value="${esc(v)}" ${extra}></label>`
const select = (label, key, options, v) =>
  `<label>${label}<select required name="${key}">${options.map(([a, b]) => `<option value="${esc(a)}" ${v === a ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`
const card = (title, body, cl = '') =>
  `<section class="card ${cl}"><h2 class="card-title">${esc(title)}</h2>${body}</section>`
const empty = '<p class="muted">Nothing here yet.</p>'
const list = (a, fn) => a.map(fn).join('') || empty
const tag = (v) => `<span class="badge badge-blue">${esc(v)}</span>`
const line = (a, b) => `<div class="line"><div>${a}</div><div class="flex">${b}</div></div>`
const metric = (label, n, sub, dark = false) =>
  `<article class="card ${dark ? 'dark' : ''}"><small>${label}</small><span class="big">${esc(n)}</span><small>${sub}</small></article>`
let mode = 'live',
  state,
  page = 'home',
  register = false,
  timer,
  review,
  back,
  choices = {},
  cart = [],
  draftInput,
  filters = {}
const badge = () =>
  mode === 'demo' ? '<span class="badge badge-yellow">Demo · simulated</span>' : tag('Live')
const role = () => state.user.role
const manager = () => role() === 'manager'
const guest = () => role() === 'guest'
const pages = {
  home: 'Home',
  dashboard: 'Dashboard',
  book: 'New reservation',
  bookings: 'Bookings',
  rooms: 'Rooms',
  tables: 'Tables',
  orders: 'Orders',
  menuItems: 'Menu',
  guests: 'Guests',
  staff: 'Staff',
  reports: 'Reports',
}
function allowed() {
  if (manager()) return Object.keys(pages)
  if (guest()) return ['home', 'book', 'bookings', 'menuItems']
  return role() === 'desk'
    ? ['home', 'book', 'bookings', 'rooms', 'guests']
    : ['home', 'book', 'tables', 'orders', 'menuItems']
}
let browserDemo = false
async function api(path, body) {
  if (browserDemo && mode === 'demo') return window.practiceRequest(path, body)
  const r = await fetch('/api/' + mode + '/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-BNF-Mode': mode },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await r.json()
  if (r.status === 401 && state) {
    sessionStorage.removeItem('bnf-mode')
    login()
  }
  if (!r.ok) throw Object.assign(Error(data.error), { status: r.status })
  return data
}
function notice(msg) {
  clearTimeout(timer)
  $('#notice').textContent = msg
  timer = setTimeout(() => ($('#notice').textContent = ''), 4800)
}
function error(e) {
  let el = modal.open ? modal.querySelector('.error') : app.querySelector('.error')
  if (el) el.textContent = e.message
  else notice(e.message)
}
function dialog(title, body) {
  modal.innerHTML = `<div class="modal-header"><h2 id="modal-title" class="modal-title">${esc(title)}</h2><div class="flex">${badge()}<button aria-label="Close" class="modal-close" data-act="close">✕</button></div></div><div class="modal-body stack"><div class="error" role="alert"></div>${body}</div>`
  if (!modal.open) modal.showModal()
}
function login() {
  modal.close()
  state = null
  page = 'home'
  review = back = draftInput = null
  cart = []
  filters = {}
  choices = {}
  app.innerHTML = ''
  shell(register ? 'Guest Sign Up' : 'Admin Sign In')
  modal.innerHTML = `<div class="modal-header"><h2 class="modal-title" id="modal-title">${register ? 'Guest Sign Up' : 'Admin Sign In'}</h2><button aria-label="Close" class="modal-close" data-act="close">✕</button></div>
  <div class="modal-body"><div class="error" role="alert"></div>
  <form id="auth">
    <div class="form-group"><label for="admin-user">Username</label><input id="admin-user" name="username" required autocomplete="username" placeholder="${register ? 'Choose a username' : 'admin'}"></div>
    <div class="form-group"><label for="admin-pass">Password</label><input id="admin-pass" type="password" name="password" required autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="${register ? 'At least 10 characters' : '••••••••'}"></div>
  </form>
  <small>${register ? 'Already registered?' : 'Guests can also sign in here.'} <button class="text-link" data-act="register">${register ? 'Sign In' : 'Create guest account'}</button></small>
  <details class="demo-options"><summary>Explore demo · simulated data</summary><div class="flex">${[
    ['manager', 'Manager'],
    ['desk', 'Front desk'],
    ['service', 'Service'],
    ['guest', 'Guest'],
  ]
    .map(([v, l]) => btn(l, 'demo', 'mini', v))
    .join('')}</div></details></div>
  <div class="modal-footer"><button class="btn btn-secondary" type="reset" form="auth">Clear</button><button class="btn btn-primary" type="submit" form="auth">${register ? 'Sign Up' : 'Sign In'}</button></div>`
  if (browserDemo) {
    shell('Explore BookNFeast')
    $('#topbar-action').textContent = 'Explore demo'
    $('#modal-title').textContent = 'Explore BookNFeast'
    $('#auth + small').remove()
    $('#auth').outerHTML = '<p>Live bookings are unavailable. Use fictional data. Demo changes stay in this tab until midnight in India or until you close it.</p>'
    $('.demo-options').open = true
    $('.modal-footer').innerHTML = btn('Reset demo', 'reset-demo')
  }
  modal.showModal()
}
function shell(title) {
  $('#page-title').textContent = title
  $('#data-mode').innerHTML = state ? badge() : ''
  $('#topbar-action').textContent = state ? 'Sign Out' : 'Admin Sign In'
  $('#topbar-action').className = 'btn btn-sm ' + (state ? 'btn-secondary' : 'btn-primary')
  $('#topbar-action').dataset.act = state ? 'logout' : 'signin'
  $('#command-btn').disabled = $('#global-search').disabled = !state
  $('.user-avatar').textContent = state ? state.user.username[0].toUpperCase() : '?'
  $('.user-name').textContent = state ? state.user.username : 'Guest'
  $('.user-role').textContent = state ? role() : 'Please sign in'
  document.querySelectorAll('.nav-link').forEach((a) => {
    a.hidden = !!state && !allowed().includes(a.dataset.page)
    a.classList.toggle('active', !!state && a.dataset.page === page)
  })
  document
    .querySelectorAll('.nav-group')
    .forEach((g) => (g.hidden = !g.querySelector('.nav-link:not([hidden])')))
  $('#sidebar').classList.remove('mobile-open')
}
function records(key) {
  if (key !== 'rooms') return state[key] || []
  const occupied = new Set(state.bookings.filter((b) => b.status === 'checked-in').map((b) => b.roomId))
  return state.rooms.map((r) => (occupied.has(r.id) ? { ...r, status: 'occupied' } : r))
}
function getOperationalSnapshot() {
  const rooms = records('rooms')
  return {
    mode: mode === 'demo' ? 'Demo · simulated' : 'Live',
    confirmedBookings: state.bookings.filter(
      (b) => b.roomId && b.status === 'confirmed' && b.checkIn === state.today,
    ).length,
    maintenanceRooms: rooms.filter((r) => r.status === 'maintenance').length,
    reservedTables: new Set(
      state.reservations
        .filter((r) => r.date === state.today && r.status === 'confirmed')
        .map((r) => r.tableId),
    ).size,
    occupancy: Math.round((rooms.filter((r) => r.status === 'occupied').length * 100) / (rooms.length || 1)),
  }
}
function emptyState(icon, title, sub) {
  return `<div class="empty-state"><div class="empty-state-icon">${icon}</div><h3>${title}</h3><p>${sub}</p></div>`
}
function navigate(k) {
  filters = {}
  render(k)
}
function openCommandCenter(query = '') {
  dialog(
    'Command Center',
    `<input type="search" aria-label="Search records" id="command-query" placeholder="Search rooms, guests, orders..." value="${esc(query)}">
  <div class="flex">${btn('Ask Feast', 'chat', 'primary')}${btn('Create Booking', 'nav', '', 'book')}${manager() ? btn('View Reports', 'nav', '', 'reports') : ''}</div><div id="matches"></div>`,
  )
  const input = $('#command-query')
  input.oninput = () => {
    const term = input.value.trim().toLowerCase()
    const items = []
    for (const k of allowed()) {
      if (!Array.isArray(state[k])) continue
      for (const x of state[k]) {
        const title = [
          pages[k],
          x.name,
          x.number,
          x.type,
          x.guestName,
          x.roomNumber,
          x.tableNumber,
          x.status,
          x.id.slice(0, 8),
        ]
          .filter(Boolean)
          .join(' · ')
        if (title.toLowerCase().includes(term)) items.push([k, title])
      }
    }
    $('#matches').innerHTML = term
      ? list(items.slice(0, 10), ([k, title]) => btn(title, 'nav', 'mini', k))
      : allowed()
          .map((k) => btn(pages[k], 'nav', 'mini', k))
          .join(' ')
  }
  input.oninput()
  input.focus()
}
async function signin(data) {
  mode = data.as ? 'demo' : 'live'
  await api('login', data)
  await refresh('dashboard')
  sessionStorage.setItem('bnf-mode', mode)
}
async function refresh(next = page) {
  state = await api('state')
  render(next)
}
function render(next) {
  modal.close()
  page = allowed().includes(next) ? next : 'home'
  shell(pages[page])
  if (page === 'dashboard' && manager()) renderDashboard(app)
  else if (page === 'home' && manager()) renderHome(app)
  else {
    app.innerHTML = `<div class="stack"><div class="error" role="alert"></div><div class="page-header"><div><h2>${pages[page]}</h2><div class="page-header-sub">${Array.isArray(state[page]) ? state[page].length + ' records' : fmt(state.today)}</div></div><div class="flex">${btn('Refresh', 'refresh', 'mini')}${!['bookings', 'home', 'reports'].includes(page) ? '' : btn('+ New Booking', 'nav', 'primary mini', 'book')}</div></div>
      ${({ home, book, bookings, orders, reports }[page] || catalog)()}</div>`
  }
  window.scrollTo(0, 0)
}

function stay(b, asRow = false) {
  const active = ['confirmed', 'checked-in'].includes(b.status)
  const actions =
    guest() || !active
      ? ''
      : b.status === 'confirmed'
        ? (b.roomId && b.checkIn <= state.today && b.checkOut > state.today
            ? btn('Check in', 'check-in', 'mini primary', b.id)
            : '') + btn('Cancel', 'cancel', 'mini', b.id)
        : btn('Check out', 'check-out', 'mini primary', b.id)
  if (asRow === true)
    return [
      '<strong>' + esc(b.guestName) + '</strong>',
      esc(b.roomNumber || '—'),
      fmt(b.checkIn),
      b.checkOut ? fmt(b.checkOut) : '—',
      b.tableNumber ? 'T' + esc(b.tableNumber) + ' · ' + esc(b.time) : '—',
      money(b.amount),
      tag(b.status),
      actions,
    ]
  return line(
    `<b>${esc(b.guestName)}</b> · ${esc(b.roomNumber ? 'Room ' + b.roomNumber : 'Dining')} ${b.tableNumber ? ' · Table ' + esc(b.tableNumber) + ' at ' + esc(b.time) : ''}<small>${fmt(b.checkIn)} ${b.checkOut ? ' – ' + fmt(b.checkOut) : ''} · ${money(b.amount)} · ${esc(b.id.slice(0, 8))}</small>`,
    tag(b.status) + actions,
  )
}
const lookup =
  '<input type="search" aria-label="Filter results" placeholder="Search these records…" id="lookup">'
function bookings() {
  const rows = state.bookings.slice().sort((a, b) => b.checkIn.localeCompare(a.checkIn))
  if (!guest())
    return (
      '<div class="filter-bar">' +
      lookup +
      select('Status', 'status', [
        ['', 'All'],
        ...['confirmed', 'checked-in', 'checked-out', 'cancelled', 'seated'].map((k) => [k, k]),
      ]) +
      '</div>' +
      recordTable(
        ['Guest', 'Room', 'Check-in', 'Check-out', 'Dining', 'Amount', 'Status', 'Actions'],
        rows.map((b) => stay(b, true)),
      )
    )
  return (
    lookup +
    card(
      'Upcoming and current',
      list(rows.filter((b) => b.checkIn >= state.today || b.status === 'checked-in').reverse(), stay),
    ) +
    card(
      'Earlier dates',
      list(
        rows.filter((b) => b.checkIn < state.today && b.status !== 'checked-in'),
        stay,
      ),
    )
  )
}
function chart(report) {
  const max = Math.max(1, ...report.recent.map((x) => x.total))
  return card(
    'Completed sales',
    `<small>Last seven full days · INR</small><div class="chart">${report.recent.map((x) => `<button type="button" class="bar" data-act="sales" data-value="${x.date}" aria-label="Sales for ${fmt(x.date)}" title="${money(x.total)}"><small>${x.total >= 1000 ? (x.total / 1000).toFixed(1) + 'k' : x.total}</small><i style="height:${Math.round((137 * x.total) / max)}px"></i><small>${fmt(x.date).slice(0, 3)}</small></button>`).join('')}</div>`,
  )
}
function home() {
  if (guest())
    return (
      `<div class="page-hero guest-banner"><div class="hero-content"><div class="hero-title">Plan your visit</div><div class="hero-text">Choose a stay, a dinner table or both.</div>${btn('Find availability', 'nav', 'accent', 'book')}</div></div>` +
      card('Your reservations', list(state.bookings, stay))
    )
  if (role() === 'service') return orders() + tableView()
  const { today: t, bookings: b, rooms, report: r } = state
  const arriving = b.filter((x) => x.roomId && x.status === 'confirmed' && x.checkIn === t)
  const inHouse = b.filter((x) => x.status === 'checked-in')
  const out = inHouse.filter((x) => x.checkOut <= t)
  return `<div class="stats">${metric('In house', inHouse.length, 'of ' + rooms.length + ' rooms', true)}${metric('Arrivals', arriving.length, 'Due today')}${metric('Departures', out.length, 'Due by today')}${r ? metric('Weekly sales', money(sum(r.recent.map((x) => x.total))), 'Last 7 full days') : metric('Guests', state.guests.length, 'In directory')}</div>
  <div class="split">${r ? chart(r) : card('Departures', list(out, stay))}${card('Shift notes', `<div class="stack"><p>${arriving.length} arrivals to check in and ${out.length} departures due.</p>${r ? `<p>${state.orders.filter((o) => o.status === 'active').length} active orders · ${r.anomalies.length} unusual sales days</p>` : ''}${btn('Ask about today →', 'chat', 'accent')}</div>`, 'dark')}</div>${card('Today’s arrivals', list(arriving, stay))}${card('Currently staying', list(inHouse, stay))}`
}
function tableView() {
  return card(
    'Dining schedule',
    list(
      state.reservations.filter((r) => r.status === 'confirmed' && r.date >= state.today),
      (r) =>
        line(
          'Table ' + esc(state.tables.find((t) => t.id === r.tableId)?.number) + ' · ' + r.party + ' guests',
          tag(r.date + ' ' + r.time),
        ),
    ),
  )
}
function calendar() {
  const days = Array.from({ length: 7 }, (_, i) => add(state.today, i))
  return card(
    'Room calendar',
    `<div class="scroll"><table><tr><th>Room</th>${days.map((d) => '<th>' + fmt(d) + '</th>').join('')}</tr>${state.rooms.map((r) => '<tr><td>' + esc(r.number) + '</td>' + days.map((d) => (state.bookings.some((b) => b.roomId === r.id && ['confirmed', 'checked-in'].includes(b.status) && b.checkIn <= d && b.checkOut > d) ? '<td class="busy">Booked</td>' : '<td>' + esc(r.status) + '</td>')).join('') + '</tr>').join('')}</table></div>`,
  )
}
function catalog() {
  const names = { rooms: 'Room', tables: 'Table', menuItems: 'Item', guests: 'Guest', staff: 'Staff' }
  const addButton = manager() || page === 'guests' ? btn('+ Add ' + names[page], 'add', 'primary') : ''
  const filter = `<div class="filter-bar">${lookup}${addButton}</div>`
  const groups = {
    rooms: ['room-grid', roomCard],
    menuItems: ['menu-grid', menuCard],
    tables: ['table-grid', tableCard],
  }
  if (groups[page]) {
    const [group, draw] = groups[page]
    const rows = records(page)
    return (
      filter +
      `<div class="${group}">${list(rows, draw)}</div>` +
      (page === 'rooms' ? calendar() : page === 'tables' ? tableView() : '')
    )
  }
  const people = state[page],
    team = page === 'staff'
  const columns = team
    ? ['name', 'role', 'department', 'shift', 'phone', 'salary', 'joinDate']
    : ['name', 'email', 'phone', 'idType']
  const counts = team
    ? `<div class="stats-grid">${[
        ['Total Staff', '👥', 'blue', people.length],
        ['Hotel Dept', '🏨', 'gold', people.filter((x) => x.department === 'Hotel').length],
        ['Restaurant Dept', '🍽️', 'green', people.filter((x) => x.department === 'Restaurant').length],
      ]
        .map(
          ([name, icon, clr, n]) =>
            `<div class="stat-card ${clr}"><div class="stat-icon">${icon}</div><div class="stat-value">${n}</div><div class="stat-label">${name}</div></div>`,
        )
        .join('')}</div>`
    : ''
  return (
    counts +
    filter +
    recordTable(
      columns,
      people.map((x) => columns.map((c) => esc(c === 'salary' && x[c] ? money(x[c]) : x[c] || '—'))),
    )
  )
}
function recordTable(headers, rows) {
  return `<div class="card records"><div class="table-wrapper"><table><thead><tr>${headers.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>${rows.map((cells) => '<tr>' + cells.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('')}</tbody></table>${rows.length ? '' : empty}</div></div>`
}
function catalogForm() {
  const fields = {
    rooms: ['number', 'type', 'capacity', 'pricePerNight'],
    tables: ['number', 'section', 'capacity'],
    menuItems: ['name', 'category', 'price'],
    guests: ['name', 'phone'],
    staff: browserDemo ? ['username'] : ['username', 'password'],
  }
  dialog(
    'Add to ' + pages[page],
    `<form id="catalog" class="stack">${fields[page].map((k) => field(k === 'pricePerNight' ? 'Nightly price' : k[0].toUpperCase() + k.slice(1), k, '', k === 'password' ? 'password' : /price|capacity/.test(k) ? 'number' : 'text')).join('')}${
      page === 'staff'
        ? select('Role', 'role', [
            ['desk', 'Front desk'],
            ['service', 'Restaurant'],
            ['manager', 'Manager'],
          ])
        : ''
    }<button class="btn btn-primary">Save record</button></form>`,
  )
}
function book() {
  const f = filters,
    t = state.today
  const kinds =
    role() === 'service'
      ? [['dinner', 'Dinner']]
      : [
          ['both', 'Room + dinner'],
          ['room', 'Room only'],
          ['dinner', 'Dinner only'],
        ]
  const kind = f.kind || kinds[0][0]
  return (
    card(
      'Find availability',
      `<form id="search" class="stack"><div class="grid">
  ${select('Reservation', 'kind', kinds, kind)}
  ${field('Guests', 'party', f.party || 2, 'number', 'min="1" max="100"')}
  ${field('Arrival / dining date', 'checkIn', f.checkIn || t, 'date', 'min="' + t + '"')}
  <div id="departure" ${kind === 'dinner' ? 'hidden' : ''}>${field('Departure', 'checkOut', f.checkOut || add(t, 1), 'date')}</div></div>
  <small>Dinner on arrival day · one-hour seatings · IST</small><button class="btn btn-primary">Check availability</button></form>`,
    ) + '<div id="results"></div>'
  )
}
async function search(f) {
  filters = { ...filters, ...f }
  const result = $('#results')
  result.innerHTML = ''
  const response = await api('options', f)
  if (
    !result.isConnected ||
    JSON.stringify(Object.fromEntries(new FormData($('#search')))) !==
      JSON.stringify(
        Object.fromEntries(['kind', 'party', 'checkIn', 'checkOut'].map((k) => [k, String(f[k])])),
      )
  )
    return
  choices = response
  const room = f.kind !== 'dinner',
    dining = f.kind !== 'room'
  const missing = (room && !choices.rooms.length) || (dining && !choices.dining.length)
  if (missing) {
    result.innerHTML = card(
      'Try another option',
      `<p>${room && !choices.rooms.length ? 'No matching rooms.' : 'No matching tables.'} Change the date or party size.</p>${f.kind === 'both' ? btn(choices.rooms.length ? 'Try room only' : 'Try dinner only', 'alternative', 'accent', choices.rooms.length ? 'room' : 'dinner') : ''}`,
    )
    return
  }
  result.innerHTML = card(
    'Choose your options',
    `<form id="reservation" class="stack">
  ${guest() ? '' : field('Guest name', 'guestName', filters.guestName || '', 'text', 'list="people"') + '<datalist id="people">' + (state.guests || []).map((g) => '<option value="' + esc(g.name) + '"></option>').join('') + '</datalist>'}
  ${
    room
      ? select(
          'Room · total stay',
          'roomId',
          choices.rooms.map((r) => [
            r.id,
            r.number + ' · ' + r.type + ' · ' + money(r.pricePerNight * choices.nights.length),
          ]),
          filters.roomId,
        )
      : ''
  }
  ${
    dining
      ? select(
          'Seating',
          'seating',
          choices.dining.map((v, i) => [String(i), v.time + ' · Table ' + v.number + ' · ' + v.section]),
          String(
            choices.dining.findIndex(
              (v) => v.time === filters.time && (!filters.tableId || filters.tableId === v.id),
            ),
          ),
        )
      : ''
  }
  <button class="btn btn-primary">Review reservation</button></form>`,
  )
}
function orders() {
  const opt = state.tables
    .filter((t) => t.status === 'available')
    .map((t) => [t.id, 'Table ' + t.number + ' · ' + t.capacity + ' seats'])
  const dishes = state.menuItems
    .filter((m) => m.available)
    .map((m) => [m.id, m.name + ' · ' + money(m.price)])
  const order = (o) =>
    line(
      `<b>Table ${esc(o.tableNumber)} · ${money(o.total)}</b><small>${o.items.map((i) => esc(i.name) + ' × ' + i.qty).join(', ')}</small>`,
      o.status === 'active' ? btn('Settle bill', 'complete', 'primary mini', o.id) : tag(o.status),
    )
  return (
    card(
      'New order',
      opt.length && dishes.length
        ? `<form id="cart" class="stack"><div class="grid">${select('Table', 'tableId', opt, cart[0]?.tableId || state.tables.find((t) => String(t.number) === String(filters.table))?.id)}${select('Dish', 'menuId', dishes, filters.menuId)}${field('Quantity', 'qty', filters.qty || 1, 'number', 'min="1" max="100"')}</div><button class="btn btn-secondary">Add dish</button></form>${cart.map((i, n) => line(esc(i.name) + ' × ' + i.qty, btn('Remove', 'remove', 'mini', n))).join('')}${cart.length ? select('Seating', 'reservationId', [['', 'Walk-in'], ...state.reservations.filter((r) => r.status === 'confirmed' && r.tableId === cart[0].tableId && r.date === state.today).map((r) => [r.id, r.time + ' · ' + r.party + ' guests'])]) + btn('Review order', 'order', 'accent') : ''}`
        : 'Add available tables and dishes first.',
    ) +
    card(
      'Active orders',
      list(
        state.orders.filter((o) => o.status === 'active'),
        order,
      ),
    ) +
    card('Recent bills', list(state.orders.filter((o) => o.status === 'completed').slice(0, 10), order))
  )
}
function reports() {
  const r = state.report
  return (
    `<div class="stats">${metric('Hotel', money(sum(r.recent.map((x) => x.hotel))), '7 full days', true)}${metric('Restaurant', money(sum(r.recent.map((x) => x.food))), '7 full days')}${metric('Peak hour', r.peak ? r.peak + ':00' : 'Pending', 'Orders · IST')}${metric('Sales history', r.days, 'Active days in last 63')}</div>` +
    chart(r) +
    card(
      'Seven-day outlook',
      `<p class="muted">Four comparable weekdays · Estimates need sufficient history. Sales forecasts pause if last week was more accurate.</p>
    <div class="scroll"><table><tr><th>Date</th><th>Booked</th><th>Expected rooms</th><th>Hotel</th><th>Dining</th><th>Total</th><th>Suggested special</th></tr>
    ${r.forecast.map((f) => `<tr><td>${fmt(f.date)}</td><td>${f.booked}</td><td>${f.expected ?? 'Pending'}</td><td>${money(f.hotel)}</td><td>${money(f.food)}</td><td>${money(f.food == null || f.hotel == null ? null : f.hotel + f.food)}</td><td>${esc(f.dishes[0]?.name || 'Pending')}</td></tr>`).join('')}</table></div>
    <small>${r.error ? 'Average daily error: ' + money(r.error.model) + ' · Prior weekday baseline: ' + money(r.error.prior) : 'Collect more completed sales to measure forecast accuracy.'}</small>`,
    ) +
    '<div class="split">' +
    card(
      'Kitchen demand',
      r.forecast
        .map(
          (f) =>
            `<details><summary>${fmt(f.date)} · estimated portions</summary>${list(f.dishes, (m) => line(esc(m.name), tag(m.qty)))}</details>`,
        )
        .join(''),
    ) +
    card(
      'Unusual sales',
      list(r.anomalies, (a) => line(fmt(a.date), money(a.value) + ' vs ' + money(a.baseline))) +
        '<small>Over 40% from the last four matching weekdays.</small>',
    ) +
    '</div>'
  )
}
async function draft(input) {
  draftInput = input
  try {
    review = await api('preview', input)
  } catch (e) {
    if (e.status === 409 && page === 'book') await search(input)
    throw e
  }
  const { data: d, kind: k } = review
  const summary = Object.entries(d)
    .filter(([key, v]) => !['id', 'tableId', 'roomId', 'kind', 'items'].includes(key) && v != null)
    .map(([key, v]) =>
      line(
        esc(key.replace(/([A-Z])/g, ' $1')),
        esc(['amount', 'total', 'subtotal', 'tax'].includes(key) ? money(v) : v),
      ),
    )
    .join('')
  dialog(
    'Review · ' + k,
    `<div>${summary}${(d.items || []).map((i) => line(esc(i.name) + ' × ' + i.qty, money(i.price * i.qty))).join('')}</div>
  <small>No changes until approval. Dinner reservations exclude food charges.</small><div class="flex">${btn('Approve & confirm', 'confirm', 'primary')}${btn('Back to edit', 'close')}</div>`,
  )
}
function chat() {
  dialog(
    guest() ? 'Your concierge' : 'Ask Feast',
    `<p>${guest() ? 'Plan a stay or reserve a table.' : 'Ask about your shift or prepare a change.'} Keep personal details in the booking form.</p><div class="flex">${[role() === 'service' ? 'New order' : 'Book a room for two tomorrow', 'Reserve a table for 4 at 8 pm', ...(manager() ? ['Weekly revenue', 'Friday food demand', 'Peak hours'] : [])].map((v) => btn(v, 'prompt', 'mini', v)).join('')}</div>
  <form id="ask" class="stack">${field('Your question', 'message', '', 'text', 'maxlength="100" autocomplete="off"')}<button class="btn btn-primary">Ask</button></form><div id="answer"></div>`,
  )
  $('#ask input').focus()
}
async function ask(message) {
  const answer = $('#answer')
  answer.textContent = 'Checking…'
  const a = await api('assistant', { message })
  back = a
  answer.innerHTML = `<small>${esc(a.engine)} · ${mode}</small><p>${esc(a.message)}</p>${a.action ? btn(a.action === 'review' ? 'Review change' : 'Open ' + pages[a.action], 'follow', 'accent') : ''}`
}
async function action(k, v) {
  switch (k) {
    case 'table-order':
      filters = { table: v }
      return render('orders')
    case 'signin':
      return login()
    case 'register':
      register = !register
      return login()
    case 'reset-demo':
      sessionStorage.removeItem('bnf-practice-v1')
      return notice('Demo reset')
    case 'demo':
      return signin({ as: v })
    case 'logout':
      try {
        await api('logout', {})
      } finally {
        sessionStorage.removeItem('bnf-mode')
        register = false
        login()
      }
      return
    case 'nav':
      filters = {}
      return render(v)
    case 'refresh':
      return refresh()
    case 'sales': {
      const day = state.report.recent.find((r) => r.date === v)
      return dialog(
        'Sales · ' + fmt(v),
        line('Hotel checkouts', money(day.hotel)) +
          line('Completed orders', money(day.food)) +
          line('Total', money(day.total)),
      )
    }
    case 'chat':
      return chat()
    case 'prompt':
      $('#ask input').value = v
      return ask(v)
    case 'follow':
      modal.close()
      filters = back.fields || {}
      if (back.action === 'review') return draft(filters)
      render(back.action)
      if (page === 'book') $('#search').requestSubmit()
      return
    case 'add':
      return catalogForm()
    case 'toggle': {
      const x = state[page].find((y) => y.id === v)
      await api('availability', {
        id: v,
        collection: page,
        available: page === 'rooms' ? x.status !== 'available' : !x.available,
      })
      return refresh()
    }
    case 'alternative':
      filters.kind = v
      render('book')
      $('#search').requestSubmit()
      return
    case 'close':
      return modal.close()
    case 'remove':
      cart.splice(Number(v), 1)
      return render(page)
    case 'order':
      return draft({
        kind: 'order',
        items: cart,
        tableId: cart[0].tableId,
        reservationId: $('[name=reservationId]').value,
      })
    case 'complete':
    case 'check-in':
    case 'check-out':
    case 'cancel':
      return draft({ kind: k, id: v })
    case 'confirm': {
      try {
        await api('confirm', { id: review.id })
      } catch (e) {
        if (e.status === 409 && ['both', 'room', 'dinner'].includes(review.kind)) {
          modal.close()
          filters = { ...draftInput }
          render('book')
          await search(filters)
          throw Error('Reservation changed or expired. Review the available choices again.')
        }
        if (!e.status || e.status >= 500)
          throw Error('Unverified. Retry this confirmation to check the same request.')
        throw e
      }
      modal.close()
      filters = {}
      cart = []
      notice('Confirmed · ' + review.id.slice(0, 8))
      return refresh(
        ['room', 'dinner', 'both'].includes(review.kind) && role() !== 'service' ? 'bookings' : page,
      )
    }
  }
}
async function submit(form) {
  const f = Object.fromEntries(new FormData(form))
  switch (form.id) {
    case 'auth':
      return signin({ ...f, register })
    case 'catalog':
      await api('catalog', { collection: page, ...f })
      modal.close()
      return refresh()
    case 'search':
      return search(f)
    case 'reservation': {
      const t = choices.dining?.[f.seating]
      Object.assign(filters, { guestName: f.guestName, roomId: f.roomId, tableId: t?.id, time: t?.time })
      return draft(filters)
    }
    case 'cart': {
      const m = state.menuItems.find((x) => x.id === f.menuId)
      if (cart.length && cart[0].tableId !== f.tableId) throw Error('Finish the current table first')
      cart.push({ ...f, name: m.name })
      return render(page)
    }
    case 'ask':
      return ask(f.message)
  }
}
async function run(button, fn) {
  if (button?.disabled) return
  if (button) button.disabled = true
  const box = (modal.open ? modal : app).querySelector('.error')
  if (box) box.textContent = ''
  try {
    await fn()
  } catch (e) {
    error(e)
  } finally {
    if (button) button.disabled = false
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]')
  if (b) run(b, () => action(b.dataset.act, b.dataset.value))
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  run(e.submitter, () => submit(e.target))
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'lookup' || e.target.name === 'status') {
    if (page === 'bookings' && !guest()) {
      const status = $('[name=status]').value
      for (const tr of document.querySelectorAll('.records tbody tr'))
        tr.hidden =
          (status && tr.cells[6].textContent !== status) ||
          !tr.textContent.toLowerCase().includes($('#lookup').value.trim().toLowerCase())
      return
    }
    const selector =
      page === 'bookings' ? '.card .line' : '.menu-card,.table-card,.room-card,.records tbody tr'
    for (const el of app.querySelectorAll(selector))
      el.hidden = !el.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase())
  }
  if (e.target.form?.id === 'search') {
    $('#results').innerHTML = ''
    $('#departure').hidden = $('#search').elements.kind.value === 'dinner'
    if (e.target.name === 'checkIn' && e.target.value)
      $('#search').elements.checkOut.value = add(e.target.value, 1)
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && state) {
    e.preventDefault()
    openCommandCenter()
    return
  }
  if (e.key === '/' && state && !modal.open && !e.target.closest('input,select')) {
    e.preventDefault()
    chat()
  }
})
$('#menu-toggle').onclick = () => {
  if (innerWidth <= 900) $('#sidebar').classList.toggle('mobile-open')
  else {
    $('#sidebar').classList.toggle('collapsed')
    $('#main-content').classList.toggle('expanded')
  }
}
$('#main-content').addEventListener('click', (e) => {
  if (!e.target.closest('#menu-toggle')) $('#sidebar').classList.remove('mobile-open')
})
document.querySelectorAll('.nav-link').forEach(
  (a) =>
    (a.onclick = (e) => {
      e.preventDefault()
      if (!state) return login()
      navigate(a.dataset.page)
    }),
)
$('#command-btn').onclick = () => openCommandCenter()
$('#global-search').oninput = (e) => {
  if (e.target.value) {
    openCommandCenter(e.target.value)
    e.target.value = ''
  }
}
function clock() {
  $('#topbar-time').textContent = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}
clock()
setInterval(clock, 30000)
async function start() {
  try {
    const response = await fetch('/api/capabilities', {cache:'no-store'})
    browserDemo = response.ok && (await response.json()).database === false
  } catch {
    notice('Could not check service status. Try reloading.')
  }
  login()
const lastMode = sessionStorage.getItem('bnf-mode')
if (lastMode === 'demo' || (!browserDemo && lastMode === 'live')) {
  mode = lastMode
  refresh('dashboard').catch(() => {
    sessionStorage.removeItem('bnf-mode')
    login()
  })
}
}
start()
