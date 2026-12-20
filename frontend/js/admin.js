'use strict'
// Staff app at /admin: manager, front desk and restaurant each get their own dashboard.
function allowed() {
  if (manager()) return Object.keys(pages).filter((k) => k !== 'home')
  return role() === 'desk'
    ? ['dashboard', 'book', 'bookings', 'rooms', 'guests']
    : ['dashboard', 'book', 'tables', 'orders', 'menuItems']
}
function shell(title) {
  $('#page-title').textContent = title
  $('#topbar-action').textContent = state ? 'Sign Out' : 'Staff Sign In'
  $('#topbar-action').className = 'btn btn-sm ' + (state ? 'btn-secondary' : 'btn-primary')
  $('#topbar-action').dataset.act = state ? 'logout' : 'signin'
  $('#command-btn').disabled = $('#global-search').disabled = !state
  $('#password-btn').hidden = !state
  $('.user-avatar').textContent = state ? state.user.username[0].toUpperCase() : '?'
  $('.user-name').textContent = state ? state.user.username : 'Staff'
  $('.user-role').textContent = state ? { manager: 'Manager', desk: 'Front desk', service: 'Restaurant' }[role()] : 'Please sign in'
  document.querySelectorAll('.nav-link').forEach((a) => {
    a.hidden = !state || !allowed().includes(a.dataset.page)
    a.classList.toggle('active', !!state && a.dataset.page === page)
  })
  document
    .querySelectorAll('.nav-group')
    .forEach((g) => (g.hidden = !g.querySelector('.nav-link:not([hidden])')))
  $('#sidebar').classList.remove('mobile-open')
}
function login(message = '') {
  modal.close()
  state = null
  page = 'dashboard'
  review = back = draftInput = null
  cart = []
  filters = {}
  choices = {}
  app.innerHTML = ''
  shell('Staff Sign In')
  modal.innerHTML = `<div class="modal-header"><h2 class="modal-title" id="modal-title">Staff Sign In</h2><button aria-label="Close" class="modal-close" data-act="close">✕</button></div>
  <div class="modal-body"><div class="error" role="alert">${esc(message)}</div>
  <form id="auth">
    <div class="form-group"><label for="admin-user">Username</label><input id="admin-user" name="username" required autocomplete="username" placeholder="admin"></div>
    <div class="form-group"><label for="admin-pass">Password</label><input id="admin-pass" type="password" name="password" required autocomplete="current-password" placeholder="••••••••"></div>
  </form>
  <small>Guests book on the <a class="text-link" href="/">guest site</a>.</small></div>
  <div class="modal-footer"><button class="btn btn-secondary" type="reset" form="auth">Clear</button><button class="btn btn-primary" type="submit" form="auth">Sign In</button></div>`
  modal.showModal()
}
const fromHash = () => location.hash.replace(/^#\/?/, '') || 'dashboard'
async function staffOnly() {
  if (!guest()) return true
  await api('logout', {}).catch(() => {})
  login('Guest accounts sign in on the guest site.')
  return false
}
async function signin(data) {
  await api('login', data)
  state = await api('state')
  if (await staffOnly()) render(fromHash())
}
function render(next) {
  modal.close()
  page = allowed().includes(next) ? next : 'dashboard'
  if (fromHash() !== page) location.hash = '/' + page
  shell(pages[page])
  if (page === 'dashboard' && manager()) {
    renderDashboard(app)
    app.insertAdjacentHTML('afterbegin', setupChecklist())
  } else
    app.innerHTML = `<div class="stack"><div class="error" role="alert"></div><div class="page-header"><div><h2>${pages[page]}</h2><div class="page-header-sub">${Array.isArray(state[page]) ? state[page].length + ' records' : fmt(state.today)}</div></div><div class="flex">${btn('Refresh', 'refresh', 'mini')}${['bookings', 'dashboard', 'reports'].includes(page) && role() !== 'service' ? btn('+ New Booking', 'nav', 'primary mini', 'book') : ''}</div></div>
      ${({ dashboard: role() === 'desk' ? deskDashboard : serviceDashboard, book, bookings, orders, reports, activity }[page] || catalog)()}</div>`
  window.scrollTo(0, 0)
}
function activity() {
  const rows = state.activity.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    recordTable(
      ['Time', 'Action', 'By', 'Details'],
      rows.map((a) => [esc(a.createdAt.slice(0, 16).replace('T', ' ')), tag(a.kind), esc(a.actorName || '—'), esc(a.summary || a.id.slice(0, 8))]),
    ) + older('activity')
  )
}
// Shown to managers until the property has rooms, tables and a menu.
function setupChecklist() {
  const steps = [
    ['rooms', 'Add your rooms'],
    ['tables', 'Add dining tables'],
    ['menuItems', 'Add menu items'],
    ['staff', 'Create front desk and restaurant accounts'],
  ]
  if (steps.slice(0, 3).every(([k]) => state[k].length)) return ''
  return card(
    'Set up your property',
    '<p class="muted">Finish the first three steps before taking bookings. Guests see rooms and the menu on the guest site as soon as you add them.</p>' +
      steps
        .map(([k, label]) =>
          line(
            (state[k].length ? '✅ ' : '⬜ ') + label + ` <small>${state[k].length} added</small>`,
            btn(state[k].length ? 'Add more' : 'Add', 'setup', state[k].length ? 'mini' : 'primary mini', k),
          ),
        )
        .join('') +
      `<div class="flex">${btn('Add standard catalog', 'starter', 'mini')}<small class="muted">15 rooms in 4 categories, 20 tables, 28 dishes, 10 sample guests and a 10-person staff roster. Skips anything you have already added.</small></div>`,
    'setup-checklist',
  )
}
function deskDashboard() {
  const { today: t, bookings: b, rooms } = state
  const arriving = b.filter((x) => x.roomId && x.status === 'confirmed' && x.checkIn === t)
  const inHouse = b.filter((x) => x.status === 'checked-in')
  const out = inHouse.filter((x) => x.checkOut <= t)
  return `<div class="stats">${metric('In house', inHouse.length, 'of ' + rooms.length + ' rooms', true)}${metric('Arrivals', arriving.length, 'Due today')}${metric('Departures', out.length, 'Due by today')}${metric('Guests', state.guests.length, 'In directory')}</div>
  ${card('Today’s arrivals', list(arriving, stay))}${card('Due to check out', list(out, stay))}${card('Currently staying', list(inHouse, stay))}${calendar()}`
}
function serviceDashboard() {
  const t = state.tables
  return `<div class="stats">${metric('Tables free', t.filter((x) => x.status === 'available').length, 'of ' + t.length, true)}${metric('Active orders', state.orders.filter((o) => o.status === 'active').length, 'Open bills')}${metric('Seatings today', state.reservations.filter((r) => r.status === 'confirmed' && r.date === state.today).length, 'Confirmed')}${metric('Dishes', state.menuItems.filter((m) => m.available).length, 'Available')}</div>
  <div class="table-grid">${list(t, tableCard)}</div>${tableView()}${orders()}`
}
async function siteAction(k, v) {
  if (k === 'starter') {
    await api('catalog', { collection: 'starter' })
    return refresh()
  }
  if (k === 'setup') {
    render(v)
    return catalogForm()
  }
}
function getOperationalSnapshot() {
  const rooms = records('rooms')
  return {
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
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && state) {
    e.preventDefault()
    openCommandCenter()
  }
})
addEventListener('hashchange', () => {
  if (state && fromHash() !== page) navigate(fromHash())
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
api('state')
  .then(async (s) => {
    state = s
    if (await staffOnly()) render(fromHash())
  })
  .catch(() => login())
