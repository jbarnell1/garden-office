import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const browser = await chromium.launch({ channel: values.channel })
const files = await assembleSite()
try {
  for (const touch of [false, true]) {
    const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 820 }
    const { page, base, issues } = await fixturePage(browser, files, viewport, touch)
    page.setDefaultTimeout(18000)
    const visit = async (selector) => {
      const item = page.locator(selector).first()
      await item.waitFor()
      await item.hover()
      await page.waitForTimeout(160)
    }
    const scroll = async (amount, steps = 1) => {
      for (let i = 0; i < steps; i++) {
        await page.mouse.wheel(0, amount)
        await page.waitForTimeout(110)
      }
    }
    const shot = async (name) => {
      if (values.shots)
        await page.screenshot({ path: join(values.shots, 'zoom-' + viewport.width + '-' + name + '.png') })
    }
    try {
      await page.goto(base)
      await page.waitForSelector('#labels .label')
      const frame = await page.locator('#scene').boundingBox()
      await page.mouse.move(frame.x + frame.width * 0.45, frame.y + frame.height * 0.47)
      await scroll(300, 2)
      await page.waitForSelector('#windows:not([hidden])', { state: 'attached' })
      await scroll(300)
      await page.waitForTimeout(500)
      await shot('building')
      assert.equal(await page.locator('#campus').count(), 0)
      await scroll(300, 2)
      await visit('#campus [data-site="1"]')
      await page.waitForTimeout(500)
      await shot('islands')
      if (touch) {
        // Drive two contacts over an actual island, including implicit capture.
        const box = await page.locator('#campus [data-site="1"]').boundingBox()
        const x = box.x + box.width / 2,
          y = box.y + box.height / 2
        const client = await page.context().newCDPSession(page)
        const pinch = (type, radius) =>
          client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: radius
              ? [
                  { x: x - radius, y, id: 1 },
                  { x: x + radius, y, id: 2 },
                ]
              : [],
          })
        await pinch('touchStart', 17)
        await pinch('touchMove', 34)
        await pinch('touchEnd')
      } else await scroll(-160)
      await page.waitForSelector('#windows:not([hidden])', { state: 'attached' })
      await page.waitForTimeout(650)
      await shot('socal')
      await visit('#windows .label:visible')
      await scroll(-200, 3)
      await page.waitForSelector('#labels:not([hidden]) .label')
      await page.waitForTimeout(600)
      await shot('room')
      assert.equal(await page.locator('#campus').count(), 0)
      assert.match(await page.locator('#place').textContent(), /SoCal/)
      // The active island returns through the existing building without
      // loading the demo again or opening a survey.
      await page.waitForTimeout(420)
      await page.mouse.move(frame.x + frame.width * 0.48, frame.y + frame.height * 0.55)
      await scroll(300, 2)
      await page.waitForSelector('#windows:not([hidden])', { state: 'attached' })
      await page.waitForTimeout(450)
      await scroll(300, 2)
      await visit('#campus [aria-current="location"]')
      await scroll(-160)
      await page.waitForSelector('#campus', { state: 'detached' })
      await page.waitForSelector('#windows:not([hidden])', { state: 'attached' })
      await page.waitForTimeout(440)
      await visit('#windows .label:visible')
      assert.equal(await page.locator('#percent').innerText(), '100%')
      assert.deepEqual(issues, [])
      console.log(viewport.width, 'office to tower to campus to SoCal and through the window passed')
    } catch (error) {
      await shot('error')
      console.log(page.url(), issues, (await page.locator('body').innerText()).slice(0, 280))
      throw error
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
