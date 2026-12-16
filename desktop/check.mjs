// A separate Electron entry point for the optional native smoke test.
// Never load the user's projects, Codex installation or window profile.
import assert from 'node:assert/strict'
import { app, dialog, Menu, shell } from 'electron'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { projectKey } from '../observer/project.mjs'
import { recordHook } from '../observer/index.mjs'

const home = process.env.GARDEN_CHECK_HOME
const profile = join(home, 'profile')
const pictures = process.env.GARDEN_DESKTOP_PICTURES
const studio = join(home, 'Juniper Studio')
mkdirSync(profile)
if (pictures) mkdirSync(pictures, { recursive: true })
app.setPath('userData', profile)
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
delete process.env.GARDEN_RETURN
process.argv.splice(2, Infinity, '--project', studio)
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')

let picks = 0
let windows = 0
function fail(reason) {
  console.error(reason)
  app.exit(1)
}

dialog.showErrorBox = () => fail('Desktop startup failed.')
dialog.showMessageBox = () => fail('Unexpected native prompt.')
shell.openExternal = () => fail('Unexpected request to open an external app.')
dialog.showOpenDialog = async (_, options) => {
  assert.deepEqual(options.properties, ['openDirectory'])
  return ++picks === 1 ? { canceled: true } : { filePaths: [join(home, 'Orchard')] }
}

const menuItem = (id) => Menu.getApplicationMenu().getMenuItemById(id)

async function companionCheck(win) {
  const page = win.webContents
  const run = (code) => page.executeJavaScript(code)
  async function until(condition) {
    for (let i = 0; i < 90; i++) {
      if (await run('!!(' + condition + ')')) return
      await delay(100)
    }
    throw Error('Desktop state did not settle: ' + condition)
  }
  async function capture(name) {
    if (!pictures) return
    // Keep painting in a hidden window long enough to include the new UI.
    await page.capturePage(undefined, { stayHidden: true, stayAwake: true })
    await delay(1100)
    writeFileSync(
      join(pictures, name + '.png'),
      (await page.capturePage(undefined, { stayHidden: true })).toPNG(),
    )
  }
  const small =
    "document.documentElement.dataset.companion==='true' && document.body.classList.contains('quiet-view')"
  const normal =
    "document.documentElement.dataset.companion==='false' && !document.body.classList.contains('quiet-view')"
  const initial = win.getBounds()
  await until("document.querySelector('#catchup[data-visit]')")
  assert.equal(menuItem('notify').checked, false)
  assert.equal(menuItem('notify').enabled, false)
  assert.equal(menuItem('visitWaiting').enabled, true)
  assert.equal(await run("gardenDesktop.setCompanion('true')"), false)
  assert.equal(await run('gardenDesktop.setCompanion(true)'), true)
  await until(small)
  assert.equal(menuItem('companion').checked, true)
  assert.equal(menuItem('fullscreen').enabled, false)
  assert.equal(win.isAlwaysOnTop(), false)
  assert.ok(win.getBounds().width <= 560)
  await until("document.querySelector('#quiet-need[data-visit]')")
  await capture('companion')
  if (process.platform !== 'linux') {
    menuItem('pin').click()
    assert.equal(win.isAlwaysOnTop(), true)
  }
  menuItem('visitWaiting').click()
  await until(normal)
  await until("document.querySelector('#profile h3')")
  assert.equal(win.isAlwaysOnTop(), false)
  assert.deepEqual(win.getBounds(), initial)
  await capture('visit')
  await run("document.querySelector('#profile [data-act=dismiss]').click()")
  await run("document.getElementById('more').click()")
  await capture('display')
  // A native shortcut must not leave a dialog in the compact view.
  menuItem('companion').click()
  await until(normal)
  assert.ok(await run('document.querySelector("dialog").open'))
  await run("document.querySelector('[data-act=companion]').click()")
  await until(small)
  if (process.platform !== 'linux') {
    assert.equal(win.isAlwaysOnTop(), true)
    menuItem('pin').click()
  }
  win.setSize(400, 300)
  await capture('compact')
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
  await until(normal)
  assert.deepEqual(win.getBounds(), initial)
  menuItem('companion').click()
  await until(small)
  assert.equal(win.getBounds().width, 400)
  await run("document.querySelector('#quiet-exit').click()")
  await until(normal)
  assert.equal(await run("gardenDesktop.attention([{id:'bad'}],false)"), false)
  assert.equal(menuItem('visitWaiting').enabled, false)
}

