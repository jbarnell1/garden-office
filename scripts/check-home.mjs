// Run against an in-memory Pages build. No provider, PTY or localhost access.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const {
  values: { channel, shots },
} = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const site = await assembleSite()
if (shots) await mkdir(shots, { recursive: true })
const browser = await chromium.launch({ channel })
async function check(phone) {
  const { page, issues, base } = await fixturePage(
    browser,
    site,
    phone ? { width: 390, height: 844 } : { width: 1350, height: 850 },
    phone,
  )
  page.setDefaultTimeout(23000)
  const click = (s) => page.locator(s).first().click()
  const shot = async (name) => {
    if (!shots) return
    await page.waitForTimeout(420)
    await page.screenshot({ path: join(shots, (phone ? 'phone-' : '') + name + '.jpg'), quality: 87 })
  }
  const home = (action) => click('#home-review [data-home=' + action + ']')
  try {
    await page.goto(base + '#home')
    await page.waitForSelector('#home-review .hr-row')
    assert.equal(await page.locator('.hr-row').count(), 6)
    await shot('maya')
    await home('adjust')
    const input = page.locator('.hr-adjust input')
    await input.fill('Keep the reviewer at HQ. Worker Three handles deployments.')
    await input.press('Enter')
    await page.waitForSelector('.hr-row:has-text("deployments")')
    await home('apply')
    await page.waitForSelector('#home-review [data-home=undo]')
    await home('undo')
    await page.waitForSelector('#home-review .hr-notice:has-text("undone")')
    await home('apply')
    await home('terminal')
    await click('[data-td=create]')
    await click('[data-td=accept]')
    const prompt = page.locator('[aria-label="Practice command"]').first()
    await prompt.fill('git status')
    await prompt.press('Enter')
    await page.waitForSelector('.td-practice:has-text("On branch orchard")')
    await page.waitForFunction(() => document.body.innerText.includes('PR reviewer'))
    await shot('terminal')
    await prompt.fill('claude')
    await prompt.press('Enter')
    await page.waitForSelector('[data-td=seat]:has-text("Iris")')
    await click('[data-td=more]')
    await click('[data-td=side]')
    await click('[data-td=accept]')
    await page.waitForFunction(() => document.querySelectorAll('.td-box').length === 2)
    await click('[data-td=hide]')
    await page.keyboard.press('Control+Backquote')
    await page.waitForSelector('#terminal-drawer:not([hidden])')
    assert.match(await page.locator('.td-practice').first().textContent(), /On branch orchard/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    if (!phone) {
      for (const [hash, scene] of [
        ['#hq', '#hq-visit'],
        ['#campus', '#campus'],
      ]) {
        await page.goto('about:blank')
        await page.goto(base + hash)
        await page.waitForSelector(scene)
        await page.keyboard.press('Control+Backquote')
        await page.waitForSelector('#sheet > #terminal-drawer:not([hidden])')
        await page.keyboard.press('Control+Backquote')
        await page.waitForSelector('#sheet[open] ' + scene)
      }
    }
    assert.deepEqual(issues, [])
    console.log(phone ? 'Phone passed' : 'Desktop passed')
  } catch (e) {
    await shot('problem')
    console.error(issues.slice(0, 2))
    throw e
  } finally {
    await page.close()
  }
}
try {
  await check(false)
  await check(true)
} finally {
  await browser.close()
}
