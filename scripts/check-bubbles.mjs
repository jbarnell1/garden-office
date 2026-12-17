// Real artwork and personal chat flow using a fictional provider in a
// disposable project. No provider binaries or credentials are consulted.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'boolean' } } })
const files = await assembleSite()
const browser = await chromium.launch({ channel: values.channel })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-bubbles-'))
const home = process.env.GARDEN_OFFICE_HOME
const bubble = '#labels .aside-note'
const shot = async (page, name) => {
  if (!values.shots) return
  await page.evaluate(async () => {
    const tags = document.querySelectorAll('#labels .aside-note, #peek')
    const fades = [...tags].flatMap((el) => el.getAnimations({ subtree: true }))
    await Promise.allSettled(
      fades.filter((a) => a.effect.getTiming().iterations === 1).map((a) => a.finished),
    )
  })
  await page.screenshot({ path: '.tmp/bubbles-' + name + '.png' })
}

async function example(touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 }
  const { page, base, issues } = await fixturePage(browser, files, viewport, touch)
  page.setDefaultTimeout(15500)
  try {
    await page.goto(base)
    await page.waitForSelector(bubble)
    const tag = page.locator(bubble)
    assert.equal(await tag.count(), 1)
    const label = await tag.getAttribute('aria-label')
    assert.match(await tag.locator('small').innerText(), /…$/)
    await shot(page, viewport.width)
    if (touch) {
      assert.equal(await tag.locator('small').evaluate((el) => getComputedStyle(el).animationName), 'none')
      await tag.tap()
    } else {
      await tag.hover()
    }
    await page.waitForSelector('#peek:visible')
    assert.equal(await page.innerText('#peek .peek-line b'), label.split(' · ').at(-1))
    await shot(page, viewport.width + '-detail')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#peek', { state: 'hidden' })
    await page.waitForSelector(bubble, { state: 'hidden' })
    await page.click('#quiet')
    await page.waitForSelector('body.quiet-view')
    assert.equal(await page.isVisible(bubble), false)
    assert.deepEqual(issues, [])
    console.log(
      'Example bubble and ' + (touch ? 'touch' : 'hover') + ' preview passed at ' + viewport.width + 'px',
    )
  } catch (error) {
    console.error(issues)
    await shot(page, 'error-' + viewport.width)
    throw error
  } finally {
    await page.close()
  }
}

async function personal() {
  const projectPath = join(root, 'Sample')
  await mkdir(projectPath)
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  let send
  const app = await startServer({
    projectPath,
    conversationAdapters: {
      find: async () => ({ file: 'sample', stamp: 'fixture' }),
      async open(provider, { emit }) {
        send = emit
        emit({ type: 'ready', hostId: randomUUID() })
        return {
          async send() {
            emit({ type: 'tool', text: 'Never show private file names' })
          },
          async close() {},
        }
      },
    },
  })
  const page = await browser.newPage({ viewport: { width: 1120, height: 800 }, serviceWorkers: 'block' })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.setDefaultTimeout(15500)
  try {
    await page.route('**/*', (route) => {
      if (route.request().url().startsWith(app.url)) return route.continue()
      issues.push('Unexpected network request')
      return route.abort()
    })
    await page.goto(app.url)
    await page.click('#add-chat')
    await page.click('label[data-provider=codex]')
    await page.click('[data-preferences] summary')
    await page.fill('.chat-launch [name=nickname]', 'Maya')
    await page.click('[data-preview]')
    await page.click('[data-trust]')
    await page.click('[data-open]')
    await page.fill('#conversation .cv-entry textarea', 'Never show private questions')
    await page.click('[data-chat=send]')
    await page.waitForSelector('.cv-tool')
    await page.click('[data-chat=back]')
    await page.waitForSelector(bubble)
    await shot(page, 'personal')
    assert.match(await page.innerText(bubble), /Using a tool…/)
    await page.keyboard.press('Tab')
    await page.focus(bubble)
    await page.waitForSelector('#peek:visible')
    assert.match(await page.innerText('#peek'), /Using a tool in this conversation/)
    assert.doesNotMatch((await page.innerText('#peek')) + (await page.innerText('#labels')), /Never show/)
    await shot(page, 'personal-detail')
    send({ type: 'done' })
    await page.waitForSelector(bubble, { state: 'hidden' })
    assert.deepEqual(issues, [])
    console.log('Personal desk with simulated provider, keyboard preview and completion passed')
  } catch (error) {
    console.error(issues)
    await shot(page, 'error-personal')
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}

try {
  if (values.shots) await mkdir('.tmp', { recursive: true })
  await personal()
  await example(false)
  await example(true)
} finally {
  await browser.close()
  if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = home
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
