// A separate Electron entry point for the optional native smoke test.
// Never load the user's projects, Codex installation or window profile.
import assert from 'node:assert/strict'
import { app, dialog, Menu, shell } from 'electron'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const home = process.env.GARDEN_CHECK_HOME
const profile = join(home, 'profile')
mkdirSync(profile)
app.setPath('userData', profile)
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
process.argv.splice(2, Infinity, '--project', join(home, 'Juniper Studio'))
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
  await run("document.getElementById('projectSwitch').click()")
  while (!(await run("document.querySelectorAll('.officeRow').length===2"))) await delay(120)
  assert.ok(!(await page.capturePage()).isEmpty())
  writeFileSync(join(home, 'passed'), 'ok')
  win.close()
}

setTimeout(() => fail('Timed out waiting for the studio. Check WebGL 2 support.'), 70000)
app.on('browser-window-created', (_, win) => {
  win.show = () => {}
  const index = ++windows
  win.webContents.once('did-finish-load', () => verify(win, index).catch(fail))
})
await import('./main.mjs')
