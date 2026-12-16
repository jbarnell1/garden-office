// Optional, run outside the dependency-free unit suite. Only visit the
// fictional Pages build, never the user's private viewer or desktop links.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'

const { values } = parseArgs({
  options: {
    channel: { type: 'string' },
    published: { type: 'boolean' },
  },
})
const published = 'https://jbarnell1.github.io/garden-office/'
const prefix = new URL(published).pathname
const types = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html',
  json: 'application/json',
  webp: 'image/webp',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  png: 'image/png',
}

async function preview() {
  await import('./pages.mjs')
  const server = createServer(async (req, res) => {
    const path = req.url.slice(prefix.length) || 'index.html'
    const type = types[path.split('.').at(-1)]
    try {
      if (
        req.method !== 'GET' ||
        !req.url.startsWith(prefix) ||
        !type ||
        !/^(?:assets\/)?[\w-]+\.[a-z0-9]+$/.test(path)
      )
        throw Error('Missing asset')
      const body = await readFile(new URL('../dist/' + path, import.meta.url))
      res.writeHead(200, { 'Content-Type': type })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
  return { url: 'http://127.0.0.1:' + server.address().port + prefix, close: () => server.close() }
}

// Render the actual Web Audio graph into memory. A responsive volume
// slider alone cannot tell us whether the scene is silent or clipping.
async function checkSound(page) {
  const peaks = await page.evaluate(async () => {
    const { windowMix } = await import('./window-sounds.js')
    const { climate } = await import('./climate.js')
    const values = []
    for (const [region, sky] of [
      ['cascadia', 'clear'],
      ['socal', 'clear'],
      ['atlantic', 'clear'],
      ['cascadia', 'rain'],
      ['atlantic', 'snow'],
    ]) {
      const ctx = new OfflineAudioContext(2, 44100 * 3, 44100)
      windowMix(ctx, climate({ region, sky, minutes: 720, season: 'Winter' }), 100)
      const audio = await ctx.startRendering()
      for (const channel of [0, 1]) {
        const peak = audio.getChannelData(channel).reduce((max, v) => Math.max(max, Math.abs(v)), 0)
        values.push({ region, sky, channel, peak })
      }
    }
    return values
  })
  for (const row of peaks) assert.ok(row.peak > 0.01 && row.peak < 0.9, JSON.stringify(row))
}

async function check(browser, url, touch) {
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400) issues.push('Asset failed: ' + response.status())
  })
  await page.route('**/*', (route) => {
    const req = route.request()
    if (req.method() === 'GET' && req.url().startsWith(url) && !req.url().includes('/api/'))
      return route.continue()
    issues.push('Unexpected request outside static demo assets')
    return route.abort()
  })
  const wait = (selector) => page.waitForSelector(selector)
  const press = (selector) => (touch ? page.tap(selector) : page.click(selector))
  const read = (selector) => page.innerText(selector)
  const fit = async (selector) => {
    const rect = await page.locator(selector).boundingBox()
    const { width, height } = page.viewportSize()
    assert.ok(
      rect &&
        rect.x >= 0 &&
        rect.y >= 0 &&
        rect.x + rect.width <= width + 1 &&
        rect.y + rect.height <= height + 1,
      selector + ' exceeds the viewport',
    )
  }
  try {
    await page.goto(url + '#morning')
    await wait('#catchup[data-visit]')
    const key = (name) => page.keyboard.press(name)
    await press('[data-act=worktreeOverview]')
    await wait('#tree-overview .tree-card')
    assert.equal(await page.locator('.tree-card').count(), 3)
    assert.equal(await page.locator('#tree-overview [data-manage]').count(), 0)
    await fit('#tree-overview .tree-tools')
    const current = '#tree-overview [data-index="0"]'
    await press(current + ' summary')
    assert.match(await read(current), /in common with/)
    await press(current + ' [data-changes]')
    await wait('#changes .change-paper')
    await key('Escape')
    await press('[data-act=worktreeOverview]')
    await press(current + ' summary')
    await press(current + ' [data-tree-visit]:has-text("Finn")')
    await wait('#profile h3')
    assert.equal(await read('#profile h3'), 'Finn')
    await key('Escape')
    await key('?')
    await fit('#shortcuts .shortcut-list')
    assert.equal(await page.locator('#shortcuts [data-command=companion]').count(), 0)
    await page.uncheck('#keys')
    await key('Escape')
    await key('z')
    assert.equal(await page.isVisible('#quiet-exit'), false)
    await press('#more')
    await press('#displayOptions [data-command=guide]')
    await page.check('#keys')
    await key('Escape')
    await key('n')
    await wait('#profile h3')
    assert.equal(await read('#profile h3'), 'Finn')
    await key('Escape')
    await key(']')
    assert.equal(await read('#studioName'), 'Review room')
    await key('[')
    assert.equal(await read('#studioName'), 'Planning loft')
    await key('b')
    await wait('#directory input')
    await page.locator('#directory input').pressSequentially('nbz')
    assert.equal(await page.inputValue('#directory input'), 'nbz')
    await key('Escape')
    await key('Escape')
    await wait('#quiet')
    await press('#quiet')
    await wait('#quiet-need[data-visit]')
    assert.match(await read('#quiet-need'), /Finn needs approval/)
    assert.equal(await page.isVisible('aside'), false)
    await fit('#quiet-exit')
    await fit('#quiet-need')
    if (touch) {
      await page.touchscreen.tap(15, 15)
      await press('#quiet-exit')
    } else {
      await page.keyboard.press('Tab')
      await wait('#quiet-need:focus')
      await page.keyboard.press('Escape')
    }
    await wait('#edit')
    await press('#light')
    await press('[data-season=Winter]')
    assert.equal(await page.getAttribute('[data-season=Winter]', 'aria-pressed'), 'true')
    if (!touch) assert.equal(await page.locator('[data-season=Winter]:focus').count(), 1)
    await press('[data-minute=gold]')
    assert.equal(await page.inputValue('#hour'), '980')
    await page.locator('#hour').press('ArrowLeft')
    assert.equal(await page.inputValue('#hour'), '975')
    assert.equal(await page.locator('[data-minute][aria-pressed=true]').count(), 0)
    assert.equal(await page.getAttribute('#hour', 'aria-valuetext'), await read('#clock'))
    await press('[data-sky=snow]')
    assert.equal(await read('#forecast'), 'Snow')
    assert.equal(await read('#soundTitle'), 'Wind in snow')
    assert.equal(await page.isVisible('#volume'), false)
    await press('#listen')
    await wait('#volume')
    await page.locator('#volume').press('ArrowRight')
    assert.equal(await read('#soundLevel output'), '33%')
    await press('[data-sky=rain]')
    assert.equal(await read('#soundTitle'), 'Rain on glass')
    assert.equal(await page.inputValue('#volume'), '33')
    await press('#listen')
    assert.equal(await page.isVisible('#volume'), false)
    await press('[data-sky=partly]')
    await press('[data-season=Spring]')
    await press('.modalHead button')
    await press('#more')
    await wait('#displayOptions')
    assert.equal(await page.isDisabled('#motion'), touch)
    assert.equal(await page.isVisible('#motionReason'), touch)
    assert.equal(await page.locator('#displayOptions .sounds, #edges').count(), 0)
    await page.fill('#daily', '09:45')
    await press('[data-clear=daily]')
    assert.equal(await page.inputValue('#daily'), '')
    await fit('#displayOptions')
    await press('.modalHead button')
    await press('#projectSwitch')
    await wait('#projectShelf .officeCard')
    await fit('#projectShelf')
    assert.match(await read('#projectShelf [aria-current]'), /Morning return/)
    assert.equal(await page.locator('#projectShelf [data-folder],#projectShelf [data-forget]').count(), 0)
    assert.equal(await page.locator('#projectShelf [data-office]').count(), 3)
    await press('.modalHead button')
    await press('#levels')
    await wait('#floorCards [aria-current]')
    assert.match(await read('#floorCards'), /Needs you · Finn/)
    assert.equal(await page.locator('#floorCards .modelDesk').count(), 6)
    await fit('#floorCards')
    await press('#floorCards [data-level="1"]')
    assert.equal(await read('#studioName'), 'Review room')
    await press('#edit')
    await fit('#draftFloor')
    await page.fill('#floorName', 'Unapplied')
    await press('[data-flip="1"]')
    assert.equal(await read('#draftLabel'), 'Floor 1 of 2')
    await press('#postcards summary')
    await press('[data-preset="1"]')
    assert.match(await read('.postcard-status'), /SoCal/)
    await press('[data-preset="2"]')
    assert.match(await read('.postcard-status'), /New England/)
    await fit('.postcard-row')
    assert.equal(await read('#width + output'), '11.0 m')
    assert.equal(await read('#estimate'), '3 desks per floor · 2 floors')
    await press('[data-open-card]')
    await page.fill('#postcard-link', 'not a valid design')
    await press('[data-read-card]')
    assert.match(await read('.postcard-status'), /complete Garden Office/)
    assert.equal(await page.inputValue('#width'), '11')
    await press('.modalHead button')
    assert.equal(await read('#studioName'), 'Review room')
    await press('#levels')
    await press('#floorCards [data-level="0"]')
    await press('[data-act=in]')
    const zoomIs = (value) =>
      page.waitForFunction((z) => document.querySelector('#percent').textContent === z, value)
    await zoomIs('120%')
    await page.keyboard.press('Control+k')
    await page.fill('#directory input', 'Finn')
    await press('.directoryDesk')
    if (touch) await press('.peek-visit')
    await wait('#profile h3')
    assert.equal(await read('#studioName'), 'Review room')
    await press('#profile [data-act=dismiss]')
    assert.equal(await read('#studioName'), 'Planning loft')
    await zoomIs('120%')
    await page.keyboard.press('z')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await wait('#profile [data-act=dismiss]:focus')
    assert.equal(await read('#profile h3'), 'Finn')
    await page.keyboard.press('Escape')
    await zoomIs('120%')
    await press('#percent')
    await zoomIs('100%')
    await press('[data-act=codexChats]')
    await wait('.codex-threads article')
    assert.equal(await page.locator('.codex-list [data-chat],.codex-list a').count(), 0)
    assert.match(await read('.codex-limit'), /Shared 7d limit/)
    const chats = page.locator('.chat-find input')
    const results = page.locator('.codex-threads article:visible')
    await fit('.chat-find input')
    await chats.fill('garden-12 Finn')
    assert.equal(await results.count(), 1)
    assert.match(await results.innerText(), /Needs you/)
    await chats.press('ArrowDown')
    assert.equal(await page.locator('.codex-threads [data-visit]:focus').count(), 1)
    await page.keyboard.press('Escape')
    assert.equal(await results.count(), 3)
    await chats.fill('No matching conversation')
    assert.ok(await page.isVisible('.chat-empty'))
    await chats.fill('finn')
    await press('.chat-group article:first-of-type [data-label-chat]')
    await page.fill('form.codex-list input', 'Morning review')
    await press('.chat-actions .primary')
    await wait('.chat-heart.saved')
    assert.match(await read('.chat-group:first-child'), /Morning review/)
    assert.equal(await chats.inputValue(), 'finn')
    await press('.modalHead button')
    await page.keyboard.press('Control+k')
    const find = page.locator('#directory input')
    await wait('#directory input:focus')
    await find.fill('copilot')
    assert.equal(await page.locator('.directoryDesk').count(), 1)
    assert.match(await read('.directoryDesk'), /June/)
    await find.fill('morning review')
    assert.equal(await page.locator('.directoryDesk').count(), 1)
    assert.match(await read('.directoryDesk'), /Finn/)
    await find.press('Escape')
    await find.press('Escape')
    await wait('#building:focus')
    await press('[data-act=codexChats]')
    await chats.fill('morning')
    assert.equal(await results.count(), 1)
    await press('.chat-heart.saved')
    await press('[data-remove]')
    await wait('.chat-empty')
    assert.equal(await chats.inputValue(), 'morning')
    await chats.press('Escape')
    await wait('.codex-threads [data-label-chat]')
    assert.equal(await page.locator('.chat-heart.saved').count(), 0)
    await press('.modalHead button')
    await press('#building')
    const order = page.locator('#directory select')
    await order.selectOption('trees')
    const group = page.locator('.directoryTree').nth(1)
    if (touch) await group.tap()
    else await group.click()
    assert.equal(await page.locator('#windows .in-group').count(), 2)
    await wait('#windows .in-group:visible')
    await find.fill('garden-18')
    assert.equal(await page.locator('.directoryDesk').count(), 2)
    assert.equal(await page.locator('#windows .ask').count(), 1)
    await find.press('ArrowDown')
    await wait('.directoryDesk:focus')
    const first = await read('.directoryDesk:focus')
    await page.keyboard.press('ArrowDown')
    assert.notEqual(await read('.directoryDesk:focus'), first)
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await wait('#directory input:focus')
    await find.fill('floor 2 codex')
    assert.match(await read('.directoryDesk'), /Finn/)
    await find.press('Escape')
    assert.equal(await find.inputValue(), '')
    await order.selectOption('floors')
    const ivy = page.locator('.directoryDesk').filter({ hasText: 'Ivy' })
    if (touch) await ivy.tap()
    else await ivy.hover()
    await wait('.peek-related button')
    await wait('.directoryDesk.linked.ask')
    assert.match(await read('#peek'), /Same worktree · Finn/)
    assert.match(await read('#peek'), /Context left 72%/)
    await fit('#peek')
    await press('.peek-related button')
    await wait('#profile h3')
    assert.equal(await read('#profile h3'), 'Finn')
    const portrait = () => page.getAttribute('#profile img', 'src')
    const before = await portrait()
    await press('#profile [data-act=worker]')
    await wait('#worker .fitting')
    const sweater = '#worker label:has(input[value=Rosehip])'
    await press(sweater)
    assert.equal(await read('#worker output'), 'Rosehip')
    await press('#worker [type=submit]')
    assert.ok(before && (await portrait()) !== before)
    await press('#profile [data-act=worker]')
    assert.ok(await page.isChecked('#worker input[value=Rosehip]'))
    await press('#worker [type=reset]')
    assert.equal(await portrait(), before)
    await press('#profile .change-link')
    await wait('.change-paper')
    assert.match(await read('.change-paper'), /7 paths changed/)
    await press('#changes [data-compare]')
    await wait('.change-match')
    await fit('#changes')
    assert.match(await read('.change-match'), /2 paths in common/)
    await page.selectOption('#changes select', { index: 1 })
    assert.equal(await page.locator('.change-match').count(), 0)
    await press('#changes [data-compare]')
    await wait('.change-match')
    assert.match(await read('.change-match'), /No tracked changes/)
    await press('[aria-controls=pull-review]')
    await wait('#pull-number')
    assert.equal(await page.inputValue('#pull-number'), '42')
    await press('#pull-review button.primary')
    await wait('.pull-stamp')
    assert.match(await read('#pull-review'), /Checks in progress/)
    assert.match(await read('#pull-review'), /Review required/)
    await fit('.pull-card')
    await page.fill('#pull-number', '43')
    assert.equal(await page.locator('.pull-stamp').count(), 0)
    await press('#pull-review button.primary')
    await page.locator('#pull-review').getByText('Different commit', { exact: true }).waitFor()
    await press('[aria-controls=local-changes]')
    assert.match(await read('.change-match'), /No tracked changes/)
    await press('.modalHead button')
    await press('[data-act=dismiss]')
    await press('#moreNeeds')
    assert.match(await read('#briefing'), /Blocked/)
    await press('[data-act=story]')
    await wait('.standup-card')
    if (touch) assert.equal(await page.locator('[data-act=pauseTour]').count(), 0)
    else await press('[data-act=pauseTour]')
    assert.match(await read('.standup-card'), /keyboard/)
    await press('#catchup')
    await wait('#profile h3')
    assert.match(await read('#profile'), /Approval requested/)
    await press('[data-act=dismiss]')
    assert.match(await read('#gather'), /Resume standup/)
    await press('#gather')
    await press('[data-act=advance]')
    assert.match(await read('.standup-card'), /month boundaries/)
    await press('[data-act=advance]')
    for (let step = 0; step <= 6; step++) {
      await press('#simulation [data-act=step]')
      await wait('#simulation[data-step="' + step + '"]')
      if (step === 1 || step === 2) {
        if (step === 1) {
          const tag = '#labels .label.message[data-person="0"]'
          await wait(tag)
          assert.equal(await read(tag + ' span'), 'Ivy')
          assert.equal(await read(tag + ' small'), 'Helper · Elias')
          await fit(tag)
        }
        const lead = '#people [data-person="0"]'
        if (touch) await press(lead)
        else await page.hover(lead)
        if (step === 1) {
          await wait('.peek-related button')
          assert.match(await read('#peek'), /Subagent · Elias · Reading/)
        }
        await press('.peek-visit')
        await press('.family summary')
        if (step === 1) {
          await wait('.family [data-peer]')
          await press('.family [data-peer]')
          assert.equal(await read('#profile h3'), 'Elias')
          assert.match(await read('.family'), /Parent · Ivy/)
          await press('.family [data-peer]')
          assert.equal(await read('#profile h3'), 'Ivy')
        } else {
          assert.equal(await page.locator('.family [data-helper-log]').count(), 2)
          await press('.family [data-helper-log]')
          await wait('#journal')
          assert.match(await read('#journal'), /Subagent finished/)
          await press('.modalHead button')
        }
        await press('#profile [data-act=dismiss]')
      }
      if (step === 3) await wait('[data-act=follow]')
      if (step === 4) await wait('#catchup[data-visit]')
    }
    if (!touch) await checkSound(page)
    const saved = () => page.evaluate(() => localStorage.getItem('atelier:canopy-public-demo'))
    const beforeLink = await saved()
    const publicURL = await page.evaluate(async () => (await import('./postcards.js')).postcards[1].link)
    // Open the shared link in a fresh document with this recipient’s existing storage.
    await page.goto('about:blank')
    await page.goto(url + new URL(publicURL).hash)
    await wait('#light[title*="SoCal"]')
    assert.equal(await read('#season'), 'Summer')
    assert.equal(await saved(), beforeLink)
    await page.keyboard.press('z')
    await wait('#quiet-exit')
    assert.equal(await page.isVisible('#quiet-need'), false)
    await page.keyboard.press('z')
    await wait('#quiet:focus')
    await press('#projectSwitch')
    await press('[data-campus]')
    await wait('#campus [data-site="1"]')
    assert.equal(await page.locator('#campus canvas').count(), 1)
    assert.equal(await page.locator('#campus [data-survey]').count(), 0)
    await fit('.campus-dock')
    await page.keyboard.press('Escape')
    await wait('#stage #scene')
    await page.goto('about:blank')
    await page.goto(url + '#campus')
    await wait('#campus [data-site="1"]')
    await page.locator('[data-site="0"]').focus()
    await key('ArrowRight')
    await wait('[data-site="1"]:focus')
    await key('ArrowRight')
    await wait('[data-site="2"]:focus')
    await fit('[data-site="2"] .campus-pin')
    await press('[data-site="2"]')
    await wait('#light[title*="New England"]')
    await press('#light')
    assert.equal(await read('#forecast'), 'Snow')
    assert.equal(await saved(), beforeLink)
    await page.goto('about:blank')
    await page.goto(url + '#firstday')
    await wait('#first-day[data-step="1"]')
    if (touch) await press('#catchup[data-visit]')
    else await key('n')
    await wait('#first-day[data-step="2"]')
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())))
    await fit('#profile .change-link')
    await press('#profile .change-link')
    await wait('#changes [data-step="3"]')
    await press('[aria-controls=pull-review]')
    await wait('#changes [data-step="4"]')
    await page.fill('#pull-number', '99')
    await press('#pull-review button.primary')
    await wait('#changes [data-step="4"]')
    await page.fill('#pull-number', '42')
    await press('#pull-review button.primary')
    await wait('#changes [data-step="5"]')
    await press('#changes .first-day button')
    await wait('#profile .change-link')
    assert.equal(await page.isVisible('#first-day'), false)
    assert.equal(await page.locator('[data-lesson]').count(), 0)
    assert.equal(await saved(), beforeLink)
    assert.deepEqual(issues, [])
    console.log(
      touch ? 'Phone, touch and reduced motion passed.' : 'Laptop, hover and camera movement passed.',
    )
  } finally {
    await page.close()
  }
}

const site = values.published ? { url: published } : await preview()
let browser
try {
  browser = await chromium.launch({ channel: values.channel, headless: true })
  for (const touch of [false, true]) await check(browser, site.url, touch)
} finally {
  await browser?.close()
  site.close?.()
}
