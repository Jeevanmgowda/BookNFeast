'use strict'
// Appearance panel (floating button, bottom left) and the light/dark toggle in the header.
// Preferences live in themes.js; this file only draws controls for them.
;(function () {
  const t = window.bnfTheme
  if (!t) return
  const icon = (d, size = 20) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const icons = {
    palette: '<path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.9 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="14.5" cy="7" r="1"/><circle cx="17" cy="11" r="1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    system: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
  }
  // Light-mode swatches for the previews: primary, background, highlight, heading.
  const swatch = {
    'tandoori-sunset': ['#B64A2B', '#FFF9F1', '#E9AC45', '#2D1B16'],
    'royal-saffron': ['#9A3412', '#FFFBEB', '#D4A017', '#451A03'],
    'olive-garden': ['#405A3D', '#F7F8F2', '#C69A54', '#202D20'],
    'ocean-blue': ['#2563EB', '#F5F9FF', '#14B8A6', '#0F172A'],
    rosewood: ['#9F3653', '#FFF7F8', '#D8A267', '#401D29'],
    'mocha-latte': ['#795548', '#FAF6F1', '#D5A870', '#3E2723'],
    'midnight-luxury': ['#E2B96A', '#111214', '#F4D69B', '#F8F4EB'],
    amethyst: ['#6D4AC7', '#FAF8FF', '#D4A373', '#271D3F'],
  }
  const radios = (name, items) =>
    `<div class="choice" role="radiogroup">${items
      .map(([value, label, svg]) => `<label><input type="radio" name="${name}" value="${value}">${svg ? icon(icons[svg], 16) : ''}<span>${label}</span></label>`)
      .join('')}</div>`

  const fab = document.createElement('button')
  fab.type = 'button'
  fab.className = 'appearance-fab'
  fab.title = 'Customize appearance'
  fab.setAttribute('aria-label', 'Customize appearance')
  fab.setAttribute('aria-expanded', 'false')
  fab.setAttribute('aria-controls', 'appearance')
  fab.innerHTML = icon(icons.palette, 22) + '<span class="fab-dot" aria-hidden="true"></span>'

  const panel = document.createElement('section')
  panel.id = 'appearance'
  panel.className = 'appearance'
  panel.hidden = true
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-labelledby', 'appearance-title')
  panel.innerHTML = `<header><h2 id="appearance-title">Appearance</h2><button type="button" class="appearance-close" aria-label="Close appearance">${icon(icons.close, 18)}</button></header>
  <form class="appearance-body">
    <fieldset><legend>Mode</legend>${radios('mode', [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'System', 'system']])}</fieldset>
    <fieldset><legend>Colour theme</legend><div class="theme-list">${Object.entries(t.themes)
      .map(
        ([k, name]) => `<label class="theme-option"><input type="radio" name="theme" value="${k}">
        <span class="theme-preview" aria-hidden="true" style="--p:${swatch[k][0]};--b:${swatch[k][1]};--a:${swatch[k][2]};--h:${swatch[k][3]}"><i></i><b></b><em></em></span>
        <span class="theme-name">${name}</span><span class="theme-check">${icon(icons.check, 16)}</span></label>`,
      )
      .join('')}</div></fieldset>
    <label class="appearance-row">Typography<select name="fontStyle"><option value="elegant">Elegant · Playfair Display</option><option value="modern">Modern · Sora</option><option value="classic">Classic · Georgia</option></select></label>
    <fieldset><legend>Text size</legend>${radios('fontSize', [['compact', 'Small'], ['normal', 'Default'], ['large', 'Large']])}</fieldset>
    <label class="switch"><span>Reduced motion</span><input type="checkbox" role="switch" name="motion"></label>
    <label class="switch"><span>Improved contrast</span><input type="checkbox" role="switch" name="contrast"></label>
    <button type="button" class="btn btn-secondary appearance-reset">Reset to default</button>
  </form>`
  const form = panel.querySelector('form')

  function sync(p) {
    for (const name of ['mode', 'theme', 'fontSize']) form.querySelector(`[name=${name}][value="${p[name]}"]`).checked = true
    form.fontStyle.value = p.fontStyle
    form.motion.checked = p.motion === 'reduced'
    form.contrast.checked = p.contrast === 'high'
    fab.style.setProperty('--dot', swatch[p.theme][0])
    const isDark = document.documentElement.dataset.mode === 'dark'
    for (const b of document.querySelectorAll('[data-mode-toggle]')) {
      b.innerHTML = icon(isDark ? icons.sun : icons.moon, 18)
      b.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode')
      b.title = b.getAttribute('aria-label')
    }
  }
  form.addEventListener('change', (e) => {
    const { name, value, checked } = e.target
    if (name === 'motion') t.set({ motion: checked ? 'reduced' : 'system' })
    else if (name === 'contrast') t.set({ contrast: checked ? 'high' : 'normal' })
    else t.set({ [name]: value })
  })
  panel.querySelector('.appearance-reset').addEventListener('click', () => t.reset())

  function open(show) {
    panel.hidden = !show
    fab.setAttribute('aria-expanded', String(show))
    if (show) (form.querySelector('input:checked') || form.querySelector('input')).focus()
    else fab.focus()
  }
  fab.addEventListener('click', () => open(panel.hidden))
  panel.querySelector('.appearance-close').addEventListener('click', () => open(false))
  document.addEventListener('keydown', (e) => e.key === 'Escape' && !panel.hidden && open(false))
  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !fab.contains(e.target)) {
      panel.hidden = true
      fab.setAttribute('aria-expanded', 'false')
    }
  })
  // Header toggle: flips between light and dark, leaving System behind.
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-mode-toggle]')) return
    t.set({ mode: document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark' })
  })
  document.body.append(fab, panel)
  t.onChange(sync)
  sync(t.get())
})()