async function verify(win, index) {
  const page = win.webContents
  const run = (code) => page.executeJavaScript(code)
  const prefs = page.getLastWebPreferences()
  assert.ok(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration && !prefs.devTools)
  while (!(await run("document.querySelector('#loading')?.hidden"))) await delay(120)
  assert.ok(await run("!!document.querySelector('canvas').getContext('webgl2')"))
  assert.ok(Menu.getApplicationMenu().getMenuItemById('reader').enabled)
  assert.equal(await run('typeof window.require'), 'undefined')
  assert.equal(await run("window.gardenDesktop.returnChat('a'.repeat(24))"), 'unavailable')
  const projects = await run('window.gardenDesktop.projects()')
  assert.equal(projects.length, index)
  assert.equal(projects[0].name, index === 1 ? 'Juniper Studio' : 'Orchard')
  assert.equal(await run("fetch('api/codex').then(r=>r.status)"), 404)
  if (index === 1) {
    await companionCheck(win)
    // Preview only. Never write host settings or install a hook.
    const correctNode = await run(
      "fetch('api/hooks?host=claude').then(r=>r.json()).then(v=>v.hooks.SessionStart[0].hooks[0].command)",
    )
    assert.equal(correctNode, process.env.npm_node_execpath)
    assert.equal(await run('window.gardenDesktop.chooseProject()'), false)
    assert.ok(!win.isDestroyed())
    await run('window.gardenDesktop.chooseProject(); void 0')
    return
  }
  assert.equal(index, 2)
  assert.equal(picks, 2)
  assert.equal(menuItem('visitWaiting').enabled, false)
  assert.equal(menuItem('notify').checked, false)
  await run("document.getElementById('projectSwitch').click()")
  while (!(await run("document.querySelectorAll('.officeRow').length===2"))) await delay(120)
  await run("document.querySelector('[data-campus]').click()")
  while (!(await run("document.querySelectorAll('#campus [data-site]').length === 2"))) await delay(90)
  assert.equal(await run("document.querySelectorAll('#campus .waiting').length"), 0)
  await run("document.querySelector('[data-survey]').click()")
  while (!(await run("!document.querySelector('[data-survey]').disabled"))) await delay(90)
  assert.equal(await run('document.querySelector(\'[data-site="1"] .campus-hint\').textContent'), '1 waiting')
  assert.equal(menuItem('visitWaiting').enabled, false)
  if (pictures) {
    for (let i = 0; i < 4; i++) {
      await page.capturePage(undefined, { stayHidden: true, stayAwake: true })
      await delay(500)
    }
    assert.ok(await run("document.querySelector('[data-site]').offsetHeight > 0"))
    writeFileSync(
      join(pictures, 'campus.png'),
      (await page.capturePage(undefined, { stayHidden: true })).toPNG(),
    )
  }
  await run("document.querySelector('.campus-close').click()")
  while (!(await run("!!document.querySelector('#stage #scene')"))) await delay(90)
  assert.ok(!(await page.capturePage()).isEmpty())
  const classic = new Promise((resolve) => page.once('did-finish-load', resolve))
  await run("document.querySelector('a.classic').click()")
  await classic
  assert.match(page.getURL(), /index\.html$/)
  assert.equal(menuItem('companion').enabled, false)
  assert.equal(await run('gardenDesktop.setCompanion(true)'), false)
  assert.equal(await run('gardenDesktop.attention([],false)'), false)
  writeFileSync(join(home, 'passed'), 'ok')
  win.close()
}

setTimeout(() => fail('Timed out waiting for the studio. Check WebGL 2 support.'), 70000)
app.on('browser-window-created', (_, win) => {
  win.show = () => {}
  win.focus = () => {}
  const index = ++windows
  win.webContents.once('did-finish-load', () => verify(win, index).catch(fail))
})
// A single synthetic waiting signal, scoped to the disposable fixture.
await recordHook(await projectKey(studio), 'claude', {
  cwd: studio,
  session_id: 'fixture',
  hook_event_name: 'PermissionRequest',
})
await import('./main.mjs')
