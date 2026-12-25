// The lift, the meeting table and the open ground carry their own controls.
// Point, tap, tab and stillness, in the example and in a local office with
// three synthetic updates. No provider runs.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'
import { publishUpdate } from '../observer/status.mjs'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-controls-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const files = await assembleSite()
const browser = await chromium.launch({ channel: values.channel, headless: true })
const centre = async (page, selector) => {
  const { x, y, width, height } = await page.locator(selector).boundingBox()
  return { x: x + width / 2, y: y + height / 2 }
}

async function example(touch) {
  const size = touch ? { width: 390, height: 844 } : { width: 1280, height: 850 }
  const { page, base, issues } = await fixturePage(browser, files, size, touch)
  const shot = (name) =>
    values.shots && page.screenshot({ path: join(values.shots, `controls-${touch ? 'phone' : 'laptop'}-${name}.png`) })
  const floor = (n) => page.waitForFunction((n) => document.querySelector('#floor').textContent.includes(n), 'Floor 0' + n)
  page.setDefaultTimeout(45000)
  try {
    await page.goto(base)
    await page.waitForSelector('#loading', { state: 'hidden' })
    await page.waitForSelector('.lift-here')
    await page.waitForTimeout(900)
    assert.equal(await page.getAttribute('.lift-here', 'aria-expanded'), 'false')
    assert.equal(await page.isVisible('[data-lift="1"]'), false)
    if (touch) {
      await page.tap('.lift-here')
      await page.waitForSelector('[data-lift="1"]')
      const box = await page.locator('[data-lift="1"]').boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= 390)
      await shot('lift')
      await page.tap('[data-lift="1"]')
      await floor(2)
      // The side panel keeps its own buttons on a touch screen.
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#gather')).opacity), '1')
    } else {
      // The glass cab below the lamp opens the buttons. Leaving closes them.
      const lamp = await centre(page, '.lift-here')
      await page.mouse.move(lamp.x - 14, lamp.y + 60)
      await page.mouse.move(lamp.x, lamp.y + 60)
      await page.waitForSelector('[data-lift="1"]')
      await page.mouse.move(420, 300, { steps: 4 })
      await page.waitForSelector('[data-lift="1"]', { state: 'hidden' })
      await page.mouse.move(lamp.x - 14, lamp.y + 60)
      await page.mouse.move(lamp.x, lamp.y + 60)
      await page.waitForSelector('[data-lift="1"]')
      await page.waitForTimeout(350)
      await shot('lift')
      await page.click('[data-lift="1"]')
      await floor(2)
      await page.mouse.move(420, 300)
      const resting = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-act=nextFloor]')).opacity)
      await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act=nextFloor]')).opacity === '0')
      await page.hover('#studioName')
      await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act=nextFloor]')).opacity === '1')
      assert.equal(await resting(), '1')
      // The same trip without a pointer.
      await page.focus('.lift-here')
      await page.keyboard.press('Enter')
      await page.waitForSelector('[data-lift="0"]')
      await page.keyboard.press('ArrowUp')
      assert.equal(await page.evaluate(() => document.activeElement.dataset.lift), '0')
      await page.keyboard.press('Escape')
      await page.waitForSelector('[data-lift="0"]', { state: 'hidden' })
      assert.equal(await page.evaluate(() => document.activeElement.className), 'lift-here')
      await page.keyboard.press('Enter')
      await page.waitForSelector('[data-lift="0"]')
      await page.keyboard.press('ArrowUp')
      await page.keyboard.press('Enter')
      await floor(1)
      // Close to a desk or outside the building, the lift keeps out of the way.
      await page.click('#people [data-person="0"]')
      await page.waitForSelector('.lift-here', { state: 'hidden' })
      await page.click('#profile [data-act=dismiss]')
      await page.waitForSelector('.lift-here')
      await page.click('#building')
      await page.waitForSelector('.lift-here', { state: 'hidden' })
    }
    assert.deepEqual(issues, [])
  } finally {
    await page.close()
  }
}

