// A made-up page and note inside the real window, in a throwaway profile.
import assert from 'node:assert/strict'
import { app, dialog, shell } from 'electron'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const home = process.env.GARDEN_CHECK_HOME
const profile = join(home, 'profile')
const root = join(home, 'Juniper Studio')
mkdirSync(profile, { recursive: true })
app.setPath('userData', profile)
app.setPath('sessionData', profile)
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
process.argv.splice(2, Infinity, '--project', root)
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
const fail = (e) => {
  console.error(e)
  app.exit(1)
}
process.on('unhandledRejection', fail)
dialog.showErrorBox = () => fail('Startup failed')
shell.openExternal = () => fail('Unexpected external navigation')
const reached = []
const away = createServer((req, res) => {
  reached.push(req.url)
  res.end()
})
await new Promise((done) => away.listen(0, '127.0.0.1', done))
const elsewhere = 'http://127.0.0.1:' + away.address().port + '/'
writeFileSync(join(root, 'picture.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#8ab493"/></svg>')
writeFileSync(join(root, 'plan.md'), '# Juniper plan\n\n![Green](picture.svg)\n')
writeFileSync(
  join(root, 'report.html'),
  `<h1>Report</h1><img src="picture.svg"><script>
  window.seen = { ran: true, desktop: typeof window.gardenDesktop, require: typeof require }
  fetch('${elsewhere}fetch').catch(() => {}); new Image().src = '${elsewhere}image'
  setTimeout(() => { location.href = '${elsewhere}leave' }, 700)</script>`,
)
async function until(pred, label) {
  for (let i = 0; i < 100; i++) {
    if (await pred()) return
    await delay(100)
  }
  throw Error('Timeout ' + label)
}
async function verify(win) {
  const run = (code) => win.webContents.executeJavaScript(code, true)
  await until(() => run("document.querySelector('#loading')?.hidden"), 'studio')
  const open = (path) =>
    run(
      "import('./document-window.js').then(({showDocument})=>{showDocument(undefined,{tree:null},{path:'" + path + "'})})",
    )
  const close = async () => {
    await run("document.querySelector('#document [data-doc=close]').click()")
    await until(() => run("!document.querySelector('#document')"), 'closed')
  }
  await open('plan.md')
  await until(() => run("document.querySelector('#paper img')?.naturalWidth===40"), 'picture in a note')
  await close()
  await open('report.html')
  await until(() => run("!!document.querySelector('#paper .ws-primary')"), 'asks before running')
  assert.equal(win.webContents.mainFrame.frames.length, 0)
  await run("document.querySelector('#paper .ws-primary').click()")
  const frame = () => win.webContents.mainFrame.frames[0]
  await until(async () => (await frame()?.executeJavaScript('!!window.seen').catch(() => false)) === true, 'page ran')
  assert.deepEqual(await frame().executeJavaScript('window.seen'), {
    ran: true,
    desktop: 'undefined',
    require: 'undefined',
  })
  assert.equal(await frame().executeJavaScript('document.images[0].naturalWidth'), 40)
  assert.equal(await frame().executeJavaScript('self.origin'), 'null')
  if (process.env.GARDEN_DESKTOP_PICTURES)
    writeFileSync(join(process.env.GARDEN_DESKTOP_PICTURES, 'document.png'), (await win.webContents.capturePage()).toPNG())
  await delay(1300)
  assert.deepEqual(reached, [], 'nothing left the page')
  assert.equal(await run('typeof window.gardenDesktop'), 'object')
  await close()
  away.close()
  writeFileSync(join(home, 'passed'), 'ok')
  app.exit(0)
}
app.on('browser-window-created', (_, win) => {
  win.show = () => {}
  win.focus = () => {}
  win.isFocused = () => true
  win.webContents.once('did-finish-load', () => verify(win).catch(fail))
})
await import('./main.mjs')
