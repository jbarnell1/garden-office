// Exercise the actual picking geometry and campus routes on the fictional site.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'
import { postcards } from '../public/postcards.js'
const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const browser = await chromium.launch({ channel: values.channel })
const files = await assembleSite()
try {
  for (const { light, link } of postcards.slice(3)) {
    const { region } = light
    const { page, base, issues } = await fixturePage(browser, files, { width: 1440, height: 900 }, false)
    page.on('console', (message) => {
      if (message.type() === 'error' && /THREE\.|NaN|Shader Error/.test(message.text()))
        issues.push(message.text())
    })
    const capture = async (kind) => {
      if (values.shots) await page.screenshot({ path: join(values.shots, region + kind + '.png') })
    }
    try {
      await page.goto(base + new URL(link).hash)
      await page.waitForSelector('#labels .label')
      await page.waitForTimeout(1550)
      await capture('')
      const canvas = page.locator('#scene')
      const frame = await canvas.boundingBox()
      const garden = page.locator('#scene[aria-label^="Corner garden"]')
      await page.mouse.click(frame.x + frame.width * 0.151, frame.y + frame.height * 0.627)
      await garden.waitFor()
      await page.mouse.move(1, 1)
      await page.waitForTimeout(1420)
      await capture('-detail')
      await page.keyboard.press('Escape')
      await garden.waitFor({ state: 'detached' })
      await page.waitForTimeout(800)
      await page.mouse.move(frame.x + frame.width * 0.45, frame.y + frame.height * 0.47)
      for (let i = 0; i < 2; i++) {
        await page.mouse.wheel(0, 300)
        await page.waitForTimeout(160)
      }
      await page.waitForSelector('#windows:not([hidden])', { state: 'attached' })
      await page.waitForTimeout(1300)
      await capture('-house')
      assert.deepEqual(issues, [])
      console.log(region, 'garden, Escape and whole building passed')
    } finally {
      await page.close()
    }
  }
  for (const width of [1440, 390]) {
    const { page, base, issues } = await fixturePage(
      browser,
      files,
      { width, height: width === 390 ? 844 : 900 },
      width === 390,
    )
    try {
      await page.goto(base + '#campus')
      await page.waitForSelector('#campus [data-site="6"]')
      await page.waitForTimeout(1250)
      if (values.shots) await page.screenshot({ path: join(values.shots, 'campus-' + width + '.png') })
      for (const pin of await page.locator('#campus [data-site]').all()) {
        const { x, y, width: w, height: h } = await pin.boundingBox()
        const actual = await page.evaluate(
          ([a, b]) => document.elementFromPoint(a, b)?.closest('[data-site]')?.dataset.site,
          [x + w / 2, y + h / 2],
        )
        assert.equal(actual, await pin.getAttribute('data-site'))
      }
      const index = width === 390 ? 4 : 3
      await page.click('[data-site="' + index + '"]')
      await page.waitForURL(base + new URL(postcards[index].link).hash)
      await page.waitForSelector('#labels .label')
      assert.deepEqual(issues, [])
      console.log(width, 'all seven islands are reachable')
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
