// Walk the fictional terrace visits in the real page. Seek the same clips a
// visitor can play, then open the desk of someone who is still outside.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'
import { postcards } from '../public/postcards.js'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
if (values.shots) await mkdir(values.shots, { recursive: true })
const browser = await chromium.launch({ channel: values.channel })
const files = await assembleSite()

async function visit({ light: { region }, link }) {
  const { page, base, issues } = await fixturePage(browser, files, { width: 1280, height: 800 })
  page.on('console', (m) => {
    if (m.type() === 'error' && /THREE\.|NaN|Shader Error/.test(m.text())) issues.push(m.text())
  })
  const shot = async (name) => {
    if (values.shots) await page.screenshot({ path: join(values.shots, `${region}-${name}.png`) })
  }
  const play = async (clip, caption) => {
    await page.click(`[data-clip=${clip}]`)
    await page.waitForSelector(`[data-clip=${clip}][aria-pressed=true]`)
    await page.locator('#timeline').fill('500')
    await page.waitForFunction((text) => document.querySelector('#phase').textContent === text, caption)
  }
  try {
    // Start from dry weather. Rain takes both visits off the list.
    await page.goto(base + new URL(link).hash.replace(/\.(rain|snow)\./, '.clear.'))
    await page.waitForSelector('#labels .label')
    await play('terrace', 'Out on the terrace')
    await page.waitForTimeout(900)
    await shot('break')
    const outside = await page.locator('#labels .label').first().boundingBox()
    await play('porch', 'Reviewing outside')
    // A focused slider keeps its own keys, so step out of it first.
    await page.locator('#timeline').blur()
    await page.keyboard.press('v')
    await page.waitForSelector('#scene[aria-label^="Corner garden"]')
    await page.mouse.move(1, 1)
    await page.waitForTimeout(1300)
    await shot('review')
    await page.keyboard.press('Escape')
    // Back at the desks, the same tag has returned to its own seat.
    await page.locator('#timeline').fill('0')
    await page.waitForTimeout(900)
    const inside = await page.locator('#labels .label').first().boundingBox()
    assert.ok(Math.hypot(outside.x - inside.x, outside.y - inside.y) > 25, region + ' tag follows the person')
    // Someone on the terrace still opens as themselves from the list.
    await play('terrace', 'Out on the terrace')
    const name = await page.locator('[data-person="0"] b').textContent()
    await page.click('[data-person="0"]')
    await page.waitForSelector('#profile h3')
    assert.equal(await page.innerText('#profile h3'), name)
    assert.deepEqual(issues, [])
    console.log(region, 'terrace break, review and desk selection passed')
  } finally {
    await page.close()
  }
}

async function rain() {
  const { page, base, issues } = await fixturePage(browser, files, { width: 1280, height: 720 })
  try {
    await page.goto(base + new URL(postcards[0].link).hash.replace(/\.(partly|clear|snow)\./, '.rain.'))
    await page.waitForSelector('[data-clip=coffee]')
    assert.equal(await page.locator('[data-clip=terrace], [data-clip=porch]').count(), 0)
    await page.goto('about:blank')
    await page.goto(base)
    await page.waitForSelector('[data-clip=porch]')
    const player = await page.locator('#player').boundingBox()
    assert.ok(player.y + player.height <= 720, 'the player stays on screen beside every clip')
    assert.deepEqual(issues, [])
    console.log('rain keeps everyone indoors and the player stays in view')
  } finally {
    await page.close()
  }
}

try {
  // Three pages at a time keeps the animation clock honest on one GPU.
  const jobs = [...postcards.map((card) => () => visit(card)), rain]
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (jobs.length) await jobs.shift()()
    }),
  )
} finally {
  await browser.close()
}