// Each picture is compared with the last. Only the plot should change.
async function pour(still) {
  const { page, base, issues } = await fixturePage(browser, files, { width: 1280, height: 850 })
  if (still) await page.emulateMedia({ reducedMotion: 'reduce' })
  try {
    await page.goto(base + '#campus')
    await page.waitForSelector('#campus [data-plot]')
    await page.waitForTimeout(1200)
    const spot = await centre(page, '[data-plot]')
    const clip = { x: spot.x - 130, y: spot.y - 85, width: 260, height: 110 }
    // The mean colour is enough to follow the level.
    const tone = async () => {
      const data = (await page.screenshot({ clip })).toString('base64')
      return page.evaluate(async (data) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]))
        const { width, height } = image
        const g = new OffscreenCanvas(width, height).getContext('2d')
        g.drawImage(image, 0, 0)
        const all = g.getImageData(0, 0, width, height).data
        let sum = 0
        for (let i = 0; i < all.length; i += 4) sum += all[i] + all[i + 1] + all[i + 2]
        return sum / (all.length * 0.75)
      }, data)
    }
    const empty = await tone()
    await page.mouse.move(spot.x, spot.y)
    await page.waitForTimeout(still ? 200 : 2200)
    const full = await tone()
    assert.ok(empty - full > 12, `The outline did not fill: ${empty} to ${full}`)
    await page.mouse.move(60, 780)
    await page.waitForTimeout(still ? 200 : 2200)
    assert.ok(Math.abs((await tone()) - empty) < 5, 'The outline did not empty')
    assert.deepEqual(issues, [])
  } finally {
    await page.close()
  }
}

async function table() {
  const projectPath = join(root, 'office')
  await mkdir(projectPath)
  const server = await startServer({ projectPath })
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  page.setDefaultTimeout(45000)
  try {
    const { id } = await (await fetch(server.url + 'api/project')).json()
    const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
    for (const seat of [1, 2]) {
      process.env.GARDEN_SEAT = String(seat)
      await recordHook(key, 'claude', { cwd: projectPath, session_id: 'desk-' + seat, hook_event_name: 'SessionStart' })
    }
    const publish = (seat, kind, fields) => publishUpdate(projectPath, { seat, kind, ...fields }, { enabled: true })
    await publish(1, 'review', { to: 2, text: 'Review the calendar import.' })
    await publish(2, 'reply', { to: 1, text: 'Checked leap days.' })
    await page.addInitScript(
      (project) => localStorage.setItem('atelier:' + project + ':away', String(Date.now() - 600000)),
      id,
    )
    await page.goto(server.url)
    await page.waitForSelector('#table-note > span')
    assert.equal(await page.textContent('#table-note b'), '2 updates')
    // One storey needs no lift.
    assert.equal(await page.isVisible('.lift-here'), false)
    await page.waitForTimeout(900)
    if (values.shots) await page.screenshot({ path: join(values.shots, 'controls-table.png') })
    await page.click('#table-note > span')
    await page.waitForSelector('.standup-card')
    await page.waitForSelector('#table-note > span', { state: 'hidden' })
    assert.deepEqual(issues, [])
  } finally {
    await page.close()
    await server.close()
  }
}

