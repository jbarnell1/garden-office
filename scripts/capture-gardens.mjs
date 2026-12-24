// Retake the regional pictures from the fictional demo, after the layout or
// lighting changes. Usage: node scripts/capture-gardens.mjs <directory> [--channel msedge]
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { postcards } from '../public/postcards.js'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const { values, positionals } = parseArgs({
  options: { channel: { type: 'string' } },
  allowPositionals: true,
})
const [directory] = positionals
if (!directory) throw Error('Choose a directory for the pictures.')
await mkdir(directory, { recursive: true })

const card = (region, light, shape = '64.52.2.7', desks = 'irgspt') =>
  `#postcard=1.${region}.${light}.${shape}.${desks}`
const close = { width: 1056, height: 656 }
const wide = { width: 1440, height: 900 }
const pictures = [
  ...postcards.map(({ light, link }) => ({
    name: 'card-' + light.region, hash: new URL(link).hash, view: close, garden: true, size: [720, 448],
  })),
  { name: 'koi-garden', hash: card('kyoto', 'Spring.clear.920'), view: close, garden: true, call: true },
  { name: 'cedar-lounge', hash: card('cascadia', 'Spring.partly.966', '64.52.2.7', 'ipsgrt'), view: close, garden: true },
  { name: 'hero', hash: card('cascadia', 'Spring.partly.940'), view: wide },
  { name: 'terrace-socal', hash: card('socal', 'Spring.clear.970'), view: wide },
  { name: 'winter', hash: card('atlantic', 'Winter.snow.995'), view: wide },
  { name: 'building', hash: card('cascadia', 'Spring.partly.940'), view: wide, building: true },
  { name: 'socal-windows', hash: card('socal', 'Spring.clear.970'), view: wide, building: true },
]

const browser = await chromium.launch({ channel: values.channel })
const files = await assembleSite()
const blank = await browser.newPage()
async function capture({ name, hash, view, garden, call, building, size }) {
  const { page, base, issues } = await fixturePage(browser, files, view)
  try {
    await page.goto(base + hash)
    await page.waitForSelector('#labels .label')
    await page.waitForTimeout(1200)
    if (garden) {
      await page.keyboard.press('v')
      await page.locator('#scene[aria-label^="Corner garden"]').waitFor()
      await page.keyboard.press('z')
      // Leave only the scene. The window's own controls are not the subject.
      await page.addStyleTag({ content: 'body *:not(:has(#scene)):not(#scene){visibility:hidden!important}' })
      await page.waitForTimeout(1800)
      if (call) await page.keyboard.press('f')
      if (call) await page.waitForTimeout(3600)
    }
    // The keyboard focus ring belongs to the page, not to the picture.
    await page.addStyleTag({ content: '#scene{outline:none!important}' })
    if (building) {
      await page.keyboard.press('b')
      await page.waitForSelector('#windows:not([hidden])', { state: 'attached' })
      await page.waitForTimeout(1600)
    }
    const png = (await page.screenshot()).toString('base64')
    // The office page's content policy rightly refuses inline images.
    const webp = await blank.evaluate(
      async ([source, [width, height]]) => {
        const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + source)).blob())
        const canvas = new OffscreenCanvas(width, height)
        const context = canvas.getContext('2d')
        context.imageSmoothingQuality = 'high'
        context.drawImage(image, 0, 0, width, height)
        const bytes = new Uint8Array(
          await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 })).arrayBuffer(),
        )
        return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
      },
      [png, size ?? [view.width, view.height]],
    )
    if (issues.length) throw Error(name + ': ' + issues.join('\n'))
    await writeFile(join(directory, name + '.webp'), Buffer.from(webp, 'base64'))
    console.log(name)
  } finally {
    await page.close()
  }
}

try {
  const jobs = [...pictures]
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (jobs.length) await capture(jobs.shift())
    }),
  )
} finally {
  await browser.close()
}
