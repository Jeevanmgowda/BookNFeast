const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('path')
const os = require('os')
const shot = (p, name) => p.screenshot({ path: path.join(os.tmpdir(), 'bnf-' + name + '.png') })
async function session(root, fn) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true })
  try {
    const p = await browser.newPage({ viewport: { width: 1360, height: 860 } })
    p.setDefaultTimeout(5000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => m.type() === 'error' && /Content Security Policy/i.test(m.text()) && errors.push(m.text()))
    const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const see = (t) => p.getByText(t, { exact: true }).first().waitFor()
    const signIn = async (username, password) => {
      await p.locator('[name=username]').fill(username)
      await p.locator('[name=password]').fill(password)
      await p.locator('.modal-footer [type=submit]').click()
    }
    await fn({ p, click, see, signIn })
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
// Run while the property has no tables or menu: the manager sees the setup checklist.
async function setup(root) {
  await session(root, async ({ p, click, see, signIn }) => {
    await p.goto(root + '/admin/', { waitUntil: 'domcontentloaded' })
    await signIn('admin', process.env.BNF_ADMIN_PASSWORD)
    await see('Set up your property')
    await shot(p, 'setup')
    await p.locator('.setup-checklist [data-act=setup][data-value=tables]').click()
    await p.locator('#catalog [name=number]').fill('99')
    await p.locator('#catalog [name=section]').fill('Indoor')
    await p.locator('#catalog [name=capacity]').fill('4')
    await click('Save record')
    await p.locator('.table-card').first().waitFor()
    await p.locator('#nav-dashboard').click()
    await p.getByText('1 added').first().waitFor()
    console.log('PASS setup checklist on an empty property')
  })
}
async function full(root) {
  await session(root, async ({ p, click, see, signIn }) => {
    await p.goto(root + '/admin/', { waitUntil: 'domcontentloaded' })
    await signIn('admin', process.env.BNF_ADMIN_PASSWORD)
    await see('Room Occupancy')
    await p.waitForFunction(() => window.Chart?.getChart('revenue-chart'))
    assert.equal(await p.locator('.setup-checklist').count(), 0)
    await p.waitForTimeout(900)
    await shot(p, 'dashboard')
    await p.locator('#nav-reports').click()
    await p.reload()
    await see('Seven-day outlook')
    assert.ok(p.url().endsWith('#/reports'))
    await p.locator('.bar').first().click()
    await see('Hotel checkouts')
    await click('Close')
    await see('Kitchen demand')
    await p.keyboard.press('/')
    await click('Weekly revenue')
    await see('Open Reports')
    await click('Close')
    await click('Settings')
    await see('Sign out other devices')
    await shot(p, 'settings')
    await p.locator('#password [name=current]').fill(process.env.BNF_ADMIN_PASSWORD)
    await p.locator('#password [name=password]').fill(process.env.BNF_ADMIN_PASSWORD)
    await click('Save password')
    await see('Password changed')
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
    await p.waitForTimeout(500)
    await shot(p, 'signin')
    // The sign-in choice must match the account: a desk account cannot use Manager.
    await signIn('frontdesk', 'local-only-desk')
    await see('This is a staff account. Choose Staff to sign in.')
    await p.getByRole('radio', { name: 'Staff' }).click()
    await signIn('frontdesk', 'local-only-desk')
    await see('Today’s arrivals')
    await see('Room calendar')
    assert.equal(await p.locator('#nav-reports').isVisible(), false)
    await shot(p, 'desk')
    await click('Sign Out')
    await p.getByRole('radio', { name: 'Staff' }).click()
    await signIn('kitchen', 'local-only-service')
    await see('Tables free')
    await see('Active orders')
    await click('Sign Out')
    await p.getByRole('radio', { name: 'Manager' }).click()
    await signIn('traveller', 'local-only-traveller')
    await see('This is a guest account. Choose Guest to sign in.')
    // Choosing Guest on the staff app signs in and moves to the guest site.
    await p.getByRole('radio', { name: 'Guest' }).click()
    await signIn('traveller', 'local-only-traveller')
    await p.waitForURL(root + '/')
    await see('Book your stay, feast your way')
    await click('Sign Out')
    await click('Close')
    await p.getByText('King', { exact: true }).waitFor()
    await shot(p, 'guest-home')
    await p.setViewportSize({ width: 390, height: 844 })
    await click('Find availability')
    await click('Create a guest account')
    await signIn('browserguest', 'local-only-browser')
    await p.locator('[name=kind]').selectOption('room')
    await click('Check availability')
    await click('Review reservation')
    await click('Approve & confirm')
    await see('Upcoming and current')
    await p.reload()
    await see('Your upcoming reservations')
    await shot(p, 'guest-mobile')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    console.log('PASS staff dashboards by role, hash routing, chat, guest site booking on mobile', os.tmpdir())
  })
}
module.exports = { setup, full }
