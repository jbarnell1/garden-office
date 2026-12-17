// Optional, run outside the dependency-free unit suite. Only visit the
// fictional Pages build, never the user's private viewer or desktop links.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { chromium, firefox, webkit } from 'playwright'

const { values } = parseArgs({
  options: {
    channel: { type: 'string' },
    engine: { type: 'string', default: 'chromium' },
    published: { type: 'boolean' },
    'base-url': { type: 'string' },
  },
})
const engines = { chromium, firefox, webkit }
if (!Object.hasOwn(engines, values.engine) || (values.channel && values.engine !== 'chromium'))
  throw new Error('Use --engine chromium, firefox or webkit. Only Chromium supports --channel.')
function staticBase(value) {
  const url = new URL(value)
  if (
    values.published ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error(
      'Use --base-url with one static site root, without credentials, queries, fragments or --published.',
    )
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.href
}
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
    const { recordPlayer } = await import('./turntable.js')
    const { climate } = await import('./climate.js')
    const values = []
    for (const [region, sky, mode = 'weather'] of [
      ['cascadia', 'clear'],
      ['socal', 'clear'],
      ['atlantic', 'clear'],
      ['cascadia', 'rain'],
      ['atlantic', 'snow'],
      ...['cascadia', 'socal', 'atlantic'].flatMap((region) => [
        [region, 'clear', 'music'],
        [region, 'rain', 'both'],
      ]),
    ]) {
      const seconds = mode === 'weather' ? 3 : 12
      const ctx = new OfflineAudioContext(2, 44100 * seconds, 44100)
      if (mode !== 'music') windowMix(ctx, climate({ region, sky, minutes: 720, season: 'Winter' }), 100)
      if (mode !== 'weather') {
        const music = recordPlayer(ctx, ctx.destination)
        music.level(100)
        for (let t = 0, bar = 0; t < seconds; bar++) t += music.schedule(region, bar, t)
      }
      const audio = await ctx.startRendering()
      for (const channel of [0, 1]) {
        const peak = audio.getChannelData(channel).reduce((max, v) => Math.max(max, Math.abs(v)), 0)
        values.push({ region, sky, mode, channel, peak })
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
    if (
      req.method() === 'GET' &&
      req.url().startsWith(url) &&
      !req.url().slice(url.length).startsWith('api/')
    )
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
    // Fresh example, before any layout or camera edits. Tap the sprout
    // on reception itself. The first canvas focus must keep the card open.
    await page.goto(url)
    await wait('#labels .label')
    if (touch) {
      await page.touchscreen.tap(86, 304)
      await wait('#peek-name')
      assert.equal(await read('#peek-name'), 'Maya')
      await fit('#peek')
      await page.touchscreen.tap(86, 304)
    } else {
      // The front desk stays Maya's while she gets coffee.
      await press('[data-clip=coffee]')
      await page.locator('#timeline').fill('525')
      await wait('#state0:has-text("Coffee break")')
      await page.mouse.move(241, 426)
      await wait('#peek-name')
      assert.equal(await read('#peek-name'), 'Maya')
      await page.mouse.click(241, 426)
    }
    await wait('#profile h3')
    assert.equal(await read('#profile h3'), 'Maya')
    await page.goto('about:blank')
    await page.goto(url + '#morning')
    await wait('#catchup[data-visit]')
    const audio = await page.evaluate(() => !!(window.AudioContext || window.webkitAudioContext))
    const key = (name) => page.keyboard.press(name)
    // WebKit dispatches the dialog's cancel action asynchronously.
    const closeSheet = async () => {
      await key('Escape')
      await page.waitForSelector('#sheet[open]', { state: 'detached' })
    }
    await key('p')
    await wait('#planning-board [data-tracking]:has-text("2 commits behind")')
    await closeSheet()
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
    await closeSheet()
    await press('[data-act=worktreeOverview]')
    await press(current + ' summary')
    await press(current + ' [data-tree-visit]:has-text("Finn")')
    await wait('#profile h3')
    assert.equal(await read('#profile h3'), 'Finn')
    await key('Escape')
    await key('?')
    await fit('#shortcuts .shortcut-list')
    assert.equal(await page.locator('#shortcuts [data-command=companion]').count(), 0)
    const action = '#shortcuts input[type=search]'
    await page.fill(action, 'shared git')
    await key('ArrowDown')
    await wait('[data-command=worktreeOverview]:focus')
    await key('Escape')
    assert.equal(await page.inputValue(action), '')
    await page.fill(action, 'weather')
    await key('Enter')
    await wait('#forecast')
    await closeSheet()
    await key('?')
    await page.uncheck('#keys')
    await closeSheet()
    await key('z')
    assert.equal(await page.isVisible('#quiet-exit'), false)
    await press('#more')
    await press('#displayOptions [data-command=guide]')
    await page.check('#keys')
    await closeSheet()
    await key('w')
    await wait('#tree-overview .tree-card')
    await closeSheet()
    await key('h')
    await wait('#journal')
    await closeSheet()
    await key('n')
    await wait('#profile h3')
    assert.equal(await read('#profile h3'), 'Finn')
    await key('j')
    await wait('#profile h3')
    assert.notEqual(await read('#profile h3'), 'Finn')
    await key('k')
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
    if (touch) await press('[data-season=Winter]')
    else await page.locator('[data-season=Winter]').press('Enter')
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
    if (audio) {
      await wait('#volume')
      assert.equal(await page.locator('#station').count(), 0)
      assert.equal(await page.isVisible('#musicVolume'), false)
      await page.locator('#volume').press('ArrowRight')
      assert.equal(await read('#soundLevel output'), '33%')
      await press('[data-sky=rain]')
      assert.equal(await read('#soundTitle'), 'Rain on glass')
      assert.equal(await page.inputValue('#volume'), '33')
      await press('#listen')
      await press('#visitRecords')
      await wait('#recordDeck[data-ready]')
      const power = '[data-stereo=power]'
      const knob = '[data-stereo=volume]'
      for (const id of ['power', 'cascadia', 'socal', 'atlantic', 'volume']) {
        const button = page.locator('[data-stereo=' + id + ']')
        const hit = await button.evaluate((b) => {
          const { x, y, width, height } = b.getBoundingClientRect()
          return width >= 44 && height >= 44 && document.elementFromPoint(x + width / 2, y + height / 2) === b
        })
        assert.ok(hit, id + ' must be a distinct touch target')
      }
      assert.equal(await page.getAttribute(power, 'aria-pressed'), 'false')
      if (!touch) {
        const { x, y, width, height } = await page.locator(knob).boundingBox()
        await page.mouse.move(x + width / 2, y + height / 2)
        await page.mouse.down()
        await page.mouse.move(x + width / 2, y + height / 2 - 32, { steps: 5 })
        await page.mouse.up()
        assert.equal(await page.isVisible('#recordMix'), false)
        assert.equal(await page.inputValue('#musicVolume'), '82')
        await page.locator(knob).press('ArrowDown')
        assert.equal(await page.inputValue('#musicVolume'), '81')
      }
      await press('[data-stereo=socal]')
      assert.equal(await page.getAttribute(power, 'aria-pressed'), 'false')
      assert.equal(await page.getAttribute('[data-stereo=socal]', 'aria-pressed'), 'true')
      await press(power)
      assert.equal(await page.getAttribute(power, 'aria-pressed'), 'true')
      await press(knob)
      await page.locator('#musicVolume').press('ArrowLeft')
      assert.equal(await page.inputValue('#musicVolume'), touch ? '61' : '80')
      await page.locator('#windowVolume').press('Home')
      assert.equal(await page.isChecked('#followRegion'), false)
      await page.check('#followRegion')
      assert.equal(await page.getAttribute('[data-stereo=cascadia]', 'aria-pressed'), 'true')
      await page.check('#backgroundMusic')
      await key('Escape')
      assert.equal(await page.isVisible('#recordMix'), false)
      await press('#leaveDeck')
      await key('l')
      await press('[data-region=socal]')
      assert.match(await page.getAttribute('#light', 'aria-label'), /Playing Courtyard Air$/)
      await closeSheet()
      await key('r')
      await wait('#recordDeck[data-ready]')
      await press('[data-stereo=atlantic]')
      await press(knob)
      assert.equal(await page.isChecked('#backgroundMusic'), true)
      await press('#closeMix')
      await closeSheet()
      await key('l')
      await press('[data-region=cascadia]')
      assert.match(await page.getAttribute('#light', 'aria-label'), /Playing Glass Floats$/)
      assert.equal(await page.inputValue('#volume'), '0')
      await closeSheet()
      await key('r')
      await wait('#recordDeck[data-ready]')
      await page.evaluate(() => window.dispatchEvent(new Event('garden-sound-stop')))
      assert.equal(await page.getAttribute(power, 'aria-pressed'), 'false')
      await press(power)
      await press(knob)
      assert.equal(await page.isChecked('#backgroundMusic'), false)
      await press('#closeMix')
      await closeSheet()
      await key('m')
      await key('m')
      await key('l')
      await wait('#listen')
    } else {
      await wait('#soundTitle:has-text("Audio unavailable")')
      console.log('Web Audio unavailable. Verified silent fallback.')
    }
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
    await press('#weekdays')
    await press('#deferStandup')
    assert.equal(await page.isChecked('#weekdays'), true)
    assert.equal(await page.isChecked('#deferStandup'), true)
    await fit('#displayOptions')
    await press('[data-clear=daily]')
    assert.equal(await page.isVisible('#weekdays'), false)
    assert.equal(await page.inputValue('#daily'), '')
    await fit('#displayOptions')
    await press('.modalHead button')
    await press('#projectSwitch')
    await wait('#projectShelf .officeCard')
    await fit('#projectShelf')
    assert.match(await read('#projectShelf [aria-current]'), /Morning return/)
    assert.equal(await page.locator('#projectShelf [data-folder],#projectShelf [data-forget]').count(), 0)
    assert.equal(await page.locator('#projectShelf [data-office]').count(), 6)
    await wait('#projectShelf [data-office="#iris"]')
    await wait('#projectShelf [data-office="#conversation"]')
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
    await press('[data-furnish]')
    await wait('#furnishings #scene')
    await fit('.furnish-panel')
    assert.equal(await page.locator('[data-room-spot]').count(), 4)
    await press('[data-spot=gallery]')
    await press('[data-piece=vinyl]')
    await press('[data-spot=nook]')
    await press('[data-piece=indigo]')
    await press('[data-use]')
    await wait('#layoutEditor')
    assert.equal(await page.inputValue('#floorName'), 'Unapplied')
    await press('[data-furnish]')
    await wait('[data-piece=vinyl][aria-pressed=true]')
    await press('[data-original]')
    await key('Escape')
    await wait('#layoutEditor')
    await press('[data-furnish]')
    await wait('[data-piece=vinyl][aria-pressed=true]')
    await press('[data-back]')
    await wait('#stage #scene')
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
        await wait('.peek-visit')
        assert.equal(await read('#peek-name'), 'Ivy')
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
    if (!touch && (await page.evaluate(() => !!window.OfflineAudioContext))) await checkSound(page)
    const saved = () => page.evaluate(() => localStorage.getItem('atelier:canopy-public-demo'))
    const beforeLink = await saved()
    const publicURL = await page.evaluate(async () => (await import('./postcards.js')).postcards[1].link)
    // Open the shared link in a fresh document with this recipient’s existing storage.
    await page.goto('about:blank')
    await page.goto(url + new URL(publicURL).hash)
    await wait('#light[title*="SoCal"]')
    assert.equal(await read('#season'), 'Summer')
    assert.equal(await saved(), beforeLink)
    await press('#edit')
    await press('[data-furnish]')
    await wait('#furnishings #scene')
    await press('[data-room-spot=gallery]')
    await press('[data-piece=model]')
    await press('[data-spot=planter]')
    await press('[data-piece=lanterns]')
    await press('[data-use]')
    await press('#layoutEditor [data-act=apply]')
    await wait('#stage #scene')
    await press('#edit')
    await press('[data-furnish]')
    await wait('[data-piece=model][aria-pressed=true]')
    await press('[data-spot=planter]')
    await wait('[data-piece=lanterns][aria-pressed=true]')
    await press('[data-back]')
    await closeSheet()
    await wait('#stage #scene')
    assert.equal(await saved(), beforeLink)
    // Wardrobe and portraits use the example cast, even in a shared office.
    await press('#people [data-person="0"]')
    if (touch) await press('.peek-visit')
    await press('#profile [data-act=worker]')
    await press('#worker .skeins label:nth-child(4)')
    await press('#worker button[type=submit]')
    await press('#profile [data-act=portrait]')
    await press('[data-pose=cat]')
    await page.selectOption('#portrait-studio select', 'atlantic')
    await wait('#portrait-studio[aria-busy=false] img[alt*="New England"]')
    const photo = page.locator('.portrait-frame img')
    assert.deepEqual(
      await photo.evaluate(async (img) => {
        await img.decode()
        return [img.naturalWidth, img.naturalHeight]
      }),
      [1200, 1200],
    )
    await fit('.portrait-actions')
    await closeSheet()
    await press('#profile [data-act=dismiss]')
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
    await page.goto(url + '#iris')
    await wait('[data-brief-answer]:has-text("Canopy 1.4")')
    await fit('[data-brief]')
    await press('[data-brief-ask]')
    await wait('[data-brief-answer]:has-text("9:59")')
    await wait('[data-brief-source] p')
    await press('[data-brief-plan]')
    await wait('[data-brief-proposal]:has-text("Canopy 1.4")')
    await press('[data-brief-next]')
    assert.equal(await page.isVisible('[data-brief-proposal]'), false)
    await wait('[data-brief-answer]:has-text("Canopy 1.3")')
    await press('[data-period=week]')
    await wait('[data-brief-answer]:has-text("Canopy 1.4")')
    await fit('[data-brief]')
    assert.equal(await page.locator('[data-resident-start]').count(), 0)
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
    await press('#profile .change-link')
    await press('[aria-controls=pull-review]')
    await press('#pull-review button.primary')
    await press('#pull-review [data-follow]')
    await press('#pull-review [data-next-pull]')
    assert.match(await read('.pull-update'), /6 to 7/)
    await closeSheet()
    await press('#profile [data-act=dismiss]')
    await press('#gather')
    if (!touch) await press('.standup-card [data-act=pauseTour]')
    await press('.standup-card [data-act=advance]')
    await press('.standup-card [data-act=advance]')
    await wait('[data-act=reviewDesk]')
    assert.match(await read('.standup-card'), /Example review/)
    await press('[data-act=reviewDesk]')
    await wait('#pull-review .pull-update')
    await press('#changes [data-stop-pull]')
    await closeSheet()
    assert.equal(await page.isVisible('[data-act=reviewDesk]'), false)
    assert.equal(await saved(), beforeLink)
    await page.goto('about:blank')
    await page.goto(url + '#inside')
    await wait('.inside-story')
    assert.match(await read('.inside-story'), /fictional cast/)
    const internal = !!values['base-url'] && !(await page.locator('.inside-source').getAttribute('href'))
    if (internal) assert.match(await read('.inside-source'), /[a-f0-9]{7}/)
    else assert.match(await page.locator('.inside-source').getAttribute('href'), /commit\/41da90c/)
    if (!touch) {
      await key('p')
      await wait('.inside-story [aria-label="Resume replay"]')
    }
    await key('j')
    assert.match(await read('.inside-story'), /2 of 3/i)
    await key('k')
    assert.match(await read('.inside-story'), /1 of 3/i)
    await key('?')
    await wait('#shortcuts [data-command=nextCaption]')
    assert.equal(await page.isDisabled('#shortcuts [data-command=prevCaption]'), true)
    await closeSheet()
    await press('.inside-story [data-act=advance]')
    assert.match(await read('.inside-story'), /2 of 3/i)
    await press('.inside-story [data-act=advance]')
    assert.match(await read('.inside-story'), /3 of 3/i)
    if (internal) {
      if (await page.locator('.inside-story [data-followup]').count()) {
        await press('.inside-story [data-followup]')
        await wait('.inside-story')
        assert.match(await read('.inside-story'), /1 of 3/i)
      }
      if (await page.locator('.inside-story [data-act=chapters]').count()) {
        await press('.inside-story [data-act=chapters]')
        await wait('#chapters [aria-current=true]')
        assert.ok((await page.locator('#chapters button').count()) > 1)
        await closeSheet()
      }
      await press('.inside-story [data-act=leave]')
    } else {
      await press('.inside-story [data-act=worktreeOverview]')
      await wait('#tree-overview .tree-card')
      assert.match(await read('#tree-overview'), /2 shared/)
      await closeSheet()
      assert.equal(await page.isVisible('.inside-story'), false)
      assert.equal(await saved(), beforeLink)
      await page.goto('about:blank')
      await page.goto(url + '#inside=records')
      await wait('.inside-story')
      await press('.inside-story [data-act=chapters]')
      await wait('[data-chapter="#inside=records"][aria-current=true]')
      await press('[data-chapter="#inside=records"]')
      await press('.inside-story [data-act=advance]')
      await press('.inside-story [data-act=advance]')
      await press('.inside-story [data-act=tryRecords]')
      await wait('#recordDeck[data-ready]')
      assert.equal(await page.getAttribute('[data-stereo=power]', 'aria-pressed'), 'false')
      await closeSheet()
      assert.equal(await page.isVisible('.inside-story'), false)
      assert.equal(await saved(), beforeLink)
    }
    // A song link borrows the postcard for this visit. Swapping the
    // record keeps the room in place and waits for the power button.
    await page.goto(url + '#listen=socal')
    await wait('#recordDeck[data-ready] [data-stereo=socal][aria-pressed=true]')
    await press('[data-stereo=atlantic]')
    assert.equal(await page.getAttribute('[data-stereo=power]', 'aria-pressed'), 'false')
    await closeSheet()
    await wait('#light[title*="SoCal"]')
    assert.equal(await read('#season'), 'Summer')
    await press('#light')
    await press('[data-region=atlantic]')
    await closeSheet()
    await wait('#light[title*="New England"]')
    assert.equal(await saved(), beforeLink)
    // The cat's outing is an example. A quiet phone can still seek directly
    // to her nap, and leaving the close-up keeps the playhead and local layout.
    await page.goto(url + '#marmalade')
    await wait('[data-clip=marmalade][aria-pressed=true]')
    await wait('#percent:has-text("Room")')
    await page.locator('#timeline').fill('750')
    await wait('#phase:has-text("A little nap")')
    await press('#percent')
    await wait('[data-act=director][aria-pressed=false]')
    assert.equal(await read('#phase'), 'A little nap')
    await key('c')
    await wait('#scene[aria-label^="Window seat"]:focus')
    await wait('#percent:has-text("Room")')
    await key('Enter')
    if (!touch) {
      await wait('[data-act=director][aria-pressed=true]')
      await wait('#phase:has-text("Waking up")')
      await key('c')
    } else assert.equal(await read('#phase'), 'A little nap')
    await key('Escape')
    await zoomIs('100%')
    assert.equal(await saved(), beforeLink)
    assert.deepEqual(issues, [])
    console.log(
      touch ? 'Phone, touch and reduced motion passed.' : 'Laptop, hover and camera movement passed.',
    )
  } finally {
    await page.close()
  }
}

const site =
  values['base-url'] !== undefined
    ? { url: staticBase(values['base-url']) }
    : values.published
      ? { url: published }
      : await preview()
let browser
try {
  browser = await engines[values.engine].launch({ channel: values.channel, headless: true })
  for (const touch of [false, true]) await check(browser, site.url, touch)
} finally {
  await browser?.close()
  site.close?.()
}
