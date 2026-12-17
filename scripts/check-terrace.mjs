import assert from 'node:assert/strict'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'
import { postcardLink } from '../public/postcards.js'
const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const browser = await chromium.launch({ channel: values.channel })
const files = await assembleSite()
try {
  for (const region of ['cascadia', 'socal', 'atlantic']) {
    const touch = region === 'atlantic'
    const { page, base, issues } = await fixturePage(
      browser,
      files,
      touch ? { width: 390, height: 844 } : { width: 1280, height: 850 },
      touch,
    )
    const plan = {
      veranda: true,
      width: 12.8,
      depth: 10.4,
      deskShift: 0,
      glass: true,
      garden: true,
      roles: ['intake', 'review', 'github', 'studio', 'planning', 'teams'],
    }
    const hash = new URL(postcardLink(plan, { region, season: 'Spring', sky: 'clear', minute: 970 })).hash
    page.setDefaultTimeout(22000)
    try {
      await page.goto(base + hash)
      await page.waitForSelector('#labels .label')
      const capture = async (name) => {
        if (values.shots) await page.screenshot({ path: join(values.shots, 'bay-' + region + name + '.png') })
      }
      await page.waitForTimeout(1600)
      await capture('')
      await page.click('#edit')
      assert.equal(await page.isChecked('#veranda'), true)
      await page.uncheck('#veranda')
      await page.click('[data-act=apply]')
      await page.waitForSelector('#sheet', { state: 'hidden' })
      await page.click('#edit')
      assert.equal(await page.isChecked('#veranda'), false)
      await page.click('#room-templates summary')
      await page.click('[data-room="0"]')
      assert.equal(await page.isChecked('#veranda'), true)
      await page.click('[data-act=apply]')
      await page.waitForSelector('#sheet', { state: 'hidden' })
      await page.waitForTimeout(900)
      await capture('-cove')
      assert.deepEqual(issues, [])
      console.log(region, 'verified')
    } catch (e) {
      console.error(issues, (await page.locator('body').innerText()).slice(-400))
      throw e
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
