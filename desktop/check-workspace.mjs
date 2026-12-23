// Disposable Electron profile. Handle the GitHub origin locally, with no account or provider.
import assert from 'node:assert/strict'
import { app, session, dialog, shell } from 'electron'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { pullFiles } from '../lib/pull-files.mjs'

import { sites } from './sites.mjs'
import { siteRules } from '../public/site-policy.js'
sites.splice(
  0,
  sites.length,
  ...siteRules([
    { origin: 'https://issues.example.invalid', service: 'jira', projects: ['SEAT'], mode: 'remember' },
    { origin: 'https://app.example.invalid', service: 'argo', mode: 'browser', environment: 'production' },
  ]),
)
const home = process.env.GARDEN_CHECK_HOME
const profile = join(home, 'profile')
mkdirSync(profile, { recursive: true })
app.setPath('userData', profile)
app.setPath('sessionData', profile)
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
process.argv.splice(2, Infinity, '--project', join(home, 'Juniper Studio'))
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
const fail = (e) => {
  console.error(e)
  app.exit(1)
}
process.on('unhandledRejection', fail)
dialog.showErrorBox = () => fail('Startup failed')
dialog.showMessageBox = async (_, options) => {
  assert.match(options.message, /Forget the work sign-in for github/)
  return { response: 1 }
}
shell.openExternal = () => fail('Unexpected external navigation')
const { projectServer } = await import('./visits.mjs')
const checkout = { status: 'ready', repo: 'sample/repo', scope: 'c'.repeat(24) }
let finishRead
const links = pullFiles(async () =>
  finishRead === null
    ? new Promise((resolve) => {
        finishRead = () => resolve(checkout)
      })
    : checkout,
)
const start = projectServer.start
projectServer.start = async (opts) => ({ ...(await start(opts)), resolvePullFiles: links.resolve })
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
  const ses = session.fromPartition('persist:garden-github-work')
  let requests = 0
  ses.protocol.handle('https', () => {
    requests++
    return new Response('<!doctype html><title>Fixture review</title><p>Fictional review</p>', {
      headers: { 'Content-Type': 'text/html' },
    })
  })
  let { ticket } = links.offer(
    { ...checkout, number: 42 },
    { status: 'matched', number: 42, at: Date.now() },
    checkout,
  )
  assert.ok(ticket)
  const preview = async () => {
    await run(
      "import('./workspace.js').then(({showWorkspace})=>showWorkspace(document.querySelector('button'),'https://github.com/sample/repo/pull/42/files','" +
        ticket +
        "'))",
    )
    await run(
      "(()=>{const s=document.querySelector('#workspace select');s.value='work';s.dispatchEvent(new Event('change'))})()",
    )
  }
  const click = (key) => run("document.querySelector('[data-ws=" + key + "]').click()")
  await preview()
  await delay(500)
  if (process.env.GARDEN_DESKTOP_PICTURES)
    writeFileSync(
      join(process.env.GARDEN_DESKTOP_PICTURES, 'review.png'),
      (await win.webContents.capturePage()).toPNG(),
    )
  assert.equal(requests, 0)
  await click('open')
  const child = () => win.contentView.children.find((o) => o.webContents && o.webContents !== win.webContents)
  await until(() => child()?.getVisible(), 'visible guest')
  const view = child(),
    guest = view.webContents
  assert.equal(guest.session, ses)
  assert.equal(guest.getURL(), 'https://github.com/sample/repo/pull/42/files')
  assert.equal(guest.getLastWebPreferences().sandbox, true)
  assert.equal(
    await guest.executeJavaScript("typeof window.gardenDesktop + ' ' + typeof require"),
    'undefined undefined',
  )
  await guest.executeJavaScript("location.assign('https://other.invalid/');void 0")
  await until(
    () => run("document.querySelector('.ws-note').textContent.includes('browser')"),
    'blocked navigation',
  )
  assert.equal(guest.getURL(), 'https://github.com/sample/repo/pull/42/files')
  const width = view.getBounds().width
  assert.ok(width > 200)
  await click('size')
  await delay(400)
  assert.ok(view.getBounds().width >= width)
  await click('park')
  await until(() => !view.getVisible(), 'parked')
  const openLink = (url) =>
    run(
      "import('./workspace.js').then(({showWorkspace})=>showWorkspace(document.querySelector('button'),'" +
        url +
        "'))",
    )
  await openLink('https://app.example.invalid/applications/booking')
  assert.equal(await run("document.querySelector('[data-ws=open]').textContent"), 'Open in browser')
  assert.equal(await run("document.querySelector('#workspace .ws-environment').textContent"), 'Production')
  assert.equal(
    await run(
      "gardenDesktop.surface({action:'open',id:crypto.randomUUID(),url:'https://app.example.invalid/applications/booking',profile:'temporary'})",
    ),
    false,
  )
  await click('close')
  await until(() => run("!document.querySelector('#workspace')"), 'browser-only dismissed')
  app.once('session-created', (site) =>
    site.protocol.handle('https', () => new Response('<title>Ticket</title>')),
  )
  assert.equal(
    await run(`import('./reply-markup.js').then(({prose})=>{
    const fragment=prose('SEAT-42 and UNKNOWN-7',{remaining:80})
    const buttons=fragment.querySelectorAll('button')
    return buttons.length===1&&buttons[0].dataset.webLink
  })`),
    'https://issues.example.invalid/browse/SEAT-42',
  )
  await openLink('https://issues.example.invalid/browse/SEAT-42')
  await run("document.querySelector('#workspace select').value='work'")
  await click('open')
  const other = () =>
    win.contentView.children.find((o) => o.webContents && o.webContents !== win.webContents && o !== view)
  await until(() => other()?.getVisible(), 'second site')
  assert.notEqual(other().webContents.session, guest.session)
  assert.ok(!view.getVisible())
  await click('park')
  await run("document.querySelector('.ws-return').click()")
  await run("document.querySelector('.ws-stack [data-platform=jira]').click()")
  await until(() => other()?.getVisible(), 'restore second site')
  await click('close')
  await until(() => !other() && run("!document.querySelector('#workspace')"), 'close just one guest')
  await run("document.querySelector('.ws-return').click()")
  await until(() => view.getVisible(), 'resumed')
  assert.equal(child(), view)
  await click('close')
  await until(async () => !child() && (await run("!document.querySelector('#workspace')")), 'closed')
  await preview()
  await click('open')
  await until(
    () => run("document.querySelector('.ws-note').textContent.includes('expired')"),
    'reject spent ticket',
  )
  assert.ok(!child())
  await ses.cookies.set({ url: 'https://github.com', name: 'test', value: 'ok' })
  await click('forget')
  await until(async () => !(await ses.cookies.get({ name: 'test' })).length, 'cleared profile')
  await click('close')
  await until(() => run("!document.querySelector('#workspace')"), 'closed preview')
  ticket = links.offer(
    { ...checkout, number: 42 },
    { status: 'matched', number: 42, at: Date.now() },
    checkout,
  ).ticket
  finishRead = null
  await preview()
  await click('open')
  await until(() => typeof finishRead === 'function', 'checkout in progress')
  await click('close')
  await until(() => run("!document.querySelector('#workspace')"), 'canceled before checkout')
  finishRead()
  await delay(350)
  assert.ok(!child())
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
