// Open the real desktop app the way a person does: first with nothing to
// return to, then again after choosing a folder. The profile is disposable,
// the picker is answered for them, and no provider is found or started.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { _electron } from 'playwright'
import executablePath from '../desktop/node_modules/electron/index.js'
import { isolatedProfile } from './desktop-profile.mjs'

const home = await realpath(await mkdtemp(join(tmpdir(), 'garden-door-')))
const orchard = join(home, 'Orchard')
const profile = join(home, 'profile')
const pictures = process.argv[2]
const saved = () => readFile(join(profile, 'garden-startup.json'), 'utf8').catch(() => '{}')

async function visit(name, use) {
  const app = await _electron.launch({
    executablePath,
    args: [join(home, 'entry.mjs'), '--user-data-dir=' + profile],
    env: {
      ...(await isolatedProfile(home)),
      GARDEN_CHECK_HOME: home,
      GARDEN_OFFICE_HOME: join(home, 'office'),
      npm_node_execpath: process.execPath,
    },
    timeout: 25000,
  })
  try {
    const page = await app.firstWindow({ timeout: 20000 })
    page.setDefaultTimeout(15000)
    await use(app, page)
    if (pictures)
      await app
        .windows()
        .at(-1)
        .screenshot({ path: join(pictures, 'app-' + name + '.png') })
    console.log('Verified', name)
  } finally {
    await app.close()
  }
}
const item = (app, use) =>
  app.evaluate(({ Menu }, click) => {
    const reopen = Menu.getApplicationMenu().getMenuItemById('reopen')
    if (click) reopen.click()
    return reopen.checked
  }, use)

try {
  await mkdir(orchard)
  await mkdir(profile)
  // Keep every path away from the person's own profile before the app starts.
  await writeFile(
    join(home, 'entry.mjs'),
    `import { app } from 'electron'
for (const key of ['userData', 'sessionData']) app.setPath(key, ${JSON.stringify(profile)})
await import(${JSON.stringify(pathToFileURL(join(import.meta.dirname, '../desktop/main.mjs')).href)})`,
  )
  await visit('first launch', async (app, page) => {
    await page.waitForSelector('.front-door [data-arrival=folder]')
    assert.equal(await page.isVisible('#stories'), false)
    assert.equal(await page.isVisible('#example'), false)
    assert.deepEqual(await readdir(join(profile, 'Welcome')), [])
    assert.equal(await item(app), true)
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, orchard)
    const next = app.waitForEvent('window')
    await page.click('.front-door [data-arrival=folder]')
    const office = await next
    await office.waitForSelector('.desk-note')
    assert.equal(await office.textContent('#projectTitle'), 'Orchard')
    assert.equal(await office.isVisible('.choices'), false)
  })
  assert.equal(JSON.parse(await saved()).last.root, orchard)
  await visit('return', async (app, page) => {
    await page.waitForSelector('.desk-note')
    assert.equal(await page.textContent('#projectTitle'), 'Orchard')
    await item(app, true)
    // The click settles after the choice is written.
    for (let i = 0; i < 40 && JSON.parse(await saved()).last; i++) await page.waitForTimeout(50)
    assert.equal(await item(app), false)
  })
  assert.doesNotMatch(await saved(), /Orchard/)
  await visit('name an office', async (app, page) => {
    await page.waitForSelector('.front-door [data-arrival=folder]')
    assert.equal(await item(app), false)
    assert.equal(await page.isVisible('.front-offices'), false)
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, orchard)
    const next = app.waitForEvent('window')
    await page.click('.front-door [data-arrival=folder]')
    const office = await next
    await office.waitForSelector('.desk-note')
    await office.click('#projectSwitch')
    await office.click('[data-name-office]')
    await office.keyboard.type('Spring launch')
    await office.keyboard.press('Enter')
    await office.waitForSelector('.officeRow:has-text("Spring launch")')
    assert.equal(await office.textContent('#projectTitle'), 'Spring launch')
    assert.match(await office.textContent('.officeRow:has([aria-current])'), /Orchard/)
  })
  const names = await readFile(join(profile, 'garden-offices.json'), 'utf8')
  assert.equal(JSON.parse(names).offices[0].name, 'Spring launch')
  await visit('named door', async (app, page) => {
    // Reopening the last office is still off. The name alone is enough.
    const door = page.locator('.front-offices button')
    await door.waitFor()
    assert.match(await door.textContent(), /Spring launch[\s\S]*Orchard/)
    assert.doesNotMatch(await page.innerHTML('.front-offices'), /garden-door-/)
    if (pictures) await page.screenshot({ path: join(pictures, 'app-front-offices.png') })
    const next = app.waitForEvent('window')
    await door.click()
    const office = await next
    await office.waitForSelector('.desk-note')
    await office.waitForFunction(() => document.querySelector('#projectTitle').textContent === 'Spring launch')
    await office.click('#projectSwitch')
    await office.waitForSelector('.officeRow:has-text("Spring launch")')
  })
  // Another folder at the old address never answers to the name.
  await rename(orchard, orchard + ' moved')
  await mkdir(orchard)
  await visit('moved folder', async (app, page) => {
    await app.evaluate(({ dialog }) => {
      globalThis.gardenErrors = []
      dialog.showErrorBox = (title, text) => globalThis.gardenErrors.push(text)
    })
    await page.locator('.front-offices button').click()
    await page.waitForFunction(() => !document.querySelector('.front-offices button').disabled)
    const errors = await app.evaluate(() => globalThis.gardenErrors)
    assert.equal(errors.length, 1)
    assert.match(errors[0], /Spring launch/)
    assert.equal(app.windows().length, 1)
  })
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
