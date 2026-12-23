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
  for (const { light, link } of postcards) {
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
      const hash = new URL(link).hash
      // The original rain postcard keeps the exterior bowl out.
      await page.goto(base + (region === 'cascadia' ? hash.replace('.rain.535.', '.partly.966.') : hash))
      await page.waitForSelector('#labels .label')
      await page.waitForTimeout(1550)
      await capture('')
      const canvas = page.locator('#scene')
      const frame = await canvas.boundingBox()
      const garden = page.locator('#scene[aria-label^="Corner garden"]')
      if (['atlantic', 'socal'].includes(region)) await page.keyboard.press('v')
      else await page.mouse.click(frame.x + frame.width * 0.151, frame.y + frame.height * 0.627)
      await garden.waitFor()
      await page.mouse.move(1, 1)
      await page.waitForTimeout(1420)
      await capture('-detail')
      if (['kyoto', 'cascadia'].includes(region)) {
        const x = frame.x + frame.width * (region === 'kyoto' ? 0.59 : 0.5)
        const y = frame.y + frame.height * (region === 'kyoto' ? 0.55 : 0.61)
        await page.mouse.move(x, y)
        await page.locator('#scene[data-hover=tend]').waitFor({ timeout: 4000 })
        await page.mouse.click(x, y)
        await page.mouse.move(1, 1)
        await page.waitForTimeout(500)
        await page.mouse.move(x, y)
        await page.locator('#scene[data-hover=tend]').waitFor({ timeout: 4000 })
        assert.match(
          await page.locator('#roomHint').textContent(),
          region === 'kyoto' ? /Watching the koi/ : /Light the fire bowl/,
        )
        await garden.waitFor()
        await page.keyboard.press('f')
        await page.mouse.move(1, 1)
      }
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
