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
// Photos for room categories and dishes, shared by the guest site and staff cards.
const roomImage = (room) => {
  const roomMap = {
    401: 'https://www.hotelborobudur.com/wp-content/uploads/2025/05/New-deluxe-suite-Edit-copy-scaled.jpg',
  }
  const map = {
    Standard:
      'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=720&q=60',
    Deluxe: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=720&q=60',
    Suite: 'https://images.unsplash.com/photo-1519710164239-da123dc03ef4?auto=format&fit=crop&w=720&q=60',
    King: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=720&q=60',
    Presidential: 'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=720&q=60',
  }
  // Match on the first word too, so "King Deluxe" gets the King photo.
  return roomMap[room.number] || map[room.type] || map[String(room.type).split(' ')[0]] || map.Standard
}
const menuImage = (item) => {
  const categoryMap = {
    Breakfast:
      'https://images.unsplash.com/photo-1484723091739-30a097e8f929?auto=format&fit=crop&w=800&q=70',
    'Main Course':
      'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=800&q=70',
    Breads: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=800&q=70',
    Dessert:
      'https://images.unsplash.com/photo-1505252585461-04db1eb84625?auto=format&fit=crop&w=800&q=70',
    Beverages:
      'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=70',
    // Starters and Snacks reuse dish photos that load from other sites.
  Starters: 'https://www.indianveggiedelight.com/wp-content/uploads/2021/08/air-fryer-paneer-tikka-featured.jpg',
  Snacks: 'https://www.elmundoeats.com/wp-content/uploads/2024/02/Crispy-spring-rolls.jpg',
    Soups: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=70',
  }
  // One photo per dish, each checked by eye. Wikimedia Commons photos are free to reuse; 500px is a size it serves.
  const itemMap = {
    'Masala Dosa': 'https://images.pexels.com/photos/5560763/pexels-photo-5560763.jpeg?auto=compress&cs=tinysrgb&w=500',
    'Idli Sambar': 'https://images.pexels.com/photos/4331489/pexels-photo-4331489.jpeg?auto=compress&cs=tinysrgb&w=500',
    Pongal: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/21/Ven_pongal_with_sambar_and_chutney.jpg/500px-Ven_pongal_with_sambar_and_chutney.jpg',
    'Aloo Paratha': '/assets/aloo-paratha.webp',
    'Tomato Soup': 'https://www.indianhealthyrecipes.com/wp-content/uploads/2022/11/tomato-soup-recipe-500x375.jpg',
    'Sweet Corn Soup': 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f7/Veg_Sweet_Corn_Soup1.jpg/500px-Veg_Sweet_Corn_Soup1.jpg',
    'Paneer Tikka': 'https://www.indianveggiedelight.com/wp-content/uploads/2021/08/air-fryer-paneer-tikka-featured.jpg',
    'Chicken 65': 'https://aromaticessence.co/wp-content/uploads/2017/06/IMG_0609.jpg',
    'Veg Biryani': 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/Veg_Biryani_with_Raita.jpg/500px-Veg_Biryani_with_Raita.jpg',
    'Chicken Biryani': 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7c/Hyderabadi_Chicken_Biryani.jpg/500px-Hyderabadi_Chicken_Biryani.jpg',
    'Paneer Butter Masala': 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5c/Paneer_Makhani_Veggie.jpeg/500px-Paneer_Makhani_Veggie.jpeg',
    'Dal Tadka': 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Dal_Tadka-Delhi.jpg/500px-Dal_Tadka-Delhi.jpg',
    'Butter Chicken': '/assets/butter-chicken.webp',
    'Fish Curry': '/assets/fish-curry.webp',
    'Veg Pulao': 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Veg_Rice_Pulao_1.jpg/500px-Veg_Rice_Pulao_1.jpg',
    Naan: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Naan_Bread.JPG/500px-Naan_Bread.JPG',
    Roti: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fe/2_Chapati_warm_and_ready_to_be_eaten.jpg/500px-2_Chapati_warm_and_ready_to_be_eaten.jpg',
    Samosa: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c4/Samosas%2C_snack_food_at_Wikipedia%27s_16th_Birthday_celebration_in_Chittagong_%2801%29.jpg/500px-Samosas%2C_snack_food_at_Wikipedia%27s_16th_Birthday_celebration_in_Chittagong_%2801%29.jpg',
    'Spring Roll': 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Spring_Rolls_%283357696061%29.jpg/500px-Spring_Rolls_%283357696061%29.jpg',
    'Gulab Jamun': 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Gulab-jamun-wallpaper-1.jpg/500px-Gulab-jamun-wallpaper-1.jpg',
    'Ice Cream': 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f3/Vanilla_Ice_Cream_Cone_at_Camp_Manitoulin.jpg/500px-Vanilla_Ice_Cream_Cone_at_Camp_Manitoulin.jpg',
    Brownie: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/Chocolatebrownie.JPG/500px-Chocolatebrownie.JPG',
    Kulfi: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/Matka_kulfi.jpg/500px-Matka_kulfi.jpg',
    'Fresh Lime Soda': 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Limeade.jpg/500px-Limeade.jpg',
    'Masala Chai': 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Chai_In_Sakora.jpg/500px-Chai_In_Sakora.jpg',
    'Cold Coffee': 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/48/Iced_coffee_%28Eiskaffee%29.jpg/500px-Iced_coffee_%28Eiskaffee%29.jpg',
    Lassi: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/Salt_lassi.jpg/500px-Salt_lassi.jpg',
    'Mango Lassi': '/assets/mango-lassi.webp',
    'Medu Vada': 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Medu_Vada.JPG/500px-Medu_Vada.JPG',
    'Upma': 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/86/A_photo_of_Upma.jpg/500px-A_photo_of_Upma.jpg',
    'Tandoori Chicken': 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/Chickentandoori.jpg/500px-Chickentandoori.jpg',
    'Chole Bhature': 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Chole_Bhature_from_Nagpur.JPG/500px-Chole_Bhature_from_Nagpur.JPG',
    'Mutton Rogan Josh': 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/67/Rogan_Josh_Kashmiri.jpg/500px-Rogan_Josh_Kashmiri.jpg',
    'Pav Bhaji': 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Bambayya_Pav_bhaji.jpg/500px-Bambayya_Pav_bhaji.jpg',
    'Pani Puri': 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Pani_Puri1.JPG/500px-Pani_Puri1.JPG',
    'Rasmalai': 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ae/Ras_Malai_2.JPG/500px-Ras_Malai_2.JPG',
    'Jalebi': 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/96/Basavanagudi_Kadalekai_Parishe_%282025%29_Bangalore_%2886%29.jpg/500px-Basavanagudi_Kadalekai_Parishe_%282025%29_Bangalore_%2886%29.jpg',
    'Gajar Halwa': 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cb/Cuisine_%28268%29_44.jpg/500px-Cuisine_%28268%29_44.jpg',
    'Kheer': 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/Kheer.jpg/500px-Kheer.jpg',
    'Mint Lassi': 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f9/Mint_lassi.jpg/500px-Mint_lassi.jpg',
  }
  if (itemMap[item.name]) {
    const fallback = categoryMap[item.category] || categoryMap.Starters
    return { primary: itemMap[item.name], fallback }
  }

  const primary =
    categoryMap[item.category] ||
    'https://images.unsplash.com/photo-1543352634-99a5d6f0c7e1?auto=format&fit=crop&w=800&q=70'
  return { primary, fallback: primary }
}
// Small version of a dish photo for the 64px thumbnails in menu lists. The dish details keep the full size.
// 250px is one of the widths Wikimedia serves; Pexels and Unsplash resize to any width.
const thumb = (url) =>
  url
    .replace(/^(https:\/\/upload\.wikimedia\.org\/.+\/)500px-/, '$1250px-')
    .replace(/^(https:\/\/images\.(?:pexels|unsplash)\.com\/.+[?&]w=)\d+/, '$1240')
