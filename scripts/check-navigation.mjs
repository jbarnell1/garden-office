import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'boolean' } } })
const files = await assembleSite()
const browser = await chromium.launch({ channel: values.channel })

// Native shortcuts and the view picker reach the same map. Only an
// explicit request to check the other offices may read activity counts.
async function nativeCampus() {
  const isolated = new Map(files)
  isolated.set('index.html', Buffer.from('<canvas></canvas><dialog id="sheet"></dialog>'))
  const { page, base, issues } = await fixturePage(browser, isolated, { width: 900, height: 600 })
  try {
    await page.goto(base)
    const result = await page.evaluate(async () => {
      const { campusView } = await import('./campus-view.js')
      const modal = document.querySelector('dialog')
      let calls = 0
      const campus = campusView({
        project: { explicit: true },
        desktop: {
          campus: async () => [{ key: 'a', name: 'A', active: true }, { key: 'b', name: 'B' }],
          checkOffices: async () => { calls++; return [] },
        },
        canvas: document.querySelector('canvas'),
        engine: { createCampus: () => ({ dispose() {}, look() {}, shine() {}, marks: {} }) },
        live: () => undefined,
        refresh() {},
        sheet(title, body) { modal.innerHTML = body; modal.showModal() },
      })
      await campus.visit()
      const opened = !!modal.querySelector('#campus canvas')
      const onVisit = calls
      window.dispatchEvent(new Event('garden-campus-check'))
      return { opened, onVisit, onRequest: calls }
    })
    assert.deepEqual(result, { opened: true, onVisit: 0, onRequest: 1 })
    assert.deepEqual(issues, [])
  } finally {
    await page.close()
  }
}

try {
  await nativeCampus()
  if (values.shots) await mkdir('.tmp', { recursive: true })
  for (const touch of [false, true]) {
    const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 }
    const { page, base, issues } = await fixturePage(browser, files, viewport, touch)
    const go = s => touch ? page.tap(s) : page.click(s)
    const shot = name => values.shots && page.screenshot({ path: '.tmp/views-' + viewport.width + '-' + name + '.png' })
    page.setDefaultTimeout(16000)
    try {
      await page.goto(base)
      await page.waitForSelector('#loading', { state: 'hidden' })
      await go('#view-picker')
      await page.waitForSelector('#view-floors [aria-current]:focus')
      await shot('list')
      await page.keyboard.press('Escape')
      assert.equal(await page.isVisible('#view-list'), false)
      assert.equal(await page.isVisible('#view-picker:focus'), true)
      await go('#view-picker')
      await go('[data-floor-view="1"]')
      assert.match(await page.innerText('#floor'), /02/)
      await go('#building')
      assert.equal(await page.innerText('#building'), 'Back to floor')
      await go('#view-picker')
      await page.waitForSelector('[data-destination="building"][aria-current]:focus')
      await shot('building')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await page.waitForSelector('#hq-visit')
      await go('[data-hq-out]')
      await page.waitForSelector('#stage #scene')
      assert.equal(await page.isVisible('#directory'), true)
      await go('#view-picker')
      await go('[data-destination="campus"]')
      await page.waitForSelector('#campus #scene')
      await go('.campus-close')
      await page.waitForSelector('#stage #scene')
      assert.equal(await page.isVisible('#directory'), true)
      for (const width of touch ? [390, 320] : [1280, 1051, 801]) {
        await page.setViewportSize({ ...viewport, width })
        const layout = await page.evaluate(() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect()
          return box('#edit').right + 2 <= box('#light').left && box('#light').right <= box('.top').right + 1
        })
        assert.ok(layout, 'Controls overlap at width ' + width)
      }
      await go('#building')
      assert.match(await page.innerText('#floor'), /02/)
      await go('#view-picker')
      await go('[data-destination="building"]')
      await page.keyboard.press('Escape')
      assert.equal(await page.innerText('#building'), 'All floors')
      await page.keyboard.press('Control+k')
      await page.waitForSelector('#directory input:focus')
      await page.keyboard.press('Escape')
      await page.waitForSelector('#building:focus')
      assert.deepEqual(issues, [])
      console.log('Floor, building, HQ, campus and keyboard navigation passed at ' + viewport.width + 'px')
    } catch (error) {
      console.error(issues)
      await shot('failure')
      throw error
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
