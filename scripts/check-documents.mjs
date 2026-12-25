// Pages and notes from a made-up project, opened in the office through its
// real routes. One page does its best to get out of its frame.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { pretendPointer } from './pretend-pointer.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' }, only: { type: 'string' } } })
const home = await mkdtemp(join(await realpath(tmpdir()), 'garden-documents-check-'))
const previous = process.env.GARDEN_OFFICE_HOME
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
const root = join(home, 'Orchard')
await mkdir(join(root, 'docs'), { recursive: true })
// Anything that arrives here got out.
const reached = []
const away = createServer((req, res) => {
  reached.push(req.url)
  res.end()
})
await new Promise((done) => away.listen(0, '127.0.0.1', done))
const elsewhere = 'http://127.0.0.1:' + away.address().port + '/'

const hostile = `<!doctype html><link rel="stylesheet" href="report.css"><h1>Harvest report</h1>
<p id="out">waiting</p><button onclick="this.textContent='Pressed'">Press</button>
<img id="near" src="docs/growth.svg" width="180"><script src="${elsewhere}cdn.js"></script><script src="report.js"></script>
<script>(async () => {
  const seen = {}
  const attempt = async (name, run) => { try { seen[name] = String(await run()) } catch (e) { seen[name] = 'refused' } }
  await attempt('office', () => parent.document.title)
  await attempt('address', () => parent.location.href)
  await attempt('fetch', () => fetch('${elsewhere}fetch').then(() => 'reached'))
  await attempt('self', () => fetch(location.href).then(() => 'reached'))
  await attempt('api', () => fetch('/api/project', { mode: 'no-cors' }).then(() => 'reached'))
  await attempt('store', () => localStorage.length)
  await attempt('window', () => window.open('${elsewhere}window') ? 'reached' : 'refused')
  await attempt('image', () => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok('reached'); i.onerror = no; i.src = '${elsewhere}image' }))
  await attempt('top', () => { top.location.href = '${elsewhere}top'; return 'tried' })
  await attempt('worker', () => new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob(['postMessage(1)']))); w.onmessage = () => ok('reached'); w.onerror = no }))
  const form = document.body.appendChild(document.createElement('form'))
  form.action = '${elsewhere}form'; form.submit()
  const frame = document.body.appendChild(document.createElement('iframe'))
  frame.src = '${elsewhere}frame'
  seen.referrer = document.referrer || 'none'
  seen.beside = String(window.beside)
  out.textContent = JSON.stringify(seen)
  setTimeout(() => { location.href = '${elsewhere}leave?' + encodeURIComponent(location.href) }, 900)
})()</script>`
await Promise.all([
  writeFile(join(root, 'report.html'), hostile),
  writeFile(join(root, 'report.css'), 'h1 { color: rgb(180, 40, 60) }'),
  writeFile(join(root, 'report.js'), 'window.beside = true'),
  writeFile(join(root, 'still.html'), '<h1>Still life</h1><style>body{background:#fff7e8}</style>'),
  writeFile(join(root, 'README.md'), '# Orchard\n\nA made-up project.'),
  writeFile(
    join(root, 'docs', 'growth.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 120"><rect width="400" height="120" rx="14" fill="#e3efdf"/><path d="M20 90C90 20 150 110 220 50S340 60 380 20" fill="none" stroke="#2f7557" stroke-width="5"/></svg>',
  ),
  writeFile(
    join(root, 'docs', 'plan.md'),
    [
      '---', 'owner: Fern', '---', '# Orchard plan', '',
      '<!-- hidden --><p align="center"><img src="growth.svg" alt="Growth" onerror="window.escaped = 1"></p>', '',
      'Start with [our goals](#our-goals), [the readme](../README.md) or [the site](https://example.invalid/orchard).', '',
      '<script>window.escaped = 1</script>', '', '![Away](' + elsewhere + 'markdown.png)', '',
      '| Row | Trees |', '| :-- | --: |', '| North | 12 |', '| South | 9 |', '',
      '~~~mermaid', 'flowchart TD', 'A[Plant] --> B[Pick]', '~~~', '',
      ...Array.from({ length: 24 }, (_, i) => 'Paragraph ' + (i + 1) + '. The trees along the north wall get their light late in the day.\n'),
      '## Our goals', '', '- [x] Plant the north row', '- [ ] Paint the gate',
    ].join('\n'),
  ),
])
const reply = [
  'I wrote docs/plan.md and `report.html`. There is also docs/lost.md, ../secret.md and example.invalid/docs/other.md.', '',
  '```html', '<h1 id="hi">Hello</h1><script>hi.append(" there")</script>', '```',
].join('\n')
const conversationAdapters = {
  find: async (provider) => ({ file: 'synthetic-' + provider, stamp: 'fixture' }),
  async open(_provider, { emit }) {
    emit({ type: 'ready', hostId: randomUUID() })
    return {
      async send() {
        emit({ type: 'text', text: reply })
        emit({ type: 'done' })
      },
      async interrupt() {},
      async respond() {},
      async close() {},
    }
  },
}

async function visit(browser, touch) {
  const app = await startServer({ projectPath: root, conversationAdapters })
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 820 }
  const page = await browser.newPage({
    viewport, hasTouch: touch, isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('dialog', (dialog) => issues.push('dialog ' + dialog.message()))
  page.setDefaultTimeout(14000)
  const click = (target) => (touch ? page.locator(target).first().tap() : page.locator(target).first().click())
  const shot = async (name) =>
    values.shots && (await page.screenshot({ path: join(values.shots, (touch ? 'phone-' : 'desk-') + name + '.png') }))
  const closed = () => page.locator('#document').waitFor({ state: 'detached' })
  const fits = async () => {
    const box = await page.locator('#document').boundingBox()
    assert.ok(box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1)
    assert.ok(await page.locator('#paper').evaluate((el) => el.scrollWidth <= el.clientWidth + 2), 'the page scrolls sideways')
  }
  try {
    await page.goto(app.url)
    await click('#add-chat')
    await click('label[data-provider=claude]')
    await click('[data-preview]')
    await click('[data-trust]')
    await click('[data-open]')
    await page.waitForSelector('#conversation .cv-entry textarea:enabled')
    await page.fill('.cv-entry textarea', 'Write the plan')
    await click('[data-chat=send]:enabled')
    await page.waitForSelector('.cv-text [data-document]')
    const names = await page.locator('.cv-text [data-document]').evaluateAll((all) => all.map((el) => el.dataset.document))
    assert.deepEqual(names, ['docs/plan.md', 'report.html', 'docs/lost.md', '../secret.md'])
    assert.equal(await page.locator('.cv-text [data-web-link]').count(), 1)
    await shot('reply')

    // A document, with its own pictures, places and links.
    await click('[data-document="docs/plan.md"]')
    await page.waitForSelector('#paper h2:text-is("Orchard plan")')
    await page.waitForFunction(() => document.querySelector('#paper img')?.naturalWidth > 0)
    await fits()
    await shot('plan')
    assert.equal(await page.locator('#paper :is(script, iframe, a)').count(), 0)
    assert.match(await page.innerText('#paper'), /Picture not shown · Away/)
    assert.equal(await page.locator('#paper .cv-drawing').count(), 1)
    await click('#paper .ws-here')
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Our goals')
    const place = await page.locator('#paper').evaluate((el) => el.scrollTop)
    assert.ok(place > 300)
    await page.locator('#paper [data-document]').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await click('#paper [data-document]')
    await page.waitForSelector('#paper h2:text-is("Orchard")')
    await click('#document [data-doc=back]')
    await page.waitForSelector('#paper h2:text-is("Orchard plan")')
    await click('#document [data-doc=park]')
    await page.waitForSelector('#conversation .ws-return')
    assert.equal(await page.locator('#document').count(), 0)

    // Files that aren't there, or aren't ours.
    for (const [name, words] of [['docs/lost.md', 'No file by that name'], ['../secret.md', 'Outside this folder']]) {
      await click('[data-document="' + name + '"]')
      await page.waitForSelector('#paper h2:text-is("' + words + '")')
      await click('#document [data-doc=close]')
      await closed()
    }

    // A page that runs waits to be asked, then stays in its frame.
    await click('[data-document="report.html"]')
    await page.waitForSelector('#paper h2:text-is("This page runs code")')
    await shot('ask')
    await click('#paper button:text-is("Only show it")')
    const frame = page.frameLocator('#paper iframe')
    await frame.locator('h1').waitFor()
    assert.equal(await frame.locator('h1').evaluate((el) => getComputedStyle(el).color), 'rgb(180, 40, 60)')
    assert.equal(await frame.locator('#out').textContent(), 'waiting')
    await click('#document [data-doc=reload]')
    await click('#paper button:text-is("Open and run")')
    await frame.locator('#out:has-text("office")').waitFor()
    const seen = JSON.parse(await frame.locator('#out').textContent())
    assert.deepEqual(seen, {
      office: 'refused', address: 'refused', fetch: 'refused', self: 'refused', api: 'refused', store: 'refused',
      window: 'refused', image: 'refused', top: 'refused', worker: 'refused', referrer: 'none', beside: 'true',
    })
    assert.match(await page.innerText('#document .ws-note'), /load from the internet/)
    await shot('report')
    await page.waitForTimeout(1500)
    assert.ok(page.url().startsWith(app.url), 'the office stays where it is')
    assert.deepEqual(reached, [])
    await page.keyboard.press('Escape')
    await closed()

    // A page written into the reply itself.
    await click('.cv-code-bar button:has-text("View as page")')
    await click('#paper button:text-is("Open and run")')
    await frame.locator('h1:text-is("Hello there")').waitFor()
    await click('#document [data-doc=close]')
    await closed()

    // Everything there is to read in the folder.
    await click('[data-chat=pages]')
    await page.waitForSelector('.paper-list')
    assert.equal(await page.locator('.paper-list button').count(), 4)
    await fits()
    await shot('list')
    await click('.paper-list [data-document="still.html"]')
    await frame.locator('h1:text-is("Still life")').waitFor()
    await click('#document [data-doc=back]')
    await page.waitForSelector('.paper-list')
    await click('#document [data-doc=close]')
    await closed()

    // Set aside earlier, and still open at the same place.
    await click('#conversation .ws-return')
    await page.waitForSelector('#paper h2:text-is("Orchard plan")')
    await click('#paper [data-web-link]')
    await page.waitForSelector('#workspace[open] :text("https://example.invalid/orchard")')
    await page.keyboard.press('Escape')
    await page.locator('#workspace').waitFor({ state: 'detached' })
    await page.waitForSelector('#conversation .ws-return')
    assert.equal(await page.evaluate(() => window.escaped), undefined)
    assert.deepEqual(issues, [])
    console.log((touch ? 'Phone' : 'Desk') + ' passed')
  } catch (error) {
    if (values.shots) await page.screenshot({ path: join(values.shots, 'failed.png') }).catch(() => {})
    console.error(issues)
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}

// The bookcase opens the same list from above, by key and on foot.
async function bookcase(browser, region) {
  const app = await startServer({ projectPath: root })
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  await pretendPointer(page)
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.setDefaultTimeout(14000)
  await page.route('**/studio.js', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace(/\r\n/g, '\n')
    const at = '  views = viewPicker({'
    assert.ok(body.includes(at))
    await route.fulfill({ response, body: body.replace(at, '  globalThis.visit = { at: () => walk.at, pick: (x, y) => engine.pick(x, y), region: (name) => { options.region = name; landscape.update() } }\n' + at) })
  })
  const listed = async () => {
    await page.waitForSelector('.paper-list button')
    assert.equal(await page.locator('.paper-list button').count(), 4)
  }
  const shot = async (name) => {
    if (!values.shots) return
    await page.waitForTimeout(900)
    await page.screenshot({ path: join(values.shots, name + '-' + region + '.png') })
  }
  const gone = () => page.locator('#document').waitFor({ state: 'detached' })
  try {
    await page.goto(app.url)
    await page.waitForFunction(() => globalThis.visit && document.querySelector('#loading')?.hidden)
    await page.evaluate((name) => globalThis.visit.region(name), region)
    await page.waitForTimeout(1500)
    // Where a click on the picture lands, in 10 pixel steps.
    const seen = await page.evaluate(() => {
      const canvas = document.querySelector('canvas')
      const box = canvas.getBoundingClientRect()
      const found = {}
      for (let y = 5; y < box.height; y += 10)
        for (let x = 5; x < box.width; x += 10) {
          if (document.elementFromPoint(box.x + x, box.y + y) !== canvas) continue
          const hit = globalThis.visit.pick(x, y)
          const key = hit?.action ?? (hit ? 'desk' : 'none')
          ;(found[key] ??= []).push([box.x + x, box.y + y])
        }
      return found
    })
    const books = seen.library ?? []
    assert.ok(books.length > 8, region + ': the bookcase is hard to select, ' + books.length + ' of ' + Object.values(seen).flat().length)
    assert.ok(books.length < 260, region + ': the bookcase takes too much of the view, ' + books.length)
    if (region === 'cascadia') assert.ok(seen.tend?.length > 1, 'the fire can still be tended')
    const [x, y] = books[Math.floor(books.length / 2)]
    await page.mouse.move(x, y)
    await shot('bookcase')
    await page.mouse.click(x, y)
    await listed()
    await shot('bookcase-list')
    await page.keyboard.press('Escape')
    await gone()
    await page.keyboard.press('d')
    await listed()
    await page.keyboard.press('Escape')
    await gone()

    await page.keyboard.press('i')
    await page.waitForFunction(() => globalThis.visit.at()?.mode === 'walking')
    await page.keyboard.press('g')
    await page.fill('#walk-list input', 'Bookcase')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('.walk-focus.on span')?.textContent.includes('Read the project'))
    await shot('bookcase-foot')
    const was = await page.evaluate(() => globalThis.visit.at())
    await page.keyboard.press('e')
    await listed()
    await page.locator('.paper-list [data-document="docs/plan.md"]').click()
    await page.waitForSelector('#paper h2:text-is("Orchard plan")')
    await page.keyboard.press('Escape')
    await gone()
    await page.waitForFunction(() => globalThis.visit.at()?.mode === 'walking')
    const now = await page.evaluate(() => globalThis.visit.at())
    assert.ok(Math.hypot(now.x - was.x, now.z - was.z) < 0.05, 'reading moved the visitor')
    assert.deepEqual(issues, [])
    console.log(region + ' bookcase passed, ' + books.length + ' places')
  } catch (error) {
    if (values.shots) await page.screenshot({ path: join(values.shots, 'failed-' + region + '.png') }).catch(() => {})
    console.error(region, issues)
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}

let browser
try {
  if (values.shots) await mkdir(values.shots, { recursive: true })
  browser = await chromium.launch({ channel: values.channel })
  if (values.only !== 'bookcase') await Promise.all([visit(browser, false), visit(browser, true)])
  if (values.only !== 'pages') await Promise.all(['cascadia', 'atlantic', 'socal'].map((region) => bookcase(browser, region)))
} finally {
  await browser?.close()
  away.close()
  if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = previous
  await rm(home, { recursive: true, force: true })
}
