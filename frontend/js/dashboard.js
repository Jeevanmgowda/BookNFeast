/**
 * dashboard.js — Dashboard with stats, charts, and activity feed
 */

let revenueChart = null;
let occupancyChart = null;

// Role dashboards for the staff app: manager, front desk and restaurant share one layout.
const dashIcon = {
  money: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
  bed: '<path d="M3 18v-7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7M3 14h18M7 9V6h4v3"/>',
  arrive: '<path d="M15 3h4v18h-4M10 17l5-5-5-5M15 12H3"/>',
  leave: '<path d="M9 21H5V3h4M16 17l5-5-5-5M21 12H9"/>',
  order: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  table: '<path d="M4 9h16M6 9v10M18 9v10M8 5h8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  dish: '<path d="M4 15h16a8 8 0 0 0-16 0zM2 18h20M12 7V5"/>',
  alert: '<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>',
  ok: '<path d="M20 6 9 17l-5-5"/>',
}
const svg = (k) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dashIcon[k]}</svg>`
// A stat tile; with a target page it becomes a link to that page.
const kpi = (icon, label, value, sub, to, tone = 'accent') =>
  `<${to ? `button type="button" data-act="nav" data-value="${to}"` : 'div'} class="kpi kpi-${tone}"><span class="kpi-icon">${svg(icon)}</span><span class="kpi-label">${label}</span><strong class="kpi-value">${value}</strong><span class="kpi-sub">${sub}</span></${to ? 'button' : 'div'}>`
const panel = (title, sub, body, cl = '') =>
  `<section class="dash-panel ${cl}"><header><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</header>${body}</section>`
function dashHead(title, actions) {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }))
  const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  return `<div class="dash-head"><div><p class="dash-date">${new Date(state.today + 'T00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · ${title}</p>
  <h2>${hello}, ${esc(state.user.username)}</h2></div><div class="flex">${actions}${btn('Refresh', 'refresh', 'secondary mini')}</div></div>`
}
// Today's arrivals, departures and dinner seatings in time order.
function todayTimeline() {
  const t = state.today
  const tableNo = (id) => state.tables.find((x) => x.id === id)?.number
  const rows = [
    ...state.bookings.filter((b) => b.roomId && b.status === 'confirmed' && b.checkIn === t).map((b) => ['14:00', 'arrive', `${esc(b.guestName)} arrives`, `Room ${esc(b.roomNumber)}`]),
    ...state.bookings.filter((b) => b.status === 'checked-in' && b.checkOut <= t).map((b) => ['11:00', 'leave', `${esc(b.guestName)} checks out`, `Room ${esc(b.roomNumber)}`]),
    ...state.reservations.filter((r) => r.status === 'confirmed' && r.date === t).map((r) => [r.time, 'dish', `Dinner for ${r.party}`, `Table ${esc(tableNo(r.tableId))}`]),
  ].sort((a, b) => a[0].localeCompare(b[0]))
  return rows.length
    ? `<ol class="timeline">${rows.map(([time, icon, what, where]) => `<li><time>${esc(time)}</time><span class="timeline-icon">${svg(icon)}</span><div><strong>${what}</strong><small>${where}</small></div></li>`).join('')}</ol>`
    : `<p class="dash-empty">${svg('ok')} Nothing scheduled for today.</p>`
}
function attention() {
  const s = getOperationalSnapshot()
  const active = state.orders.filter((o) => o.status === 'active').length
  const items = [
    [s.confirmedBookings, 'check-ins due today', 'bookings', 'arrive'],
    [s.maintenanceRooms, `room${s.maintenanceRooms === 1 ? '' : 's'} in maintenance`, 'rooms', 'alert'],
    [active, `open bill${active === 1 ? '' : 's'} in the restaurant`, 'orders', 'order'],
    [s.reservedTables, 'tables reserved tonight', 'tables', 'table'],
  ].filter(([n]) => n)
  return items.length
    ? `<ul class="attention">${items.map(([n, what, to, icon]) => `<li><button type="button" data-act="nav" data-value="${to}"><span class="timeline-icon">${svg(icon)}</span><strong>${n}</strong> ${what}<span aria-hidden="true">→</span></button></li>`).join('')}</ul>`
    : `<p class="dash-empty">${svg('ok')} All clear.</p>`
}
// Every room as a small tile, coloured by status.
function roomBoard() {
  const rooms = records('rooms').slice().sort((a, b) => String(a.number).localeCompare(String(b.number), 'en', { numeric: true }))
  if (!rooms.length) return '<p class="dash-empty">No rooms yet.</p>'
  const counts = ['available', 'occupied', 'maintenance'].map((k) => `<span class="legend legend-${k}">${rooms.filter((r) => r.status === k).length} ${k}</span>`).join('')
  return `<div class="room-board">${rooms.map((r) => `<span class="room-tile room-${esc(r.status)}" title="Room ${esc(r.number)} · ${esc(r.type)} · ${esc(r.status)}">${esc(r.number)}</span>`).join('')}</div><div class="legend-row">${counts}</div>`
}
function renderDashboard(container) {
  const rooms = records('rooms'), bookings = records('bookings'), orders = records('orders')
  const occupied = rooms.filter((r) => r.status === 'occupied').length
  const pct = rooms.length ? Math.round((occupied * 100) / rooms.length) : 0
  const hotel = bookings.filter((b) => b.status === 'checked-out').reduce((n, b) => n + (b.amount || 0), 0)
  const dining = orders.filter((o) => o.status === 'completed').reduce((n, o) => n + (o.total || 0), 0)
  const mix = Math.round((hotel * 100) / Math.max(hotel + dining, 1))
  const arrivals = getOperationalSnapshot().confirmedBookings
  const activity = records('activity').slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
  container.innerHTML = `<div class="error" role="alert"></div><div class="dash">${dashHead('Manager', btn('+ New booking', 'nav', 'primary mini', 'book'))}
  <div class="kpi-row">
    ${kpi('money', 'Revenue · 90 days', money(hotel + dining), `${mix}% hotel · ${100 - mix}% dining`, 'reports')}
    ${kpi('bed', 'Occupancy', pct + '%', `${occupied} of ${rooms.length} rooms`, 'rooms', 'accent-2')}
    ${kpi('arrive', 'Arrivals today', arrivals, 'Confirmed bookings', 'bookings', 'gold')}
    ${kpi('order', 'Open bills', orders.filter((o) => o.status === 'active').length, 'Restaurant floor', 'orders', 'purple')}
  </div>
  <div class="dash-grid">
    ${panel('Revenue', 'Last 7 days · hotel and restaurant', '<div class="chart-box"><canvas id="revenue-chart"></canvas></div>', 'span-2')}
    ${panel('Room Occupancy', 'Right now', '<div class="chart-box"><canvas id="occupancy-chart"></canvas></div>')}
    ${panel('Today', 'Arrivals, departures and dinner seatings', todayTimeline(), 'span-2')}
    ${panel('Needs attention', '', attention())}
    ${panel('Rooms', 'Every room by status', roomBoard(), 'span-2')}
    ${panel('Recent activity', '', activity.length ? `<ul class="feed">${activity.map((a) => `<li><strong>${esc(a.kind)}</strong> by ${esc(a.actorName || 'staff')}<time>${esc(a.createdAt.slice(5, 16).replace('T', ' '))}</time></li>`).join('')}</ul>${btn('Open activity log', 'nav', 'secondary mini', 'activity')}` : '<p class="dash-empty">No activity yet.</p>')}
  </div></div>`
  // Chart.js (220 KB) loads only here, the first time a manager opens the dashboard; desk and
  // restaurant staff never download it. If it cannot load, initCharts draws the simple bars.
  loadChart().finally(() => document.getElementById('revenue-chart') && initCharts(rooms, bookings, orders))
}
function deskDashboard() {
  const { today: t, bookings: b, rooms } = state
  const arriving = b.filter((x) => x.roomId && x.status === 'confirmed' && x.checkIn === t)
  const inHouse = b.filter((x) => x.status === 'checked-in')
  const out = inHouse.filter((x) => x.checkOut <= t)
  return `<div class="dash">${dashHead('Front desk', btn('+ New booking', 'nav', 'primary mini', 'book'))}
  <div class="kpi-row">
    ${kpi('bed', 'In house', inHouse.length, `of ${rooms.length} rooms`, 'bookings')}
    ${kpi('arrive', 'Arrivals', arriving.length, 'Due today', 'bookings', 'gold')}
    ${kpi('leave', 'Departures', out.length, 'Due by today', 'bookings', 'purple')}
    ${kpi('ok', 'Rooms free', records('rooms').filter((r) => r.status === 'available').length, 'Ready to sell', 'rooms', 'accent-2')}
  </div>
  <div class="dash-grid">
    ${panel('Today’s arrivals', '', `<div class="stack">${list(arriving, stay)}</div>`, 'span-2')}
    ${panel('Due to check out', '', `<div class="stack">${list(out, stay)}</div>`)}
    ${panel('Rooms', 'Every room by status', roomBoard(), 'span-2')}
    ${panel('Currently staying', '', `<div class="stack">${list(inHouse, stay)}</div>`)}
  </div>${calendar()}</div>`
}
function serviceDashboard() {
  const t = records('tables').sort((a, b) => String(a.number).localeCompare(String(b.number), 'en', { numeric: true })),
    today = state.today
  const seatings = state.reservations.filter((r) => r.status === 'confirmed' && r.date === today).sort((a, b) => a.time.localeCompare(b.time))
  const tableNo = (id) => t.find((x) => x.id === id)?.number
  return `<div class="dash">${dashHead('Restaurant', btn('+ New order', 'nav', 'primary mini', 'orders'))}
  <div class="kpi-row">
    ${kpi('table', 'Tables free', t.filter((x) => x.status === 'available').length, `of ${t.length}`, 'tables', 'accent-2')}
    ${kpi('order', 'Active orders', state.orders.filter((o) => o.status === 'active').length, 'Open bills', 'orders')}
    ${kpi('clock', 'Seatings today', seatings.length, 'Confirmed', null, 'gold')}
    ${kpi('dish', 'Dishes', state.menuItems.filter((m) => m.available).length, 'Available now', 'menuItems', 'purple')}
  </div>
  <div class="dash-grid">
    ${panel('Floor', 'Tap a table to take an order', `<div class="table-grid">${list(t, tableCard)}</div>`, 'span-2')}
    ${panel('Tonight’s seatings', '', seatings.length ? `<ol class="timeline">${seatings.map((r) => `<li><time>${esc(r.time)}</time><span class="timeline-icon">${svg('dish')}</span><div><strong>Table ${esc(tableNo(r.tableId))}</strong><small>${r.party} guests</small></div></li>`).join('')}</ol>` : '<p class="dash-empty">No seatings booked today.</p>')}
  </div>${orders()}</div>`
}
let chartLoad
function loadChart() {
  if (window.Chart) return Promise.resolve()
  return (chartLoad ||= new Promise((resolve, reject) => {
    const src = document.querySelector('meta[name=bnf-chart]')?.content || '/js/chart.umd.js'
    document.head.append(Object.assign(document.createElement('script'), { src, onload: resolve, onerror: () => ((chartLoad = null), reject()) }))
  }))
}
// Chart colours come from the active theme; charts redraw when it changes.
const themeColor = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const fade = (hex, a) => hex.startsWith('#') && hex.length === 7 ? `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})` : hex
let chartArgs
window.bnfTheme?.onChange(() => chartArgs && document.getElementById('revenue-chart') && initCharts(...chartArgs))
function initCharts(rooms, bookings, orders) {
  chartArgs = [rooms, bookings, orders]
  const stroke = themeColor('--accent'), muted = themeColor('--text-muted'), grid = fade(muted, 0.18)
  // Destroy previous instances
  if (revenueChart) { revenueChart.destroy(); revenueChart = null; }
  if (occupancyChart) { occupancyChart.destroy(); occupancyChart = null; }

  const recent = state.report.recent;
  const days = recent.map(row => fmt(row.date));
  const revenueData = recent.map(row => row.total);
  if (!window.Chart) {
    document.getElementById('revenue-chart').parentElement.innerHTML = chart(state.report);
    document.getElementById('occupancy-chart').parentElement.textContent = rooms.filter(r => r.status === 'occupied').length + ' occupied / ' + rooms.length;
    return;
  }

  const rCtx = document.getElementById('revenue-chart');
  if (rCtx) {
    revenueChart = new Chart(rCtx, {
      type: 'line',
      data: {
        labels: days,
        datasets: [{
          label: 'Revenue (₹)',
          data: revenueData,
          borderColor: stroke,
          backgroundColor: fade(stroke, 0.12),
          tension: 0.4,
          fill: true,
          pointBackgroundColor: stroke,
          pointRadius: 4,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        onClick: (_, points) => { if (points.length) action('sales', recent[points[0].index].date); },
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: grid }, ticks: { color: muted, font: { size: 11 } } },
          y: { grid: { color: grid }, ticks: { color: muted, font: { size: 11 }, callback: v => '₹' + v.toLocaleString('en-IN') } }
        }
      }
    });
  }

  // Occupancy doughnut
  const available   = rooms.filter(r => r.status === 'available').length;
  const occupied    = rooms.filter(r => r.status === 'occupied').length;
  const maintenance = rooms.filter(r => r.status === 'maintenance').length;

  const oCtx = document.getElementById('occupancy-chart');
  if (oCtx) {
    occupancyChart = new Chart(oCtx, {
      type: 'doughnut',
      data: {
        labels: ['Available', 'Occupied', 'Maintenance'],
        datasets: [{
          data: [available, occupied, maintenance],
          backgroundColor: [themeColor('--green'), themeColor('--red'), themeColor('--orange')],
          borderWidth: 0,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: muted, font: { size: 12 }, padding: 16 }
          }
        }
      }
    });
  }
}