// A tall building, with news and a request on floors far from this one.
async function tall() {
  const projectPath = join(root, 'tower')
  await mkdir(projectPath)
  const server = await startServer({ projectPath })
  const issues = []
  const open = async (options) => {
    const page = await browser.newPage(options)
    page.setDefaultTimeout(45000)
    page.on('pageerror', (e) => issues.push(e.message))
    await page.goto(server.url)
    await page.waitForSelector('.lift-here')
    return page
  }
  const pages = []
  try {
    const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
    const hook = (seat, hook_event_name, extra) => {
      process.env.GARDEN_SEAT = String(seat)
      return recordHook(key, 'claude', { cwd: projectPath, session_id: 'tower-' + seat, hook_event_name, ...extra })
    }
    for (const seat of [1, 2, 22, 41, 42, 50]) {
      await hook(seat, 'SessionStart')
      await hook(seat, 'PreToolUse', { tool_name: 'Edit' })
    }
    pages.push(
      await open({ viewport: { width: 1280, height: 850 } }),
      await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }),
    )
    const tone = (page, name) =>
      page.waitForFunction((name) => document.querySelector('.lift-here').classList.contains(name), name)
    const label = (page) => page.getAttribute('.lift-here', 'aria-label')
    for (const page of pages) assert.doesNotMatch(await label(page), /reply|ended|news|Needs/)

    // News on this floor belongs to its lamps, not to the lift.
    await hook(1, 'Stop')
    await hook(41, 'Stop')
    await hook(42, 'Stop')
    for (const page of pages) {
      await tone(page, 'fresh')
      assert.match(await label(page), /Floor \d+ · 2 new$/)
    }
    await hook(22, 'Stop')
    await hook(50, 'PermissionRequest', { tool_name: 'Bash' })
    for (const page of pages) await tone(page, 'ask')
    const [wide, phone] = pages
    assert.match(await label(wide), /^Lift · Floor 1 of \d+\. Floor \d+ · Needs you\. Floor \d+ · Turn ended\. Floor \d+ · 2 new$/)

    await wide.focus('.lift-here')
    await wide.keyboard.press('Enter')
    await phone.tap('.lift-here')
    for (const page of pages) {
      await page.waitForSelector('.lift-floors .ask')
      await page.waitForTimeout(500)
      if (values.shots)
        await page.screenshot({ path: join(values.shots, `controls-tall-${page === phone ? 'phone' : 'laptop'}.png`) })
      const { list, bar, edge, cut } = await page.evaluate(() => ({
        list: [...document.querySelectorAll('.lift-floors button')].map((b) => {
          const { left, right, top } = b.getBoundingClientRect()
          return { left, right, top, text: b.innerText.replace(/\s+/g, ' ') }
        }),
        bar: document.querySelector('.top').getBoundingClientRect().bottom,
        edge: document.querySelector('#stage').getBoundingClientRect().right,
        cut: [...document.querySelectorAll('.lift-floors b')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
      }))
      assert.ok(list.some((b) => /Needs you/.test(b.text)))
      assert.match(list[0].text, /All \d+ floors/)
      for (const b of list) assert.ok(b.top >= bar && b.left >= 0 && b.right <= edge, JSON.stringify({ b, bar, edge }))
      assert.equal(cut, 0, 'A floor name was cut short')
    }
    // The way there is one choice, and the lamp settles once nobody waits.
    await wide.click('.lift-floors [data-lift].ask')
    await wide.waitForFunction(() => !document.querySelector('#floor').textContent.startsWith('Floor 01'))
    await wide.waitForSelector('#labels .label.ask')
    await tone(wide, 'fresh')
    // The full list says the same for every floor.
    await wide.click('#floor')
    await wide.waitForSelector('#floorCards em:has-text("2 new")')
    assert.equal(await wide.locator('#floorCards strong:has-text("Needs you")').count(), 1)
    if (values.shots) await wide.screenshot({ path: join(values.shots, 'controls-tall-list.png') })
    assert.deepEqual(issues, [])
  } finally {
    for (const page of pages) await page.close()
    await server.close()
  }
}

try {
  const names = ['Laptop', 'Phone', 'Fluid', 'Still', 'Local']
  // Hooks read their desk from the environment, so local offices take turns.
  const local = async () => {
    await table()
    await tall()
  }
  const results = await Promise.allSettled([example(false), example(true), pour(false), pour(true), local()])
  for (const [i, { reason }] of results.entries())
    console.log(names[i], reason ? reason.stack.split('\n').slice(0, 9).join('\n') : 'passed')
  if (results.some((r) => r.reason)) process.exitCode = 1
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
