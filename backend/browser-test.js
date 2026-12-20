const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
module.exports = async (root, practice = false) => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true })
  try {
    const p = await browser.newPage({ viewport: { width: 1360, height: 860 } })
    p.setDefaultTimeout(5000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const see = (t) => p.getByText(t, { exact: true }).first().waitFor()
    if (practice) {
      await p.route('**/api/capabilities', route => route.fulfill({json:{database:false}}))
      p.on('request', r => { if(r.url().includes('/api/demo/')) errors.push('Unexpected server demo') })
    }
    await p.goto(root, { waitUntil: 'domcontentloaded' })
    await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'bnf-login.png') })
    await p.locator('summary').waitFor()
    if (!await p.locator('details.demo-options[open]').count()) await p.locator('summary').click()
    await click('Manager')
    await p.locator('#page-title').waitFor()
    await see('Room Occupancy')
    await p.waitForFunction(() => window.Chart?.getChart('revenue-chart'))
    await p.waitForTimeout(900)
    await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'bnf-dashboard.png') })
    await p.locator('#nav-home').click()
    await see('Today at a glance')
    await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'bnf-home.png') })
    await click('Open Dashboard')
    await click('View Reports')
    await p.locator('.bar').first().click()
    await see('Hotel checkouts')
    await click('Close')
    await see('Seven-day outlook')
    await see('Kitchen demand')
    await p.keyboard.press('/')
    await click('Weekly revenue')
    await see('Open Reports')
    await click('Close')
    for (const [id, item] of Object.entries({
      rooms: '.room-card',
      menu: '.menu-card',
      tables: '.table-card',
      staff: '.records tbody tr',
      guests: '.records tbody tr',
      bookings: '.records tbody tr',
    })) {
      await p.locator('#nav-' + id).click()
      await p.locator(item).first().waitFor()
    }
    await p.locator('#nav-orders').click()
    await click('Add dish')
    await click('Review order')
    await click('Approve & confirm')
    await click('Settle bill')
    await click('Approve & confirm')
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
    await click('Sign Out')
    await p.locator('summary').waitFor()
    if (!await p.locator('details.demo-options[open]').count()) await p.locator('summary').click()
    await click('Guest')
    await p.setViewportSize({ width: 390, height: 844 })
    await click('Find availability')
    await p.locator('[name=kind]').selectOption('room')
    await click('Check availability')
    await click('Review reservation')
    await click('Approve & confirm')
    await see('Upcoming and current')
    await p.reload()
    await p.locator('#page-title').waitFor()
    await see('Plan your visit')
    await click('Toggle Sidebar')
    await p.locator('#nav-bookings').click()
    await see('Upcoming and current')
    await p.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().right <= 1)
    await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'bnf-mobile.png') })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    console.log('PASS desktop dashboard, chat, mobile guest booking', require('os').tmpdir())
  } finally {
    await browser.close()
  }
}
