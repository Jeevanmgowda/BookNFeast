'use strict'
// Guest site at /: public rooms and menu, sign up, book, and see your own reservations.
let pub = { rooms: [], menu: [] },
  pending = 'home',
  dish = 'All'
// Sample venue details for the college project demo. Replace with real ones before any real use.
const venue = {
  address: '12 Lakeview Road, Indiranagar, Bengaluru 560038',
  phone: '+91 80 0000 0000',
  hours: 'Restaurant open daily, 12 pm – 11 pm',
  chef: { name: 'Chef Arjun Rao', note: 'Our head chef cooks North and South Indian classics from family recipes, with a tandoor fired every evening.' },
  gallery: [
    ['/assets/butter-chicken.webp', 'Butter chicken'],
    ['/assets/fish-curry.jpg', 'Fish curry'],
    ['/assets/aloo-paratha.jpg', 'Aloo paratha'],
    ['/assets/mango-lassi.jpg', 'Mango lassi'],
  ],
  reviews: [
    ['Priya S.', 'Booked a Deluxe room and dinner in one go. The table was ready when we came down.'],
    ['Rahul M.', 'The butter chicken is the reason we came back. Quiet rooms, quick check-in.'],
    ['Ananya K.', 'Easy to change our dinner time from the site. Staff knew about it already.'],
  ],
  faq: [
    ['Can I book a room and dinner together?', 'Yes. Choose "Room + dinner" and we hold a table on your arrival day.'],
    ['When are dinner seatings?', 'Seatings last one hour. Pick any free slot when you book; times are in IST.'],
    ['How do I cancel?', 'Open My reservations, choose the booking and cancel it. Nothing is charged online.'],
    ['Do I need an account?', 'Yes, a free guest account, so you can see and change your reservations later.'],
  ],
}
const allowed = () => (state ? ['home', 'book', 'bookings'] : ['home'])
function shell() {
  $('#account').textContent = state ? 'Sign Out' : 'Sign In'
  $('#account').dataset.act = state ? 'logout' : 'signin'
  $('#who').textContent = state ? state.user.username : ''
  $('#password-link').hidden = !state
  document.querySelectorAll('.site-nav [data-value]').forEach((a) => a.classList.toggle('active', a.dataset.value === page))
}
function login() {
  modal.close()
  const wasSignedIn = !!state
  state = null
  review = back = draftInput = null
  // Keep what a signed-out visitor typed in the booking box, so it is there after sign-in.
  if (wasSignedIn) filters = {}
  choices = {}
  if (page !== 'home') render('home')
  shell()
  const title = register ? 'Create a guest account' : 'Guest Sign In'
  modal.innerHTML = `<div class="modal-header"><h2 class="modal-title" id="modal-title">${title}</h2><button aria-label="Close" class="modal-close" data-act="close">✕</button></div>
  <div class="modal-body"><div class="error" role="alert"></div>
  <form id="auth">
    <div class="form-group"><label for="guest-user">Username</label><input id="guest-user" name="username" required autocomplete="username" placeholder="${register ? 'Choose a username' : 'Your username'}"></div>
    <div class="form-group"><label for="guest-pass">Password</label><input id="guest-pass" type="password" name="password" required autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="${register ? 'At least 10 characters' : '••••••••'}"></div>
  </form>
  <small>${register ? 'Already registered?' : 'New here?'} <button class="text-link" data-act="register">${register ? 'Sign In' : 'Create guest account'}</button></small></div>
  <div class="modal-footer"><button class="btn btn-secondary" type="reset" form="auth">Clear</button><button class="btn btn-primary" type="submit" form="auth">${register ? 'Sign Up' : 'Sign In'}</button></div>`
  modal.showModal()
}
async function signin(data) {
  await api('login', data)
  state = await api('state')
  if (!guest()) return location.assign('/admin/')
  render(pending)
}
function render(next) {
  modal.close()
  if (!allowed().includes(next)) {
    pending = next
    page = 'home'
    if (state || next === 'home') return render('home')
    draw()
    return login()
  }
  page = next
  draw()
}
function draw() {
  shell()
  app.innerHTML = `<div class="stack"><div class="error" role="alert"></div>${{ home, book, bookings }[page]()}</div>`
  window.scrollTo(0, 0)
}
function home() {
  const upcoming = state ? state.bookings.filter((b) => ['confirmed', 'checked-in'].includes(b.status)) : []
  const today = new Date().toISOString().slice(0, 10)
  return (
    `<section class="landing-hero"><div class="landing-hero-text"><p class="hero-eyebrow">Hotel and restaurant · Bengaluru</p>
    <h1>Book your stay, feast your way</h1><p>Reserve a room, a dinner table, or both in one booking.</p></div>
    <form id="quick" class="quick-book" aria-label="Quick booking">
      ${select('Reservation', 'kind', [['both', 'Room + dinner'], ['room', 'Room only'], ['dinner', 'Dinner only']], filters.kind || 'both')}
      ${field('Date', 'checkIn', filters.checkIn || today, 'date', `min="${today}"`)}
      ${field('Guests', 'party', filters.party || 2, 'number', 'min="1" max="100"')}
      <button class="btn btn-primary">Check availability</button></form></section>` +
    (state ? card('Your upcoming reservations', list(upcoming, stay)) : '') +
    `<section class="landing-facts" aria-label="At a glance">${[
      [pub.rooms.reduce((n, r) => n + r.rooms, 0), 'rooms'],
      [pub.menu.length, 'dishes'],
      ['1', 'booking for both'],
    ]
      .map(([n, t]) => `<div><strong>${esc(n)}</strong><span>${esc(t)}</span></div>`)
      .join('')}</section>` +
    section('Stay', 'Rooms', rooms()) +
    section('Dine', 'Our menu', menu()) +
    `<section class="landing-chef"><img src="/assets/butter-chicken.webp" alt="Butter chicken from our kitchen" loading="lazy"><div><p class="hero-eyebrow">The kitchen</p><h2>${esc(venue.chef.name)}</h2><p>${esc(venue.chef.note)}</p></div></section>` +
    section('Gallery', 'From our kitchen', `<div class="landing-gallery">${venue.gallery.map(([src, alt]) => `<figure><img src="${src}" alt="${esc(alt)}" loading="lazy"><figcaption>${esc(alt)}</figcaption></figure>`).join('')}</div>`) +
    section('Guests say', 'Reviews', `<div class="landing-reviews">${venue.reviews.map(([who, text]) => `<blockquote><p>“${esc(text)}”</p><cite>${esc(who)}</cite></blockquote>`).join('')}</div>`) +
    section('Visit', 'Find us', `<div class="landing-visit"><div class="map-card" aria-hidden="true"><span class="map-pin"></span></div><div><p><strong>${esc(venue.address)}</strong></p><p>${esc(venue.phone)}</p><p>${esc(venue.hours)}</p><a class="btn btn-secondary btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.address)}">Open in Maps</a></div></div>`) +
    section('Questions', 'FAQ', venue.faq.map(([q, a]) => `<details class="faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join(''))
  )
}
const section = (eyebrow, title, body) => `<section class="landing-section"><p class="hero-eyebrow">${eyebrow}</p><h2>${title}</h2>${body}</section>`
function rooms() {
  if (!pub.rooms.length) return '<p class="muted">Rooms will be listed here soon.</p>'
  return `<div class="landing-rooms">${pub.rooms
    .map(
      (r) => `<article class="landing-room"><img src="${roomImage(r)}" alt="${esc(r.type)} room" loading="lazy" referrerpolicy="no-referrer"><h3>${esc(r.type)}</h3><p class="price">${money(r.from)} <small>per night</small></p>
      <p class="muted">Up to ${r.capacity} guests · ${r.rooms} room${r.rooms === 1 ? '' : 's'}</p>${btn('Book ' + esc(r.type), 'quick-room', 'secondary btn-sm', r.type)}</article>`,
    )
    .join('')}</div>`
}
function menu() {
  const categories = ['All', ...new Set(pub.menu.map((m) => m.category))]
  if (categories.length === 1) return '<p class="muted">The menu will be listed here soon.</p>'
  const shown = pub.menu.filter((m) => dish === 'All' || m.category === dish)
  return `<div class="chips" role="group" aria-label="Menu categories">${categories
    .map((c) => `<button type="button" class="chip" data-act="dish" data-value="${esc(c)}" aria-pressed="${c === dish}">${esc(c)}</button>`)
    .join('')}</div><div class="landing-menu" id="menu-grid">${shown
    .map((m) => {
      const { primary, fallback } = menuImage(m)
      return `<article class="landing-dish"><span class="dish-photo" style="background-image:url('${primary}'), url('${fallback}')"></span><div><h3>${esc(m.name)}</h3><small class="muted">${esc(m.category)}</small></div><strong>${money(m.price)}</strong></article>`
    })
    .join('')}</div>`
}
function siteSubmit(id, f) {
  if (id !== 'quick') return
  filters = { ...filters, ...f, checkOut: add(f.checkIn, 1) }
  render('book')
}
function siteAction(k, v) {
  if (k === 'dish') {
    dish = v
    const grid = $('#menu-grid').closest('.landing-section')
    grid.innerHTML = '<p class="hero-eyebrow">Dine</p><h2>Our menu</h2>' + menu()
    return grid.querySelector(`[data-value="${CSS.escape(v)}"]`).focus()
  }
  if (k === 'quick-room') {
    filters = { ...filters, kind: 'room', checkOut: add(filters.checkIn || new Date().toISOString().slice(0, 10), 1) }
    return render('book')
  }
  if (k === 'ask-feast') return state ? chat() : login()
  if (k === 'register') {
    register = !register
    return login()
  }
}
api('public')
  .then((p) => (pub = p))
  .catch(() => notice('Could not load rooms and menu. Try reloading.'))
  .then(() => api('state'))
  .then((s) => (state = s.user.role === 'guest' ? s : null))
  .catch(() => (state = null))
  .finally(() => render('home'))
