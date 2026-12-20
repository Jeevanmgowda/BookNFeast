'use strict'
// Guest site at /: public rooms and menu, sign up, book, and see your own reservations.
let pub = { rooms: [], menu: [] },
  pending = 'home'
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
  state = null
  review = back = draftInput = null
  filters = {}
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
  const categories = [...new Set(pub.menu.map((m) => m.category))]
  return (
    `<section class="page-hero guest-banner"><div class="hero-content"><div class="hero-eyebrow">Hotel and restaurant</div><div class="hero-title">Book your stay, feast your way</div><div class="hero-text">Reserve a room, a dinner table, or both in one booking.</div><div class="hero-actions">${btn('Find availability', 'nav', 'accent', 'book')}</div></div></section>` +
    (state ? card('Your upcoming reservations', list(upcoming, stay)) : '') +
    card(
      'Rooms',
      pub.rooms.length
        ? `<div class="grid">${pub.rooms.map((r) => metric(esc(r.type), money(r.from), `per night · up to ${r.capacity} guests · ${r.rooms} room${r.rooms === 1 ? "" : "s"}`)).join('')}</div>`
        : '<p class="muted">Rooms will be listed here soon.</p>',
    ) +
    card(
      'Dining menu',
      categories.length
        ? categories
            .map(
              (c) =>
                `<details><summary>${esc(c)}</summary>${list(
                  pub.menu.filter((m) => m.category === c),
                  (m) => line(esc(m.name), money(m.price)),
                )}</details>`,
            )
            .join('')
        : '<p class="muted">The menu will be listed here soon.</p>',
    )
  )
}
function siteAction(k) {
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
