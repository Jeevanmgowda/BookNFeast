'use strict'
// Guest site at /: public rooms and menu, sign up, book, and see your own reservations.
let pub = { rooms: [], menu: [] },
  pending = 'home',
  dish = 'All',
  dishQuery = '',
  // Guest food basket: { menuId: qty }.
  basket = {},
  vegOnly = false,
  slide = 0,
  slideTimer
// Three hero slides; each CTA opens the matching booking mode.
const slides = [
  ['Welcome to BookNFeast', 'Book your stay, feast your way', 'Comfortable rooms and a dinner table, reserved together in one booking.', 'Book your stay', 'both', '/assets/butter-chicken.webp'],
  ['Dining', 'Every flavour tells a story', 'North and South Indian classics, fresh from our kitchen every evening.', 'Reserve a table', 'dinner', '/assets/fish-curry.webp'],
  ['Stay', 'Your perfect escape awaits', 'Quiet rooms from Standard to Presidential, with check-in handled at the desk.', 'Find a room', 'room', 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=70'],
]
const reducedMotion = () => document.documentElement.dataset.motion === 'reduced' || (document.documentElement.dataset.motion !== 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches)
function showSlide(n) {
  const hero = $('.landing-hero')
  if (!hero) return clearInterval(slideTimer)
  slide = (n + slides.length) % slides.length
  hero.querySelectorAll('.hero-slide').forEach((s, i) => {
    s.classList.toggle('active', i === slide)
    s.setAttribute('aria-hidden', String(i !== slide))
    s.querySelectorAll('a,button').forEach((b) => (b.tabIndex = i === slide ? 0 : -1))
  })
  hero.querySelectorAll('.hero-dots button').forEach((d, i) => d.setAttribute('aria-current', String(i === slide)))
}
function autoplay(on) {
  clearInterval(slideTimer)
  slideTimer = on && !reducedMotion() ? setInterval(() => showSlide(slide + 1), 7000) : null
  const pause = $('#hero-pause')
  if (pause) Object.assign(pause, { textContent: slideTimer ? 'Pause' : 'Play' }).setAttribute('aria-label', slideTimer ? 'Pause slideshow' : 'Play slideshow')
}
// Sample venue details for the college project demo. Replace with real ones before any real use.
const venue = {
  address: '12 Lakeview Road, Indiranagar, Bengaluru 560038',
  phone: '+91 80 0000 0000',
  hours: 'Restaurant open daily, 12 pm – 11 pm',
  chef: { name: 'Chef Arjun Rao', note: 'Our head chef cooks North and South Indian classics from family recipes, with a tandoor fired every evening.' },
  gallery: [
    ['/assets/butter-chicken.webp', 'Butter chicken'],
    ['/assets/fish-curry.webp', 'Fish curry'],
    ['/assets/aloo-paratha.webp', 'Aloo paratha'],
    ['/assets/mango-lassi.webp', 'Mango lassi'],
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
const allowed = () => (state ? ['home', 'book', 'bookings', 'order', 'settings'] : ['home'])
function shell() {
  $('#account').textContent = state ? 'Sign Out' : 'Sign In'
  $('#account').dataset.act = state ? 'logout' : 'signin'
  $('#who').textContent = state ? state.user.username : ''
  $('#settings-link').hidden = !state
  $('.site-header').classList.remove('open')
  $('#nav-toggle').setAttribute('aria-expanded', 'false')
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
  portal = 'guest'
  authDialog()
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
  entering(page)
  app.innerHTML = `<div class="stack"><div class="error" role="alert"></div>${{ home, book, bookings, order, settings }[page]()}</div>`
  window.scrollTo(0, 0)
  if (page === 'home') showSlide(slide), autoplay(true)
  else autoplay(false)
}
function home() {
  const upcoming = state ? state.bookings.filter((b) => ['confirmed', 'checked-in'].includes(b.status)) : []
  const today = todayIST()
  return (
    `<section class="landing-hero" aria-roledescription="carousel" aria-label="Highlights">${slides
      .map(
        ([eyebrow, title, text, cta, kind, img], i) =>
          `<div class="hero-slide" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${slides.length}"><img src="${img}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} referrerpolicy="no-referrer"><div class="landing-hero-text"><p class="hero-eyebrow">${eyebrow}</p>${i ? '<h2>' : '<h1>'}${title}${i ? '</h2>' : '</h1>'}<p>${text}</p><div class="flex">${btn(cta, 'hero-book', 'primary', kind)}${i ? '' : '<button type="button" class="hero-link" data-act="jump" data-value="dining">Explore our menu →</button>'}</div></div></div>`,
      )
      .join('')}
    <div class="hero-controls"><button type="button" class="hero-arrow" data-act="slide" data-value="-1" aria-label="Previous slide">‹</button><div class="hero-dots">${slides.map((_, i) => `<button type="button" data-act="slide-to" data-value="${i}" aria-label="Show slide ${i + 1}"></button>`).join('')}</div><button type="button" class="hero-arrow" data-act="slide" data-value="1" aria-label="Next slide">›</button><button type="button" class="hero-pause" id="hero-pause" data-act="slide-pause">Pause</button></div>
</section>
    <form id="quick" class="quick-book" aria-label="Quick booking">
      ${select('Reservation', 'kind', [['both', 'Room + dinner'], ['room', 'Room only'], ['dinner', 'Dinner only']], filters.kind || 'both')}
      ${field('Date', 'checkIn', filters.checkIn || today, 'date', `min="${today}"`)}
      ${field('Guests', 'party', filters.party || 2, 'number', 'min="1" max="100"')}
      <button class="btn btn-primary">Check availability</button></form>` +
    (state ? card('Your upcoming reservations', list(upcoming, stay)) : '') +
    `<section class="landing-facts" aria-label="At a glance">${[
      [pub.rooms.reduce((n, r) => n + r.rooms, 0), 'rooms'],
      [pub.menu.length, 'dishes'],
      ['1', 'booking for both'],
    ]
      .map(([n, t]) => `<div><strong>${esc(n)}</strong><span>${esc(t)}</span></div>`)
      .join('')}</section>` +
    section('Stay', 'Rooms', rooms(), 'rooms') +
    section('Dine', 'Our menu', menu(), 'dining') +
    `<section class="landing-chef"><img src="/assets/butter-chicken.webp" alt="Butter chicken from our kitchen" loading="lazy"><div><p class="hero-eyebrow">The kitchen</p><h2>${esc(venue.chef.name)}</h2><p>${esc(venue.chef.note)}</p></div></section>` +
    section('Gallery', 'From our kitchen', `<div class="landing-gallery">${venue.gallery.map(([src, alt]) => `<figure><img src="${src}" alt="${esc(alt)}" loading="lazy"><figcaption>${esc(alt)}</figcaption></figure>`).join('')}</div>`) +
    section('Guests say', 'Reviews', `<div class="landing-reviews">${venue.reviews.map(([who, text]) => `<blockquote><p>“${esc(text)}”</p><cite>${esc(who)}</cite></blockquote>`).join('')}</div>`) +
    section('Visit', 'Find us', `<div class="landing-visit"><div class="map-card" aria-hidden="true"><span class="map-pin"></span></div><div><p><strong>${esc(venue.address)}</strong></p><p>${esc(venue.phone)}</p><p>${esc(venue.hours)}</p><a class="btn btn-secondary btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.address)}">Open in Maps</a></div></div>`) +
    section('Questions', 'FAQ', venue.faq.map(([q, a]) => `<details class="faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join(''), 'faq')
  )
}
const section = (eyebrow, title, body, id = '') => `<section class="landing-section"${id ? ` id="${id}"` : ''}><p class="hero-eyebrow">${eyebrow}</p><h2>${title}</h2>${body}</section>`
const vegMark = (m) => (m.veg == null ? '' : `<span class="veg-mark ${m.veg ? 'veg' : 'non-veg'}" title="${m.veg ? 'Vegetarian' : 'Non-vegetarian'}"><span class="sr-only">${m.veg ? 'Vegetarian' : 'Non-vegetarian'}</span></span>`)
function rooms() {
  if (!pub.rooms.length) return '<p class="muted">Rooms will be listed here soon.</p>'
  return `<div class="landing-rooms">${pub.rooms
    .map(
      (r) => `<article class="landing-room"><img src="${roomImage(r)}" alt="${esc(r.type)} room" loading="lazy" referrerpolicy="no-referrer"><h3>${esc(r.type)}</h3><p class="price">${money(r.from)} <small>per night</small></p>
      <p class="muted">Up to ${r.capacity} guests · ${r.rooms} room${r.rooms === 1 ? '' : 's'}</p><div class="flex">${btn('Book ' + esc(r.type), 'quick-room', 'secondary btn-sm', r.type)}${btn('Details', 'room-info', 'mini', r.type)}</div></article>`,
    )
    .join('')}</div>`
}
function menu() {
  const categories = ['All', ...new Set(pub.menu.map((m) => m.category))]
  if (categories.length === 1) return '<p class="muted">The menu will be listed here soon.</p>'
  return `<div class="menu-tools"><label class="menu-search"><span class="sr-only">Search the menu</span><input id="dish-search" type="search" placeholder="Search dishes" value="${esc(dishQuery)}" autocomplete="off"></label>${pub.menu.some((m) => m.veg === true) ? `<button type="button" class="chip" data-act="veg-only" aria-pressed="${vegOnly}">${vegMark({ veg: true })}Veg only</button>` : ''}<div class="chips" role="group" aria-label="Menu categories">${categories
    .map((c) => `<button type="button" class="chip" data-act="dish" data-value="${esc(c)}" aria-pressed="${c === dish}">${esc(c)}</button>`)
    .join('')}</div></div><div class="landing-menu" id="menu-grid">${dishes()}</div>`
}
function dishes() {
  const q = dishQuery.trim().toLowerCase()
  const shown = pub.menu.filter((m) => (dish === 'All' || m.category === dish) && (!vegOnly || m.veg === true) && (!q || (m.name + ' ' + m.description).toLowerCase().includes(q)))
  if (!shown.length) return '<p class="muted">No dishes match. Try another word or category.</p>'
  return shown
    .map((m) => {
      const { primary, fallback } = menuImage(m)
      return `<button type="button" class="landing-dish" data-act="dish-info" data-value="${esc(m.name)}"><img class="dish-photo" src="${thumb(primary)}" data-fallback="${thumb(fallback)}" alt="" loading="lazy" decoding="async"${noCookies(primary)}><div><h3>${vegMark(m)}${esc(m.name)}</h3><small class="muted">${esc(m.category)}</small></div><strong>${money(m.price)}</strong></button>`
    })
    .join('')
}
// Where a guest can order: their room while checked in, or today's dinner table.
const servePoints = () =>
  state.bookings.filter((b) => (b.status === 'checked-in' && b.roomId) || (b.tableId && b.checkIn === state.today && b.status === 'confirmed'))
function order() {
  const points = servePoints()
  const mine = (state.orders || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const history = card(
    'Your food orders',
    list(mine, (o) =>
      line(
        `<b>${servedTo(o)} · ${money(o.total)}</b><small>${o.items.map((i) => esc(i.name) + ' × ' + i.qty).join(', ')}</small>`,
        tag(o.status === 'completed' ? 'Served · paid' : 'Being prepared') + btn(o.status === 'completed' ? 'Receipt' : 'View', 'receipt', 'mini', o.id),
      ),
    ),
  )
  if (!points.length)
    return (
      card(
        'Order food',
        '<p>Ordering opens when you check in, or on the day of your dinner booking.</p>' +
          `<div class="flex">${btn('Book a stay or table', 'nav', 'primary', 'book')}${btn('See the menu', 'jump', '', 'dining')}</div>`,
      ) + history
    )
  const chosen = Object.entries(basket).filter(([, q]) => q > 0)
  const dish = (id) => state.menuItems.find((m) => m.id === id)
  const subtotal = chosen.reduce((n, [id, q]) => n + (dish(id)?.price || 0) * q, 0)
  const cats = [...new Set(state.menuItems.map((m) => m.category))]
  return (
    card(
      'Order food',
      `${select(
        'Deliver to',
        'bookingId',
        points.map((b) => [b.id, b.status === 'checked-in' ? 'Room ' + b.roomNumber + ' · room service' : 'Table ' + b.tableNumber + ' at ' + b.time + ' today']),
      )}` +
        cats
          .map(
            (c) =>
              `<h3 class="order-cat">${esc(c)}</h3>` +
              state.menuItems
                .filter((m) => m.category === c)
                .map((m) => {
                  const q = basket[m.id] || 0
                  return `<div class="order-row"><img class="dish-photo" src="${thumb(menuImage(m).primary)}" data-fallback="${thumb(menuImage(m).fallback)}" alt="" loading="lazy" decoding="async"${noCookies(menuImage(m).primary)}><div><b>${vegMark(m)}${esc(m.name)}</b><small class="muted">${money(m.price)}</small></div><div class="qty">${q ? btn('−', 'basket', 'mini', m.id + ':-1') + `<output aria-label="Quantity of ${esc(m.name)}">${q}</output>` : ''}${btn(q ? '+' : 'Add', 'basket', 'mini', m.id + ':1')}</div></div>`
                })
                .join(''),
          )
          .join(''),
    ) +
    (chosen.length
      ? `<div class="order-bar"><span>${((n) => n + (n === 1 ? ' item' : ' items'))(chosen.reduce((n, [, q]) => n + q, 0))} · ${money(subtotal)} + GST</span>${btn('Review order', 'guest-order', 'primary')}</div>`
      : '') +
    history
  )
}
function jump(id) {
  if (page !== 'home') render('home')
  $('.site-header').classList.remove('open')
  $('#nav-toggle')?.setAttribute('aria-expanded', 'false')
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' })
}
function siteSubmit(id, f) {
  if (id !== 'quick') return
  filters = { ...filters, ...f, checkOut: add(f.checkIn, 1) }
  render('book')
}
function siteAction(k, v) {
  if (k === 'dish') {
    dish = v
    $('#dining .chips').querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.value === v)))
    $('#menu-grid').innerHTML = dishes()
    return
  }
  if (k === 'jump') return jump(v)
  if (k === 'basket') {
    const [id, d] = v.split(':')
    basket[id] = Math.min(20, Math.max(0, (basket[id] || 0) + Number(d)))
    const y = window.scrollY
    draw()
    return window.scrollTo(0, y)
  }
  if (k === 'guest-order')
    return draft({ kind: 'guest-order', bookingId: $('[name=bookingId]').value, items: Object.entries(basket).filter(([, q]) => q > 0).map(([menuId, qty]) => ({ menuId, qty })) })
  if (k === 'order-dish') {
    // From the dish popup: add one and open the order page.
    const m = state.menuItems.find((x) => x.name === v)
    if (m) basket[m.id] = (basket[m.id] || 0) + 1
    return render('order')
  }
  if (k === 'veg-only' || (k === 'chat-go' && v === 'veg')) {
    vegOnly = k === 'veg-only' ? !vegOnly : true
    if (k === 'chat-go') jump('dining')
    $('[data-act=veg-only]')?.setAttribute('aria-pressed', String(vegOnly))
    $('#menu-grid').innerHTML = dishes()
    return
  }
  if (k === 'chat-go') return jump(v)
  if (k === 'menu-toggle') {
    const open = $('.site-header').classList.toggle('open')
    return $('#nav-toggle').setAttribute('aria-expanded', String(open))
  }
  if (k === 'slide') return showSlide(slide + Number(v)), autoplay(false)
  if (k === 'slide-to') return showSlide(Number(v)), autoplay(false)
  if (k === 'slide-pause') return autoplay(!slideTimer)
  if (k === 'hero-book') {
    filters = { ...filters, kind: v }
    return render('book')
  }
  if (k === 'room-info') {
    const r = pub.rooms.find((x) => x.type === v)
    return dialog(
      r.type + ' room',
      `<img class="detail-photo" src="${roomImage(r)}" alt="${esc(r.type)} room" referrerpolicy="no-referrer">${line('From', money(r.from) + ' per night')}${line('Guests', 'Up to ' + r.capacity)}${line('Rooms of this type', String(r.rooms))}${r.amenities ? line('Amenities', esc(r.amenities)) : ''}<small>Prices and availability are checked live when you search.</small><div class="flex">${btn('Check availability', 'quick-room', 'primary', r.type)}${btn('Close', 'close')}</div>`,
    )
  }
  if (k === 'dish-info') {
    const m = pub.menu.find((x) => x.name === v)
    const { primary, fallback } = menuImage(m)
    return dialog(
      m.name,
      `<img class="detail-photo dish-photo" src="${primary}" data-fallback="${fallback}" alt="${esc(m.name)}"${noCookies(primary)}>${m.description ? `<p>${esc(m.description)}</p>` : ''}${line('Category', esc(m.category))}${line('Price', money(m.price))}${m.veg == null ? '' : line('Diet', vegMark(m) + (m.veg ? 'Vegetarian' : 'Non-vegetarian'))}<div class="flex">${state && servePoints().length ? btn('Add to my order', 'order-dish', 'primary', m.name) : btn('Reserve a table', 'hero-book', 'primary', 'dinner')}${btn('Close', 'close')}</div>`,
    )
  }
  if (k === 'quick-room') {
    filters = { ...filters, kind: 'room', checkOut: add(filters.checkIn || todayIST(), 1) }
    return render('book')
  }
  if (k === 'ask-feast') return state ? chat() : login()
}
document.addEventListener('input', (e) => {
  if (e.target.id !== 'dish-search') return
  dishQuery = e.target.value
  $('#menu-grid').innerHTML = dishes()
})
document.addEventListener('keydown', (e) => {
  if (!e.target.closest?.('.landing-hero') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
  showSlide(slide + (e.key === 'ArrowLeft' ? -1 : 1))
  autoplay(false)
})
// Closing the review without confirming returns the progress bar to Select.
modal.addEventListener('close', () => page === 'book' && $('#reservation') && setStep(2))
addEventListener('scroll', () => $('.site-header').classList.toggle('scrolled', scrollY > 8), { passive: true })
// Rooms/menu and the session load together, so the page draws one round trip sooner.
Promise.all([
  api('public').then((p) => (pub = p)).catch(() => notice('Could not load rooms and menu. Try reloading.', 'error')),
  api('session').then((s) => (state = s.user?.role === 'guest' ? s : null)).catch(() => (state = null)),
]).finally(() => render('home'))