const line = (a, b) => `<div class="line"><div>${a}</div><div class="flex">${b}</div></div>`
const metric = (label, n, sub, dark = false) =>
  `<article class="card ${dark ? 'dark' : ''}"><small>${label}</small><span class="big">${esc(n)}</span><small>${sub}</small></article>`
// Shared by the guest site (guest.js) and the staff app (admin.js). Each site defines
// allowed(), shell(), login(), render(), signin() and siteAction().
let state,
  // Username and password kept in memory between the two sign-in steps; cleared afterwards.
  pendingAuth = null,
  page = 'home',
  register = false,
  portal = 'guest',
  timer,
  review,
  back,
  choices = {},
  cart = [],
  done,
  draftInput,
  filters = {}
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
  settings: 'Settings',
  activity: 'Activity log',
}
// One sign-in dialog for both sites. The server checks the choice against the account's role.
const portals = {
  guest: ['Guest', 'Book rooms and tables, and see your reservations.'],
  manager: ['Manager', 'Rooms, menu, staff and reports.'],
  staff: ['Staff', 'Front desk and restaurant teams.'],
}
// Second sign-in step for accounts with two-step sign-in on.
function codeDialog(message) {
  modal.innerHTML = `<div class="modal-header"><h2 class="modal-title" id="modal-title">Two-step sign-in</h2><button aria-label="Close" class="modal-close" data-act="close">✕</button></div>
  <div class="modal-body auth">
    <p class="muted">Open your authenticator app and enter the 6-digit code for BookNFeast. Lost your phone? Enter one of your recovery codes.</p>
    <div class="error" role="alert">${esc(message)}</div>
    <form id="auth-code" class="stack"><label>Code<input id="auth-code-input" name="code" required autocomplete="one-time-code" inputmode="numeric" maxlength="11" spellcheck="false"></label></form>
    <small class="muted"><button type="button" class="text-link" data-act="auth-back">Use a different account</button></small>
  </div>
  <div class="modal-footer"><button class="btn btn-primary" type="submit" form="auth-code">Verify and sign in</button></div>`
  if (!modal.open) modal.showModal()
  $('#auth-code-input').focus()
}
// Signs in; when the account has two-step sign-in, asks for the code and keeps the first step.
async function signinSteps(data) {
  try {
    await signin(data)
    pendingAuth = null
  } catch (e) {
    if (!e.data?.twoFactor) throw e
    pendingAuth = { ...data, code: undefined }
    codeDialog(data.code ? e.message : '')
  }
}
function authDialog(message = '') {
  pendingAuth = null
  const signup = portal === 'guest' && register
  modal.innerHTML = `<div class="modal-header"><h2 class="modal-title" id="modal-title">${signup ? 'Create a guest account' : 'Sign in'}</h2><button aria-label="Close" class="modal-close" data-act="close">✕</button></div>
  <div class="modal-body auth">
    <div class="segmented" role="radiogroup" aria-label="Sign in as">${Object.entries(portals)
      .map(([k, [name]]) => `<button type="button" role="radio" aria-checked="${k === portal}" data-act="portal" data-value="${k}">${name}</button>`)
      .join('')}</div>
    <p class="muted">${portals[portal][1]}</p>
    <div class="error" role="alert">${esc(message)}</div>
    <form id="auth" class="stack">
      <label>Username<input id="auth-user" name="username" required autocomplete="username" ${signup ? 'minlength="3" placeholder="Choose a username"' : ''}></label>
      <label>Password<span class="reveal"><input id="auth-pass" type="password" name="password" required autocomplete="${signup ? 'new-password" minlength="10" maxlength="72' : 'current-password'}"><button type="button" class="text-link" data-act="reveal" aria-label="Show password">Show</button></span></label>
      ${signup ? '<small class="muted">At least 10 characters.</small>' : ''}
    </form>
    <small class="muted">${
      portal === 'guest' && (signup || typeof pub === 'undefined' || pub?.features?.signup !== false)
        ? `${signup ? 'Already have an account?' : 'New here?'} <button type="button" class="text-link" data-act="register">${signup ? 'Sign in' : 'Create a guest account'}</button>`
        : portal === 'guest'
          ? 'New guest accounts are paused right now.'
        : 'A manager creates staff accounts and resets forgotten passwords.'
    }</small>
  </div>
  <div class="modal-footer"><button class="btn btn-primary" type="submit" form="auth">${signup ? 'Create account' : 'Sign in as ' + portals[portal][0]}</button></div>`
  if (!modal.open) modal.showModal()
  $('#auth-user').focus()
}
function settings() {
  const u = state.user
  return (
    '<div class="settings-grid">' +
    card(
      'Account',
      line('Username', `<b>${esc(u.username)}</b>`) +
        line('Account type', esc({ manager: 'Manager', desk: 'Front desk', service: 'Restaurant', guest: 'Guest' }[u.role])) +
        `<form id="username" class="stack">${field('New username', 'username', '', 'text', 'autocomplete="username" minlength="3" maxlength="80"')}${field('Current password', 'current', '', 'password', 'autocomplete="current-password"')}<button class="btn btn-primary">Change username</button></form>`,
    ) +
    card(
      'Password',
      `<form id="password" class="stack">${field('Current password', 'current', '', 'password', 'autocomplete="current-password"')}${field('New password', 'password', '', 'password', 'autocomplete="new-password" minlength="10" maxlength="72"')}<small class="muted">10 to 72 characters. Saving signs you out on your other devices.</small><button class="btn btn-primary">Save password</button></form>`,
    ) +
    card('Devices', `<p class="muted">Sign-ins last 8 hours.</p>${btn('Sign out other devices', 'sessions')}`) +
    (state.twoFactorAvailable ? twoFactorCard(u) : '') +
    (manager() ? card('Staff accounts', `<p class="muted">Rename staff, reset their passwords, or switch accounts off.</p>${btn('Open Staff', 'nav', 'mini', 'staff')}`) : '') +
    '</div>'
  )
}
function twoFactorCard(u) {
  return card(
    'Two-step sign-in',
    u.twoFactor
      ? `<p><span class="badge badge-green">On</span> Signing in asks for a code from your authenticator app.</p>
        <form id="tf-disable" class="stack">${field('Current password', 'current', '', 'password', 'autocomplete="current-password"')}${field('Code or recovery code', 'code', '', 'text', 'autocomplete="one-time-code" inputmode="numeric" maxlength="11"')}<button class="btn">Turn off two-step sign-in</button></form>`
      : `<p class="muted">Add a second step to signing in: a 6-digit code from an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.${u.role === 'guest' ? '' : ' Recommended for staff and manager accounts.'}</p>
        <form id="tf-setup" class="stack">${field('Current password', 'current', '', 'password', 'autocomplete="current-password"')}<button class="btn btn-primary">Set up two-step sign-in</button></form>`,
  )
}
function twoFactorSetup(r) {
  const key = r.secret.match(/.{1,4}/g).join(' ')
  dialog(
    'Set up two-step sign-in',
    `<ol class="stack">
      <li>In your authenticator app, add an account. On this phone you can <a class="text-link" href="${esc(r.uri)}">open the app directly</a>; otherwise choose “enter a setup key” and type:<p><code class="setup-key">${esc(key)}</code></p><small class="muted">Account: BookNFeast · time-based</small></li>
      <li>Enter the 6-digit code the app shows.</li>
    </ol>
    <form id="tf-enable" class="stack">${field('Code', 'code', '', 'text', 'autocomplete="one-time-code" inputmode="numeric" maxlength="6" pattern="[0-9 ]{6,7}"')}<button class="btn btn-primary">Turn on</button></form>`,
  )
}
function recoveryDialog(codes) {
  dialog(
    'Save your recovery codes',
    `<p>Each code signs you in once if you lose your phone. Keep them somewhere safe, such as a password manager. They will not be shown again.</p>
    <ul class="recovery-codes">${codes.map((c) => `<li><code>${esc(c)}</code></li>`).join('')}</ul>
    <div class="flex">${btn('Copy codes', 'copy-codes', '', codes.join(' '))}${btn('I have saved them', 'close', 'primary')}</div>`,
  )
}
// Reads (GET) are tried once more after a network error or a 502/503/504, since repeating them
// is harmless; changes (POST) are never repeated automatically.
async function api(path, body) {
  let r
  for (let attempt = 1; ; attempt++) {
    try {
      r = await fetch('/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-BNF': '1' },
        body: body ? JSON.stringify(body) : undefined,
      })
      if (body || attempt > 1 || ![502, 503, 504].includes(r.status)) break
    } catch (e) {
      if (body || attempt > 1) throw Object.assign(Error(navigator.onLine === false ? 'You are offline. Check your connection and try again.' : 'Could not reach BookNFeast. Check your connection and try again.'), { status: 0 })
    }
    await new Promise((res) => setTimeout(res, 700))
  }
  const data = await r.json().catch(() => ({ error: 'The server sent an unexpected reply. Please try again.' }))
  if (r.status === 401 && state) login()
  if (!r.ok) throw Object.assign(Error(data.error), { status: r.status, data })
  return data
}
// type: 'success', 'error', 'warning' or 'info'. Errors are announced at once by screen
// readers and stay up longer, so there is time to read them.
// undo: { act, value } adds an Undo button that runs that action; the toast then stays 10 s.
function notice(msg, type = 'info', undo) {
  clearTimeout(timer)
  const el = $('#notice')
  el.dataset.type = type
  el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite')
  el.textContent = msg
  if (undo) el.insertAdjacentHTML('beforeend', ' ' + btn('Undo', undo.act, 'mini', undo.value))
  timer = setTimeout(() => (el.textContent = ''), undo ? 10000 : type === 'error' ? 8000 : 4800)
}
function error(e) {
  let el = modal.open ? modal.querySelector('.error') : app.querySelector('.error')
  if (el) el.textContent = e.message
  else notice(e.message, 'error')
}
function dialog(title, body) {
  modal.innerHTML = `<div class="modal-header"><h2 id="modal-title" class="modal-title">${esc(title)}</h2><div class="flex"><button aria-label="Close" class="modal-close" data-act="close">✕</button></div></div><div class="modal-body stack"><div class="error" role="alert"></div>${body}</div>`
  if (!modal.open) modal.showModal()
}
// Today's date at the property (IST, no daylight saving), as the server counts days. The UTC date is a day behind from 00:00 to 05:30 IST.
const todayIST = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10)
// IST clock time as HH:MM, to compare with seating times.
const nowIST = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })
function records(key) {
  if (key === 'tables') {
    // A free table with a confirmed seating later today (or one that started under an hour ago) shows as reserved.
    const hourAgo = new Date(Date.now() - 3600000).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })
    const next = {}
    for (const r of state.reservations || [])
      if (r.status === 'confirmed' && r.date === state.today && r.time >= (nowIST() < hourAgo ? '00:00' : hourAgo) && (!next[r.tableId] || r.time < next[r.tableId])) next[r.tableId] = r.time
    return (state.tables || []).map((t) => (t.status === 'available' && next[t.id] ? { ...t, status: 'reserved', reservedAt: next[t.id] } : t))
  }
  if (key !== 'rooms') return state[key] || []
  const occupied = new Set(state.bookings.filter((b) => b.status === 'checked-in').map((b) => b.roomId))
  return state.rooms.map((r) => (occupied.has(r.id) ? { ...r, status: 'occupied' } : r))
}
function navigate(k) {
  filters = {}
  render(k)
}
async function refresh(next = page) {
  state = await api('state')
  render(next)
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
  const slip = b.status === 'cancelled' ? '' : btn('Receipt', 'receipt', 'mini', b.id)
  if (asRow === true)
    return [
      '<strong>' + esc(b.guestName) + '</strong>',
      esc(b.roomNumber || '—'),
      fmt(b.checkIn),
      b.checkOut ? fmt(b.checkOut) : '—',
      b.tableNumber ? 'T' + esc(b.tableNumber) + ' · ' + esc(b.time) : '—',
      money(b.amount),
      tag(b.status),
      actions + slip,
    ]
  return line(
    `<b>${esc(b.guestName)}</b> · ${esc(b.roomNumber ? 'Room ' + b.roomNumber : 'Dining')} ${b.tableNumber ? ' · Table ' + esc(b.tableNumber) + ' at ' + esc(b.time) : ''}<small>${fmt(b.checkIn)} ${b.checkOut ? ' – ' + fmt(b.checkOut) : ''} · ${money(b.amount)} · ${esc(b.id.slice(0, 8))}</small>`,
    tag(b.status) + actions + slip,
  )
}
// Uncaught errors go to the server's logs (POST /api/client-error), at most five per page load,
// so a broken page shows up in monitoring rather than only on a guest's screen.
let reported = 0
function reportError(message, source, line, stack) {
  if (reported++ >= 5) return
  fetch('/api/client-error', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', 'X-BNF': '1' },
    body: JSON.stringify({ message: String(message).slice(0, 300), source, line, stack: String(stack || '').slice(0, 1500), page: location.pathname }),
  }).catch(() => {})
}
addEventListener('error', (e) => reportError(e.message, e.filename, e.lineno, e.error?.stack))
addEventListener('unhandledrejection', (e) => {
  // Failed API calls already show their message to the user; only report real code errors.
  if (e.reason?.status) return
  reportError(e.reason?.message || e.reason, '', 0, e.reason?.stack)
})
// Printing copies the open receipt into #print-area, a direct child of <body>, and print CSS
// leaves out everything else. Left inside the dialog, it was cut to the dialog's height and the
// hidden page behind it still printed as blank pages. Ctrl+P takes the same path. The copy is
// not removed after printing (some browsers send afterprint before drawing the page); it stays
// hidden on screen and is replaced, or removed, the next time anything prints.
addEventListener('beforeprint', () => {
  document.getElementById('print-area')?.remove()
  const r = (modal.open && modal.querySelector('.receipt')) || app.querySelector('.receipt')
  if (!r) return
  const area = document.createElement('div')
  area.id = 'print-area'
  area.appendChild(r.cloneNode(true))
  document.body.appendChild(area)
})
// Printable booking confirmation or restaurant bill.
function receipt(id) {
  const b = (state.bookings || []).find((x) => x.id === id)
  const o = !b && (state.orders || []).find((x) => x.id === id)
  if (!b && !o) throw Error('That record is no longer loaded. Refresh and try again.')
  const head = (title, when) =>
    `<div class="receipt-head"><img src="/assets/booknfeast-logo.svg" alt=""><div><strong>BookNFeast</strong><small>${title} · ${esc(id.slice(0, 8))}</small><small>${esc(when)}</small></div></div>`
  let body
  if (b) {
    const nights = b.checkOut ? (Date.parse(b.checkOut) - Date.parse(b.checkIn)) / 86400000 : 0
    body =
      head(b.status === 'checked-out' ? 'Stay receipt' : 'Booking confirmation', fmt(b.checkIn)) +
      line('Guest', esc(b.guestName)) +
      (b.roomNumber ? line('Room', esc(b.roomNumber)) + line('Stay', `${fmt(b.checkIn)} – ${fmt(b.checkOut)} · ${nights} night${nights === 1 ? '' : 's'}`) : '') +
      (b.tableNumber ? line('Dinner', 'Table ' + esc(b.tableNumber) + ' at ' + esc(b.time)) : '') +
      (b.party ? line('Guests', esc(b.party)) : '') +
      line('Status', esc(b.status)) +
      line(b.roomNumber ? '<b>Room total</b>' : '<b>Booking charge</b>', '<b>' + money(b.amount) + '</b>') +
      (b.tableNumber ? '<small>Food is billed separately at the table.</small>' : '')
  } else {
    body =
      head(o.status === 'completed' ? 'Restaurant bill' : 'Order (not yet paid)', (o.completedAt || o.createdAt).slice(0, 16).replace('T', ' ')) +
      line('Served to', servedTo(o)) +
      orderLines(o) +
      line('Status', o.status === 'completed' ? 'Paid' : 'Unpaid')
  }
  dialog('Receipt', `<div class="receipt">${body}</div><div class="flex no-print">${btn('Print', 'print-now', 'primary')}${btn('Close', 'close')}</div>`)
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
        ...['confirmed', 'checked-in', 'checked-out', 'cancelled', 'seated', 'completed'].map((k) => [k, k]),
      ]) +
      '</div>' +
      recordTable(
        ['Guest', 'Room', 'Check-in', 'Check-out', 'Dining', 'Amount', 'Status', 'Actions'],
        rows.map((b) => stay(b, true)),
      ) +
      older('bookings')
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
let tableFilter = 'all'
const tableStates = [
  ['available', 'Available'],
  ['reserved', 'Reserved'],
  ['occupied', 'Occupied'],
  ['maintenance', 'Maintenance'],
]
function tableStatuses(rows) {
  return `<div class="chips table-states" role="group" aria-label="Filter tables by status">${[['all', 'All'], ...tableStates]
    .map(([k, label]) => `<button type="button" class="chip status-${k}" data-act="table-filter" data-value="${k}" aria-pressed="${tableFilter === k}">${label} <b>${k === 'all' ? rows.length : rows.filter((t) => t.status === k).length}</b></button>`)
    .join('')}</div>`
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
  const addButton =
    (manager() || page === 'guests' ? btn('+ Add ' + names[page], 'add', 'primary') : '') +
    (manager() && page === 'menuItems' ? btn('Add sample dishes', 'starter') : '')
  const filter = `<div class="filter-bar">${lookup}${addButton}</div>`
  const groups = {
    rooms: ['room-grid', roomCard],
    menuItems: ['menu-grid', menuCard],
    tables: ['table-grid', tableCard],
  }
  if (groups[page]) {
    const [group, draw] = groups[page]
    let rows = records(page)
    const statuses = page === 'tables' ? tableStatuses(rows) : ''
    if (page === 'tables' && tableFilter !== 'all') rows = rows.filter((t) => t.status === tableFilter)
    return (
      filter +
      statuses +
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
      team ? columns.concat('status', 'account') : columns.concat('actions'),
      people.map((x) => {
        const cells = columns.map((c) => esc(c === 'salary' && x[c] ? money(x[c]) : x[c] || '—'))
        if (!team) return cells.concat(manage(x))
        const off = x.active === false
        return cells.concat(
          off ? tag('inactive') : tag('active'),
          x.userId && x.userId !== state.user.id
            ? btn('Rename', 'staff-rename', 'mini', x.userId) + btn('Reset password', 'staff-reset', 'mini', x.userId) + btn(off ? 'Activate' : 'Deactivate', 'staff-toggle', 'mini', x.userId)
            : '',
        )
      }),
    )
  )
}
// Edit and delete buttons for managers (and front desk on guests).
const manage = (x) =>
  manager() || (role() === 'desk' && page === 'guests') ? btn('Edit', 'edit', 'mini', x.id) + btn('Delete', 'delete', 'mini', x.id) : ''
