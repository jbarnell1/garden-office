// Real local studio, synthetic prints and disposable folders. Only the
// project's loopback server is reachable from these browser contexts.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-gallery-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const browser = await chromium.launch({ channel: values.channel, headless: true })
try {
  if (values.shots) await mkdir(values.shots, { recursive: true })
  await check(false)
  await check(true)
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true })
}

async function check(touch) {
  const projectPath = join(root, touch ? 'Phone' : 'Laptop')
  await mkdir(projectPath)
  const app = await startServer({ projectPath, conversationAdapters: { find: async () => undefined } })
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 }
  const page = await browser.newPage({
    viewport,
    hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(20000)
  const errors = []
  const name = touch ? 'private-fixture.jpg' : 'private-fixture.png'
  const mimeType = touch ? 'image/jpeg' : 'image/png'
  const click = (s) => (touch ? page.tap(s) : page.click(s))
  const input = '.furnish-photo input'
  const photo = page.locator('[data-unframe]')
  const shot = async (label) => {
    if (values.shots)
      await page.screenshot({ path: join(values.shots, viewport.width + '-' + label + '.png') })
  }
  const exported = async () => {
    for (const [id, use] of [
      ['room-templates', 'room'],
      ['postcards', 'card'],
    ]) {
      await click('#' + id + ' summary')
      await click('[data-copy-' + use + ']')
      await click('#' + id + ' summary')
    }
    return page.evaluate(() => window.codes.splice(0))
  }
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    await page.addInitScript(() => {
      window.codes = []
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (value) => window.codes.push(value) },
      })
    })
    await page.route('**/*', (route) => {
      const req = route.request()
      if (!req.url().startsWith(app.url)) {
        errors.push('Unexpected network request')
        return route.abort()
      }
      if (/private-fixture|data:image|iVBORw0KGgo|\/9j\/4AAQ/.test(req.postData() || ''))
        errors.push('Unexpected picture in request')
      return route.continue()
    })
    await page.goto(app.url)
    await page.waitForSelector('[data-act=practiceChat]')
    const encoded = await page.evaluate((type) => {
      const canvas = document.createElement('canvas')
      const portrait = type === 'image/jpeg'
      canvas.width = portrait ? 768 : 1152
      canvas.height = portrait ? 1152 : 768
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#6caead'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#ffdb7e'
      ctx.beginPath()
      ctx.arc(435, 303, 173, 0, Math.PI * 2)
      ctx.fill()
      for (const [i, color] of ['#e68260', '#855a61', '#213c49'].entries()) {
        const y = 450 + i * 110
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.bezierCurveTo(300, y + 330, 700, y - 380, canvas.width, y)
        ctx.lineTo(canvas.width, canvas.height)
        ctx.lineTo(0, canvas.height)
        ctx.fill()
      }
      return canvas.toDataURL(type).split(',')[1]
    }, mimeType)
    const choose = async () => {
      await page.setInputFiles(input, { name, mimeType, buffer: Buffer.from(encoded, 'base64') })
      await photo.waitFor()
      assert.equal(await page.inputValue(input), '')
      assert.ok(await page.locator('.furnish-panel').evaluate((el) => el.scrollWidth <= el.clientWidth + 2))
    }
    await click('#edit')
    const before = await exported()
    assert.equal(before.length, 2)
    await click('[data-furnish]')
    await page.setInputFiles(input, { name, mimeType, buffer: Buffer.from('<svg>Not an image</svg>') })
    await page.waitForSelector('.furnish-photo small:has-text("Choose a PNG")')
    await choose()
    await click('[data-use]')
    assert.deepEqual(await exported(), before)
    await click('.modalHead button')
    await click('#edit')
    await click('[data-furnish]')
    assert.ok(await photo.isHidden())
    await choose()
    await click('[data-use]')
    await click('[data-act=apply]')
    await click('#edit')
    await click('[data-furnish]')
    await photo.waitFor()
    await click('[data-spot=gallery]')
    await page.waitForTimeout(1500)
    await shot('frame')
    await click('[data-unframe]')
    await click('[data-back]')
    await click('[data-furnish]')
    await photo.waitFor()
    await click('[data-back]')
    await click('.modalHead button')
    await click('[data-office-tools] summary')
    await click('[data-act=example]')
    await click('#edit')
    await click('[data-furnish]')
    await page.waitForSelector('#furnishings')
    assert.equal(await page.locator(input).count(), 0)
    await click('[data-back]')
    await click('.modalHead button')
    await click('#local')
    await click('#edit')
    await click('[data-furnish]')
    await page.waitForSelector('[data-picture]')
    assert.ok(await photo.isHidden())
    // A slow decode that outlives its editor must not replace the next draft.
    await page.evaluate(() => {
      const decode = window.createImageBitmap.bind(window)
      window.createImageBitmap = (blob) =>
        new Promise((resolve) => {
          window.finishPrint = async () => {
            const bitmap = await decode(blob)
            resolve(bitmap)
            window.createImageBitmap = decode
          }
        })
    })
    await page.setInputFiles(input, { name, mimeType, buffer: Buffer.from(encoded, 'base64') })
    await page.waitForFunction(() => typeof window.finishPrint === 'function')
    assert.ok(await page.isDisabled('[data-use]'))
    await click('[data-back]')
    await click('[data-furnish]')
    await page.evaluate(() => window.finishPrint())
    assert.ok(await photo.isHidden())
    assert.ok(await page.isEnabled('[data-use]'))
    assert.doesNotMatch(
      await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
      /private-fixture|data:image|iVBORw0KGgo|\/9j\/4AAQ/,
    )
    assert.deepEqual(errors, [])
    console.log(viewport.width + 'px gallery passed. Local frame, cancel, apply, sharing and source switch.')
  } catch (error) {
    await shot('failure')
    console.error(errors)
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}
