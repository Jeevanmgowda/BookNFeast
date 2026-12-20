'use strict'
// Appearance preferences. Loaded in <head> without defer, so the saved theme is applied before the page draws.
;(function () {
  const root = document.documentElement
  // The guest page preloads the web fonts; adding the stylesheet from a script keeps it from blocking the first paint.
  const fonts = document.querySelector('link[rel=preload][as=style][href^="https://fonts.googleapis.com/"]')
  if (fonts) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: fonts.href }))
  const site = root.dataset.site === 'staff' ? 'staff' : 'guest'
  const key = `booknfeast-${site}-preferences-v1`
  const themes = {
    'tandoori-sunset': 'Tandoori Sunset',
    'royal-saffron': 'Royal Saffron',
    'olive-garden': 'Olive Garden',
    'ocean-blue': 'Ocean Blue',
    rosewood: 'Rosewood',
    'mocha-latte': 'Mocha Latte',
    'midnight-luxury': 'Midnight Luxury',
    amethyst: 'Amethyst',
  }
  const options = {
    mode: ['light', 'dark', 'system'],
    fontStyle: ['elegant', 'modern', 'classic'],
    fontSize: ['compact', 'normal', 'large'],
    motion: ['system', 'full', 'reduced'],
    contrast: ['normal', 'high'],
  }
  const defaults = {
    theme: site === 'staff' ? 'ocean-blue' : 'tandoori-sunset',
    mode: 'system',
    fontStyle: site === 'staff' ? 'modern' : 'elegant',
    fontSize: 'normal',
    motion: 'system',
    contrast: 'normal',
  }
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const listeners = []
  // Keep only known values, so a stale or edited entry can't break the page.
  function clean(saved) {
    const p = { ...defaults }
    if (saved && themes[saved.theme]) p.theme = saved.theme
    for (const k in options) if (saved && options[k].includes(saved[k])) p[k] = saved[k]
    return p
  }
  function load() {
    try {
      return clean(JSON.parse(localStorage.getItem(key)))
    } catch {
      return clean()
    }
  }
  let prefs = load()
  function apply(fade) {
    if (fade && prefs.motion !== 'reduced') {
      root.classList.add('theme-switching')
      setTimeout(() => root.classList.remove('theme-switching'), 350)
    }
    Object.assign(root.dataset, {
      theme: prefs.theme,
      mode: prefs.mode === 'system' ? (dark.matches ? 'dark' : 'light') : prefs.mode,
      font: prefs.fontStyle,
      size: prefs.fontSize,
      motion: prefs.motion === 'system' ? (still.matches ? 'reduced' : 'full') : prefs.motion,
      contrast: prefs.contrast,
    })
    for (const fn of listeners) fn({ ...prefs })
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(prefs))
    } catch {}
  }
  apply(false)
  dark.addEventListener('change', () => prefs.mode === 'system' && apply(true))
  still.addEventListener('change', () => prefs.motion === 'system' && apply(false))
  addEventListener('storage', (e) => {
    if (e.key === key) {
      prefs = load()
      apply(true)
    }
  })
  window.bnfTheme = {
    themes,
    options,
    defaults,
    get: () => ({ ...prefs }),
    set(change) {
      prefs = clean({ ...prefs, ...change })
      save()
      apply(true)
    },
    reset() {
      prefs = clean()
      try {
        localStorage.removeItem(key)
      } catch {}
      apply(true)
    },
    onChange: (fn) => listeners.push(fn),
  }
})()