const editFields = {
  rooms: [['type', 'Type'], ['capacity', 'Capacity'], ['pricePerNight', 'Nightly price']],
  tables: [['section', 'Section'], ['capacity', 'Capacity']],
  menuItems: [['category', 'Category'], ['price', 'Price']],
  guests: [['name', 'Name'], ['phone', 'Phone']],
}
// "Load older" button for records outside the 90-day window.
const older = (kind) => `<div class="flex">${btn('Load older ' + (kind === 'bookings' ? 'bookings' : 'entries'), 'older', 'mini', kind)}<small class="muted">Showing records since ${fmt(state.since)} and newer loaded pages.</small></div>`
function recordTable(headers, rows) {
  return `<div class="card records"><div class="table-wrapper"><table><thead><tr>${headers.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>${rows.map((cells) => '<tr>' + cells.map((c, i) => `<td data-label="${esc(headers[i])}">` + c + '</td>').join('') + '</tr>').join('')}</tbody></table>${rows.length ? '' : empty}</div></div>`
}
function catalogForm() {
  const fields = {
    rooms: ['number', 'type', 'capacity', 'pricePerNight'],
    tables: ['number', 'section', 'capacity'],
    menuItems: ['name', 'category', 'price'],
    guests: ['name', 'phone'],
    staff: ['username', 'password'],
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
// Guest booking progress: Search, Select, Review, Confirmed.
const steps = (n) =>
  guest()
    ? `<ol class="steps" aria-label="Booking progress">${['Search', 'Select', 'Review', 'Confirmed']
        .map((s, i) => `<li class="${i + 1 < n ? 'done' : ''}" ${i + 1 === n ? 'aria-current="step"' : ''}><span>${i + 1}</span>${s}</li>`)
        .join('')}</ol>`
    : ''
function setStep(n) {
  const el = $('.steps')
  if (el) el.outerHTML = steps(n)
}
// Dishes, then subtotal, GST and total: the same lines on reviews and receipts.
// Older orders may lack subtotal and tax, so both are worked out from the dishes and the total.
function orderLines(o) {
  if (!o.items) return o.total != null ? line('<b>Total</b>', '<b>' + money(o.total) + '</b>') : ''
  const subtotal = o.subtotal ?? o.items.reduce((a, i) => a + i.qty * i.price, 0)
  const total = o.total ?? subtotal + (o.tax ?? Math.round(subtotal * 0.05))
  return (
    o.items.map((i) => line(esc(i.name) + ' × ' + i.qty, money(i.price * i.qty))).join('') +
    line('Subtotal', money(subtotal)) +
    line('GST 5%', money(o.tax ?? total - subtotal)) +
    line('<b>Total</b>', '<b>' + money(total) + '</b>')
  )
}
const servedTo = (o) => (o.roomNumber ? 'Room ' + esc(o.roomNumber) + ' · room service' : 'Table ' + esc(o.tableNumber) + (o.owner && o.time ? ' · pre-order for ' + esc(o.time) : ''))
// Sections animate in only when the page changes, not on every redraw (refresh, basket +/−).
function entering(name) {
  app.classList.toggle('enter', app.dataset.page !== name)
  app.dataset.page = name
}
const summaryOf = (d) =>
  Object.entries(d)
    // Internal ids and the bill lines are shown elsewhere (orderLines), not as raw fields.
    .filter(([key, v]) => !['id', 'tableId', 'roomId', 'kind', 'items', 'bookingId', 'reservationId', 'subtotal', 'tax', 'total'].includes(key) && v != null)
    .map(([key, v]) =>
      line(
        esc(key.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, (c) => c.toUpperCase())),
        esc(['amount', 'total', 'subtotal', 'tax'].includes(key) ? money(v) : v),
      ),
    )
    .join('')
function confirmation(r) {
  return (
    steps(4) +
    `<section class="card receipt booking-done"><div class="done-mark" aria-hidden="true">✓</div><h2 class="card-title">Reservation confirmed</h2>
    <p>Booking reference <strong>${esc(r.id.slice(0, 8).toUpperCase())}</strong> · ${esc(r.kind === 'both' ? 'Room + dinner' : r.kind === 'room' ? 'Room' : 'Dinner')}</p>
    <div>${summaryOf(r.data)}</div><small>Change or cancel it in My reservations.</small>
    <div class="flex no-print">${btn('View my reservations', 'nav', 'primary', 'bookings')}${btn('Print confirmation', 'print-now')}</div></section>`
  )
}
function book() {
  if (done) {
    const r = done
    done = null
    return confirmation(r)
  }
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
    steps(1) +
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
// Free rooms as cards, like the staff Rooms page; one radio button per card.
function roomPicker(rooms, nights) {
  const picked = rooms.some((r) => r.id === filters.roomId) ? filters.roomId : rooms[0].id
  return `<fieldset class="room-pick"><legend>Choose a room · ${nights} night${nights === 1 ? '' : 's'} · ${rooms.length} free</legend><div class="room-grid">${rooms
    .map(
      (r) => `<label class="room-card pick"><input type="radio" name="roomId" value="${esc(r.id)}" required ${r.id === picked ? 'checked' : ''}>
      <div class="room-photo" style="background-image:url('${roomImage(r)}')"></div>
      <div class="pick-head"><span class="room-number">${esc(r.number)}</span><span class="pick-check" aria-hidden="true">✓</span></div>
      <div class="room-type">${esc(r.type)}${r.floor ? ' · Floor ' + esc(r.floor) : ''}${r.capacity ? ' · ' + r.capacity + ' guests' : ''}</div>
      <div class="room-price">${money(r.pricePerNight * nights)} <small>total</small></div>
      <small class="muted">${money(r.pricePerNight)} per night${r.amenities ? ' · ' + esc(r.amenities) : ''}</small></label>`,
    )
    .join('')}</div></fieldset>`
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
    setStep(1)
    return
  }
  setStep(2)
  result.innerHTML = card(
    'Choose your options',
    `<form id="reservation" class="stack">
  ${guest() ? '' : field('Guest name', 'guestName', filters.guestName || '', 'text', 'list="people"') + '<datalist id="people">' + (state.guests || []).map((g) => '<option value="' + esc(g.name) + '"></option>').join('') + '</datalist>'}
  ${room ? roomPicker(choices.rooms, choices.nights.length) : ''}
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
      `<b>${servedTo(o)} · ${money(o.total)}</b><small>${o.owner ? 'Guest order · ' : ''}${o.items.map((i) => esc(i.name) + ' × ' + i.qty).join(', ')}</small>`,
      o.status === 'active' ? btn('Settle bill', 'complete', 'primary mini', o.id) : tag(o.status) + btn('Receipt', 'receipt', 'mini', o.id),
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
    card('Recent bills', list(state.orders.filter((o) => o.status === 'completed').sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt))).slice(0, 10), order))
  )
}
function reports() {
  const r = state.report
  return (
    `<div class="stats">${metric('Hotel', money(sum(r.recent.map((x) => x.hotel))), '7 full days', true)}${metric('Restaurant', money(sum(r.recent.map((x) => x.food))), '7 full days')}${metric('Peak hour', r.peak ? r.peak + ':00' : 'Pending', 'Orders · IST')}${metric('Sales history', r.days, 'Active days in last 63')}</div>` +
    card(
      'Download reports',
      `<p class="muted">CSV files open in Excel, Sheets or Numbers.</p><div class="flex">${btn('Bookings CSV', 'export', 'secondary mini', 'bookings')}${btn('Orders CSV', 'export', 'secondary mini', 'orders')}${btn('Revenue CSV', 'export', 'secondary mini', 'revenue')}</div>`,
    ) +
    chart(r) +
    card(
      'Seven-day outlook',
      `<p class="muted">Based on the last four matching weekdays.</p>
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
    '</div>' +
    moreInsights(r.more)
  )
}
// Last-30-day extras. "Not enough data yet" rather than a guess when history is thin.
function moreInsights(m) {
  if (!m) return ''
  const thin = '<p class="muted">Not enough data yet.</p>'
  const peak = m.cancellations ? Math.max(1, ...m.cancellations.map((w) => w.total)) : 1
  return (
    '<div class="split">' +
    card('Popular dishes · 30 days', m.popular ? list(m.popular, (d) => line(esc(d.name), tag(d.qty + ' sold'))) : thin) +
    card(
      'Cancellations by week',
      m.cancellations
        ? `<div class="weeks" role="img" aria-label="Bookings and cancellations for the last 8 weeks">${m.cancellations
            .map((w) => `<div class="week" title="Week of ${fmt(w.from)}: ${w.cancelled} of ${w.total} cancelled"><span style="height:${Math.round((w.total / peak) * 100)}%"><b style="height:${w.total ? Math.round((w.cancelled / w.total) * 100) : 0}%"></b></span><small>${fmt(w.from).slice(5)}</small></div>`)
            .join('')}</div><small>Full bar: bookings by check-in week. Dark part: cancelled. ${sum(m.cancellations.map((w) => w.cancelled))} of ${sum(m.cancellations.map((w) => w.total))} cancelled in 8 weeks.</small>`
        : thin,
    ) +
    '</div><div class="stats">' +
    metric('Room use', m.roomUse == null ? 'Pending' : m.roomUse + '%', 'Rooms filled · 30 days') +
    metric('Table use', m.tableUse == null ? 'Pending' : m.tableUse, 'Seatings per table per day') +
    metric('Returning guests', m.returning ? m.returning.returning + ' of ' + m.returning.guests : 'Pending', 'More than one stay · 90 days') +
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
  const summary = summaryOf(d)
  setStep(3)
  dialog(
    'Review · ' + (k === 'guest-order' ? 'food order' : k),
    `<div>${summary}${orderLines(d)}</div>
  <small>No changes until approval.${['room', 'dinner', 'both'].includes(k) ? ' Dinner reservations exclude food charges, which are billed at the table.' : ''}</small><div class="flex">${btn('Approve & confirm', 'confirm', 'primary')}${btn('Back to edit', 'close')}</div>`,
  )
}
function chat() {
  // Guests get quick actions: three prompts the assistant answers, three that just open a page.
  const quick = guest()
    ? [
        ['Find a room', 'prompt', 'Book a room for two tomorrow'],
        ['Reserve a table', 'prompt', 'Reserve a table for 4 at 8 pm'],
        ['Plan a stay and dinner', 'prompt', 'Room and dinner for two tomorrow'],
        ['Explore the menu', 'chat-go', 'dining'],
        ['Vegetarian dishes', 'chat-go', 'veg'],
        ['My reservations', 'chat-go', 'bookings'],
      ]
    : [role() === 'service' ? 'New order' : 'Book a room for two tomorrow', 'Reserve a table for 4 at 8 pm', ...(manager() ? ['Weekly revenue', 'Friday food demand', 'Peak hours'] : [])].map((v) => [v, 'prompt', v])
  dialog(
    'Ask Feast',
    `<p>${guest() ? 'Hi, I’m Feast! Let me help you plan your perfect stay and dining experience.' : 'Ask about your shift or prepare a change.'} Keep personal details in the booking form.</p><div class="flex quick-actions">${quick.map(([label, act, v]) => btn(label, act, 'mini', v)).join('')}</div>
  <form id="ask" class="stack">${field('Your question', 'message', '', 'text', 'maxlength="100" autocomplete="off"')}<button class="btn btn-primary">Ask</button></form><div id="answer"></div>`,
  )
  $('#ask input').focus()
}
async function ask(message) {
  const answer = $('#answer')
  answer.textContent = 'Checking…'
  const a = await api('assistant', { message })
  back = a
  answer.innerHTML = `<small>${esc(a.engine)}</small><p>${esc(a.message)}</p>${a.action ? btn(a.action === 'review' ? 'Review change' : 'Open ' + pages[a.action], 'follow', 'accent') : ''}`
  if (guest() && a.action === 'book' && a.fields) await offer(a.fields)
}
// Guest chat: pick the first free option and show a review card. Nothing is booked until Confirm.
async function offer(f) {
  const answer = $('#answer')
  const o = await api('options', f)
  const room = f.kind !== 'dinner',
    dining = f.kind !== 'room'
  const r = room ? o.rooms[0] : null,
    d = dining ? o.dining.find((v) => !f.time || v.time === f.time) || o.dining[0] : null
  if ((room && !r) || (dining && !d)) {
    answer.insertAdjacentHTML('beforeend', `<p class="muted">${room && !r ? 'No room is free' : 'No table is free'} for that. Open booking to try other dates.</p>`)
    return
  }
  draftInput = { ...f, roomId: r?.id, tableId: d?.id, time: d?.time }
  review = await api('preview', draftInput)
  answer.insertAdjacentHTML(
    'beforeend',
    `<div class="chat-card"><h3>Review before booking</h3>${summaryOf(review.data)}<small>Prices and availability are checked again when you confirm.</small><div class="flex">${btn('Confirm', 'confirm', 'primary')}${btn('Modify', 'follow')}${btn('Cancel', 'chat-cancel')}</div></div>`,
  )
}
async function action(k, v) {
  switch (k) {
    case 'table-order':
      filters = { table: v }
      return render('orders')
    case 'signin':
      return login()
    case 'logout':
      try {
        await api('logout', {})
      } finally {
        register = false
        login()
      }
      return
    case 'nav':
      filters = {}
      return render(v)
    case 'refresh':
      return refresh()
    case 'export': {
      // Manager CSV download: fetch the file, then hand it to the browser.
      const { filename, csv } = await api('export', { kind: v })
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      return notice('Downloaded ' + filename, 'success')
    }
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
    case 'portal':
      portal = v
      register = false
      return authDialog()
    case 'register':
      register = !register
      return authDialog()
    case 'auth-back':
      return authDialog()
    case 'copy-codes':
      await navigator.clipboard.writeText(v)
      return notice('Recovery codes copied', 'success')
    case 'reveal': {
      const input = $('#auth-pass'),
        show = input.type === 'password'
      input.type = show ? 'text' : 'password'
      Object.assign(modal.querySelector('[data-act=reveal]'), { textContent: show ? 'Hide' : 'Show' }).setAttribute('aria-label', show ? 'Hide password' : 'Show password')
      return
    }
    case 'sessions':
      await api('account', { action: 'sessions' })
      return notice('Signed out on your other devices', 'success')
    case 'staff-rename':
      return dialog(
        'Rename staff account',
        `<form id="rename" class="stack"><input type="hidden" name="userId" value="${esc(v)}">${field('New username', 'username', '', 'text', 'minlength="3" maxlength="80"')}<small>They are signed out and sign in again with the new username.</small><button class="btn btn-primary">Rename</button></form>`,
      )
    case 'staff-reset':
      return dialog(
        'Reset staff password',
        `<form id="reset" class="stack"><input type="hidden" name="userId" value="${esc(v)}">${field('New password', 'password', '', 'password', 'autocomplete="new-password" minlength="10" maxlength="72"')}<small>The account is signed out everywhere and two-step sign-in is turned off, so staff who lost their phone can set it up again. Share the new password in person.</small><button class="btn btn-primary">Reset password</button></form>`,
      )
    case 'edit': {
      const x = state[page].find((y) => y.id === v)
      return dialog(
        'Edit ' + (x.name || x.number),
        `<form id="edit" class="stack"><input type="hidden" name="record" value="${esc(v)}">${editFields[page]
          .map(([k, label]) => field(label, k, x[k], /price|capacity/i.test(k) ? 'number' : 'text'))
          .join('')}<button class="btn btn-primary">Save changes</button></form>`,
      )
    }
    case 'delete': {
      const x = state[page].find((y) => y.id === v)
      return dialog(
        'Delete ' + (x.name || x.number) + '?',
        `<p>This removes it for good. Past bookings and bills keep their copy of the details.</p><div class="flex">${btn('Delete permanently', 'delete-confirm', 'primary', v)}${btn('Keep it', 'close')}</div>`,
      )
    }
    case 'delete-confirm': {
      const r = await api('catalog/delete', { collection: page, id: v })
      modal.close()
      await refresh()
      return notice('Deleted', 'success', r.undo && { act: 'undo-delete', value: r.undo })
    }
    case 'undo-delete':
      await api('catalog/restore', { undo: v })
      $('#notice').textContent = ''
      await refresh()
      return notice('Restored', 'success')
    case 'older': {
      const key = v === 'bookings' ? 'checkIn' : 'createdAt'
      const before = state[v].reduce((m, x) => (x[key] && x[key] < m ? x[key] : m), v === 'bookings' ? state.since : 'z')
      const rows = await api('history', { kind: v, before })
      if (!rows.length) return notice('No older records')
      state[v].push(...rows)
      return render(page)
    }
    case 'receipt':
      return receipt(v)
    case 'print-now':
      return print()
    case 'staff-toggle': {
      const x = state.staff.find((y) => y.userId === v)
      await api('staff', { action: x.active === false ? 'activate' : 'deactivate', userId: v })
      return refresh()
    }
    case 'toggle': {
      const x = state[page].find((y) => y.id === v)
      await api('availability', {
        id: v,
        collection: page,
        available: ['rooms', 'tables'].includes(page) ? x.status !== 'available' : !x.available,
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
    case 'table-filter':
      tableFilter = v
      return render(page)
    case 'chat-cancel':
      review = null
      $('.chat-card')?.remove()
      return
    case 'chat-go':
      modal.close()
      return v === 'bookings' ? render('bookings') : siteAction('chat-go', v)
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
      // basket only exists on the guest site, where guest-order reviews come from.
      if (review.kind === 'guest-order') basket = {}
      notice('Confirmed · ' + review.id.slice(0, 8), 'success')
      // Guests see a confirmation page with the reference; staff go to the bookings list.
      if (guest() && ['room', 'dinner', 'both'].includes(review.kind)) {
        done = review
        return refresh('book')
      }
      return refresh(
        ['room', 'dinner', 'both'].includes(review.kind) && role() !== 'service' ? 'bookings' : page,
      )
    }
     default:
      return siteAction(k, v)
  }
}
async function submit(form) {
  const f = Object.fromEntries(new FormData(form))
  switch (form.id) {
    case 'auth':
      return signinSteps({ ...f, portal, register: portal === 'guest' && register })
    case 'auth-code':
      if (!pendingAuth) return authDialog()
      return signinSteps({ ...pendingAuth, code: f.code })
    case 'tf-setup':
      return twoFactorSetup(await api('twofactor', { action: 'setup', current: f.current }))
    case 'tf-enable': {
      const r = await api('twofactor', { action: 'enable', code: f.code })
      state.user.twoFactor = true
      render('settings')
      notice('Two-step sign-in is on. Your other devices were signed out.', 'success')
      return recoveryDialog(r.codes)
    }
    case 'tf-disable':
      await api('twofactor', { action: 'disable', ...f })
      state.user.twoFactor = false
      notice('Two-step sign-in is off', 'warning')
      return render('settings')
    case 'username': {
      const r = await api('account', { action: 'username', ...f })
      state.user.username = r.username
      notice('Username changed to ' + r.username, 'success')
      return render('settings')
    }
    case 'rename':
      await api('staff', { action: 'rename', ...f })
      modal.close()
      notice('Account renamed', 'success')
      return refresh()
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
    case 'password':
      await api('password', f)
      notice('Password changed', 'success')
      return render('settings')
    case 'edit': {
      // The field is not called "id": a control named id would shadow form.id.
      const { record, ...changes } = f
      await api('catalog/edit', { collection: page, id: record, ...changes })
      modal.close()
      return refresh()
    }
    case 'reset':
      await api('staff', { action: 'reset', ...f })
      modal.close()
      return notice('Password reset', 'success')
    default:
      if (typeof siteSubmit === 'function') return siteSubmit(form.id, f)
  }
}
// While an action runs its button is disabled and marked busy; a spinner appears only if it takes
// longer than 300 ms, so quick actions do not flicker.
async function run(button, fn) {
  if (button?.disabled) return
  let slow
  if (button) {
    button.disabled = true
    button.setAttribute('aria-busy', 'true')
    slow = setTimeout(() => button.classList.add('is-busy'), 300)
  }
  const box = (modal.open ? modal : app).querySelector('.error')
  if (box) box.textContent = ''
  try {
    await fn()
  } catch (e) {
    error(e)
  } finally {
    clearTimeout(slow)
    if (button) {
      button.disabled = false
      button.removeAttribute('aria-busy')
      button.classList.remove('is-busy')
    }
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
      return noMatches()
    }
    const selector =
      page === 'bookings' ? '.card .line' : '.menu-card,.table-card,.room-card,.records tbody tr'
    for (const el of app.querySelectorAll(selector))
      el.hidden = !el.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase())
  }
  if (e.target.id === 'lookup') noMatches()
  if (e.target.form?.id === 'search') {
    $('#results').innerHTML = ''
    $('#departure').hidden = $('#search').elements.kind.value === 'dinner'
    if (e.target.name === 'checkIn' && e.target.value)
      $('#search').elements.checkOut.value = add(e.target.value, 1)
  }
})
// When a search or status filter hides every row, say so instead of showing an empty table.
function noMatches() {
  const rows = [...app.querySelectorAll('.records tbody tr, .menu-card, .table-card, .room-card, .card .line')]
  let note = app.querySelector('.no-matches')
  const none = rows.length > 0 && rows.every((r) => r.hidden)
  if (none && !note) {
    note = Object.assign(document.createElement('p'), { className: 'no-matches muted', role: 'status', textContent: 'No records match your search. Clear the search or choose another status.' })
    ;(app.querySelector('.records') || app.querySelector('.filter-bar') || app).after(note)
  } else if (!none && note) note.remove()
}
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && state && !modal.open && !e.target.closest('input,select')) {
    e.preventDefault()
    chat()
  }
})

// These photo hosts allow cross-origin loading. Loading them with crossorigin="anonymous" sends and stores
// no cookies, so the page sets no third-party cookies. Other hosts may refuse it, so they load as before.
const noCookies = (url) => (/^https:\/\/(upload\.wikimedia\.org|images\.pexels\.com|images\.unsplash\.com)\//.test(url) ? ' crossorigin="anonymous"' : '')
// A photo that fails to load swaps once to its data-fallback (dish photos fall back to their category photo).
document.addEventListener(
  'error',
  (e) => {
    const i = e.target
    if (i.tagName !== 'IMG' || !i.dataset.fallback) return
    const next = i.dataset.fallback
    delete i.dataset.fallback // try the fallback once, so a failing fallback cannot loop
    i.src = next
  },
  true,
)
