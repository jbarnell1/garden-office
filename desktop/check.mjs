// A separate Electron entry point for the optional native smoke test.
// Never load the user's projects, Codex installation or window profile.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { app, dialog, Menu, shell } from 'electron'
import { join } from 'node:path'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { stableNode } from '../observer/node-path.mjs'
import { projectKey } from '../observer/project.mjs'
import { recordHook } from '../observer/index.mjs'

// Electron expands Windows short paths. Keep private storage canonical, too.
const home = await realpath(process.env.GARDEN_CHECK_HOME)
const profile = join(home, 'profile')
const pictures = process.env.GARDEN_DESKTOP_PICTURES
const studio = join(home, 'Juniper Studio')
const sibling = join(home, 'Meadow')
mkdirSync(sibling)
const packaged = app.isPackaged
mkdirSync(profile, { recursive: true })
if (pictures) mkdirSync(pictures, { recursive: true })
app.setPath('userData', profile)
app.setPath('sessionData', profile)
for (const key of ['logs', 'crashDumps']) {
  const path = join(home, key)
  mkdirSync(path, { recursive: true })
  app.setPath(key, path)
}
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
delete process.env.GARDEN_RETURN
if (packaged) {
  // A packaged check opens like Finder or Explorer. No real login item
  // is inspected or changed. Only the disposable copy runs this entry.
  assert.ok(!process.defaultApp && !process.argv.includes('--project'))
  if (process.platform === 'darwin') app.setActivationPolicy('accessory')
  app.getLoginItemSettings = () => ({ openAtLogin: false, status: 'not-registered' })
  app.setLoginItemSettings = () => fail('Unexpected login setting change')
} else process.argv.splice(2, Infinity, '--project', studio)
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')

let picks = 0
let windows = 0
let welcome = packaged
function fail(reason) {
  console.error(reason)
  app.exit(1)
}

process.on('unhandledRejection', fail)
dialog.showErrorBox = () => fail('Desktop startup failed.')
const responses = []
dialog.showMessageBoxSync = (_, options) => {
  const choice = responses.shift()
  assert.equal(options.defaultId, 0)
  assert.equal(options.cancelId, 0)
  const index = options.buttons?.indexOf(choice)
  if (!(index >= 0)) return fail('Unexpected conversation close confirmation.')
  if (choice === 'Close now') assert.match(options.detail, /can’t be saved/)
  return index
}
const workspaceSample = join(home, 'sample.code-workspace')
let confirmList = false
dialog.showMessageBox = async (_, options) => {
  if (options.message === 'Add this folder to the office?') {
    assert.equal(options.defaultId, 0)
    assert.equal(options.cancelId, 0)
    assert.ok(options.detail.startsWith(sibling + '\n'))
    assert.match(options.detail, /Skipped 1 remote/)
    const response = confirmList ? 1 : 0
    confirmList = true
    return { response }
  }
  if (!welcome || !options.detail?.includes(process.env.GARDEN_CHECK_NODE))
    return fail('Unexpected native prompt.')
  assert.equal(options.defaultId, 0)
  return { response: 1 }
}
shell.openExternal = () => fail('Unexpected request to open an external app.')
dialog.showOpenDialog = async (_, options) => {
  if (welcome && options.properties.includes('openFile'))
    return { filePaths: [process.env.GARDEN_CHECK_NODE] }
  if (options.buttonLabel === 'Review folders') {
    assert.deepEqual(options.properties, ['openFile'])
    assert.deepEqual(options.filters, [{ name: 'VS Code workspace', extensions: ['code-workspace'] }])
    return { filePaths: [workspaceSample] }
  }
  if (options.buttonLabel === 'Add folders') {
    assert.deepEqual(options.properties, ['openDirectory', 'multiSelections'])
    return { filePaths: [studio, sibling] }
  }
  assert.deepEqual(options.properties, ['openDirectory'])
  if (options.buttonLabel === 'Use for this visit') return { canceled: true }
  if (options.buttonLabel === 'Remember folder') return { filePaths: [sibling] }
  if (welcome) {
    welcome = false
    return { filePaths: [studio] }
  }
  return ++picks === 1 ? { canceled: true } : { filePaths: [join(home, 'Orchard')] }
}

const menuItem = (id) => Menu.getApplicationMenu().getMenuItemById(id)

function pageCheck(page) {
  const run = (code) => page.executeJavaScript(code)
  async function until(condition) {
    for (let i = 0; i < 90; i++) {
      if (await run('!!(' + condition + ')')) return
      await delay(100)
    }
    throw Error('Desktop state did not settle: ' + condition)
  }
  return { run, until }
}

async function welcomeCheck(page) {
  const { run, until } = pageCheck(page)
  assert.deepEqual(readdirSync(join(profile, 'Welcome')), [])
  assert.equal(menuItem('reopen').checked, true)
  // With no office to return to, an empty one asks where the work is.
  await until("document.querySelector('#arrival-invite [data-arrival=folder]')?.checkVisibility()")
  assert.equal(menuItem('reader').enabled, false)
  assert.equal(menuItem('codexSignIn').enabled, false)
  assert.equal(await run('window.gardenDesktop.signInCodex()'), false)
  assert.equal(await run('window.gardenDesktop.surface({action:"open",url:"file:///sample"})'), false)
  assert.equal(await run('window.gardenDesktop.surface({action:"external",url:"javascript:void(0)"})'), false)
  assert.ok(menuItem('node').enabled)
  if (process.platform === 'darwin') {
    assert.ok(menuItem('glass'))
    await until("getComputedStyle(document.querySelector('body > header')).paddingLeft === '100px'")
    await run('gardenDesktop.setGlass(false)')
    await until(
      "document.documentElement.dataset.glass === 'false' && document.documentElement.dataset.requestedGlass === 'false'",
    )
    console.log('Verified the Mac title bar inset and opaque window setting.')
  }
  // Exercise the fallback even on machines where automatic detection works.
  delete process.env.npm_node_execpath
  menuItem('node').click()
  for (let i = 0; i < 100 && process.env.npm_node_execpath !== process.env.GARDEN_CHECK_NODE; i++)
    await delay(50)
  assert.equal(process.env.npm_node_execpath, process.env.GARDEN_CHECK_NODE)
  console.log('Verified the packaged welcome view and native Node picker.')
  await run('window.gardenDesktop.chooseProject(); void 0')
}

async function companionCheck(win) {
  const page = win.webContents
  const { run, until } = pageCheck(page)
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
  // Exercise the saved choice in the disposable profile. Do not reload
  // with it set or run any actual session listing.
  assert.equal(menuItem('reopen').checked, true)
  assert.equal(await run('gardenDesktop.claudeChoice()'), undefined)
  assert.equal(await run("gardenDesktop.rememberClaude({tree:'path',names:true})"), false)
  assert.ok(await run('gardenDesktop.rememberClaude({tree:null,names:true})'))
  const watch = await run('gardenDesktop.claudeChoice()')
  assert.equal(watch.names, true)
  assert.equal(watch.tree, null)
  assert.match(watch.match, /^[a-f0-9]{24}$/)
  assert.equal(await run('gardenDesktop.rememberClaude(null)'), true)
  assert.equal(await run('gardenDesktop.claudeChoice()'), undefined)
  assert.equal(menuItem('notify').checked, false)
  assert.equal(menuItem('notify').enabled, false)
  assert.equal(menuItem('visitWaiting').enabled, true)
  // Exercise only the boolean bridge. Keep sound and the native tray off.
  assert.equal(await run("gardenDesktop.setListening('true')"), false)
  assert.equal(await run('gardenDesktop.setListening(true)'), true)
  assert.equal(await run('gardenDesktop.setListening(false)'), true)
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
    for (let i = 0; i < 20 && !win.isAlwaysOnTop(); i++) await delay(50)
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

// Supply a memory-only provider at the main-process factory. The real
// sandboxed renderer, preview, server, file staging and desk all run.
const { projectServer } = await import('./visits.mjs')
const start = projectServer.start
const hosts = []
let firstOffice,
  verified = false
const conversationAdapters = {
  async find(provider) {
    return provider === 'claude' ? { file: 'Example Claude', stamp: 'fixture' } : undefined
  },
  async open(provider, { cwd, emit }) {
    assert.equal(provider, 'claude')
    const host = {
      emit,
      cwd,
      async send(text) {
        assert.equal(text, 'Example message')
      },
      async respond(key, reply) {
        assert.equal(key, 'latest')
        assert.equal(reply.decision, 'deny')
        emit({ type: 'done' })
      },
      async close() {
        assert.ok(!host.closed)
        host.closed = true
        if (verified && hosts.length === 2 && hosts.every((h) => h.closed))
          writeFileSync(join(home, 'passed'), 'ok')
      },
    }
    hosts.push(host)
    emit({ type: 'ready', hostId: randomUUID() })
    return host
  },
}
projectServer.start = (options) => start({ ...options, conversationAdapters })
const ask = (key) => ({
  type: 'approval',
  key,
  title: 'Sample ' + key,
  detail: 'Review an example edit',
  options: ['allow', 'deny'],
})
async function checkWorkspace(page) {
  const { run, until } = pageCheck(page)
  assert.equal(await run("gardenDesktop.chooseWorkspace('/path').then(r=>r.status)"), 'invalid')
  assert.equal(await run('gardenDesktop.chooseWorkspace().then(r=>r.status)'), 'cancelled')
  // Several folders at once, and a workspace file that needs a second yes.
  const gather = (kind) => run('gardenDesktop.gatherFolders(' + JSON.stringify(kind) + ')')
  const linked = () =>
    run(
      `fetch('api/conversations',{method:'POST',headers:{'Content-Type':'application/json','X-Garden':'conversations'},body:JSON.stringify({action:'catalog'})}).then(r=>r.json()).then(r=>r.workspaces)`,
    )
  assert.deepEqual(await gather('/path'), { status: 'invalid' })
  writeFileSync(workspaceSample, '{"folders":[{"path":' + JSON.stringify(sibling) + '},{"uri":"vscode-remote://box/x"},]}')
  assert.deepEqual(await gather('file'), { status: 'cancelled' })
  assert.deepEqual(await linked(), [])
  assert.deepEqual(await gather('file'), { status: 'ok', added: 1, failed: 0, skipped: 1 })
  let [row] = await linked()
  assert.equal(row.path, sibling)
  assert.equal(row.remembered, true)
  await run('gardenDesktop.disconnectWorkspace(' + JSON.stringify(row.id) + ')')
  // The office's own folder is part of the selection and is not linked twice.
  assert.deepEqual(await gather('folders'), { status: 'ok', added: 1, failed: 0, skipped: 0 })
  ;[row] = await linked()
  await run('gardenDesktop.disconnectWorkspace(' + JSON.stringify(row.id) + ')')
  assert.deepEqual(await linked(), [])
  writeFileSync(workspaceSample, 'not json')
  assert.deepEqual(await gather('file'), { status: 'unreadable' })
  await openPicker(page)
  await run("document.querySelector('[data-manage]').click()")
  await run("document.querySelector('[data-persist]').click()")
  assert.equal(await run("document.querySelector('[data-persist]').checked"), true)
  await run("document.querySelector('[data-pick]').click()")
  await until("document.querySelector('[data-folders] [data-unlink]')")
  await run("document.querySelector('[data-manage]').click()")
  const choice = await run("document.querySelector('.chat-launch select[name=tree]').value")
  assert.match(choice, /^[0-9a-f]{24}$/)
  assert.equal(
    await run("document.querySelector('[data-folders] .workspace-row small').textContent"),
    sibling + ' · Saved',
  )
  assert.equal(await run('gardenDesktop.projects().then(rows=>rows.length)'), 1)
  await run("document.querySelector('[data-unlink]').click()")
  assert.ok(await run("document.querySelector('[data-unlink]').dataset.confirm"))
  await run("document.querySelector('[data-unlink]').click()")
  await until("document.querySelector('.chat-launch select[name=tree]')?.value === ''")
  assert.equal(
    await run('gardenDesktop.disconnectWorkspace(' + JSON.stringify(choice) + ').then(r=>r.status)'),
    'changed',
  )
  assert.equal(hosts.length, 0)
  await run("document.querySelector('dialog[open]').requestClose()")
  await until("!document.querySelector('dialog[open]')")
  console.log('Verified workspace cancellation, link, office isolation and confirmed unlink.')
}

async function openPicker(page) {
  const { run, until } = pageCheck(page)
  await run(
    "document.dispatchEvent(new KeyboardEvent('keydown',{key:'O',ctrlKey:true,shiftKey:true,bubbles:true}))",
  )
  await until("document.querySelector('dialog[open] [data-preview]:enabled')")
}
async function openDesk(page, draft = false) {
  const { run, until } = pageCheck(page)
  await openPicker(page)
  if (draft) {
    await run(`{
      const field = document.querySelector('.chat-launch [name=topic]')
      field.value = 'Calendar overlap'
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }`)
  }
  await run("document.querySelector('[data-preview]').click()")
  await until("document.querySelector('[data-trust]')")
  await run("document.querySelector('[data-trust]').click();document.querySelector('[data-open]').click()")
  await until("document.querySelector('#conversation[data-phase=idle]')")
  if (!draft) return
  await run(`{
    const field=document.querySelector('#conversation .cv-entry textarea')
    field.value='Example message'
    field.dispatchEvent(new Event('input'))
    document.querySelector('#conversation [data-chat=send]').click()
  }`)
  await until(
    "document.querySelector('#conversation[data-phase=working] .cv-entry textarea:not([readonly])')",
  )
  await run(`{
    window.visitLog=[]
    gardenDesktop.onResting(value=>window.visitLog.push(value))
    const field=document.querySelector('#conversation .cv-entry textarea')
    field.value='Juniper draft'
    field.dispatchEvent(new Event('input'))
    const files=new DataTransfer()
    files.items.add(new File(['Example line'],'example.txt',{type:'text/plain'}))
    const picker=document.querySelector('#conversation input[type=file]')
    picker.files=files.files
    picker.dispatchEvent(new Event('change'))
  }`)
  await until("document.querySelector('.cv-files button:enabled')")
  hosts[0].emit(ask('first'))
  await until("document.querySelector('.cv-ask strong')?.textContent==='Sample first'")
}
async function checkResting(page) {
  const original = firstOffice.webContents
  const { run, until } = pageCheck(original)
  assert.notEqual(original.session, page.session)
  await until("window.visitLog?.join() === 'true' && document.querySelector('#conversation').hidden")
  assert.equal(await run('gardenDesktop.projects().then(rows=>rows.length)'), 0)
  assert.deepEqual(await run("gardenDesktop.findOffice('Calendar')"), [])
  assert.equal(await run('gardenDesktop.attention([],false)'), false)
  assert.equal(await run('gardenDesktop.setListening(true)'), false)
  assert.equal(await run('gardenDesktop.chooseWorkspace().then(r=>r.status)'), 'unavailable')
  assert.equal(
    await run(
      `fetch('api/conversations',{method:'POST',headers:{'Content-Type':'application/json','X-Garden':'conversations'},body:JSON.stringify({action:'catalog'})}).then(r=>r.status)`,
    ),
    423,
  )
  assert.equal(original.isAudioMuted(), true)
  hosts[0].emit({ type: 'resolved', key: 'first' })
  hosts[0].emit(ask('latest'))
}
async function checkRestored(win, key) {
  await openDesk(win.webContents)
  assert.equal(hosts.length, 2)
  assert.ok(!hosts.some((h) => h.closed))
  const other = pageCheck(win.webContents)
  assert.deepEqual(await other.run("gardenDesktop.findOffice('Juniper overlap')"), [{ key, match: 'live' }])
  for (const term of ['Example message', 'Juniper draft', 'example.txt', 'Sample latest'])
    assert.deepEqual(await other.run('gardenDesktop.findOffice(' + JSON.stringify(term) + ')'), [])
  menuItem('findOffice').click()
  await other.until("document.activeElement?.matches('[data-find-office]')")
  const keyPress = (key) =>
    other.run(`document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true}))`)
  const type = () =>
    other.run(`{
    const field = document.querySelector('[data-find-office]')
    field.value = 'overlap'
    field.dispatchEvent(new Event('input'))
  }`)
  for (let i = 0; i < 3; i++) {
    await type()
    await other.until("document.querySelector('[data-office] small')?.textContent.includes('Live desk')")
    await keyPress('ArrowDown')
    assert.equal(await other.run('document.activeElement.dataset.office'), key)
    await keyPress('Escape')
    assert.deepEqual(
      await other.run(`({
        focus:document.activeElement.matches('[data-find-office]'),
        empty:document.querySelector('[data-find-office]')?.value === '',
        visible:!!document.querySelector('dialog[open] [data-find-office]'),
        active:document.activeElement.tagName,
      })`),
      { focus: true, empty: true, visible: true, active: 'INPUT' },
    )
  }
  // The resting desk here has nothing to lose, so nobody asks about it.
  await type()
  await keyPress('Enter')
  const { run, until } = pageCheck(firstOffice.webContents)
  await until(
    "window.visitLog?.join()==='true,false' && document.querySelector('.cv-ask strong')?.textContent==='Sample latest'",
  )
  assert.equal(firstOffice.webContents.isAudioMuted(), false)
  assert.equal(await run('gardenDesktop.setListening(true)'), true)
  assert.equal(await run('gardenDesktop.setListening(false)'), true)
  await run("document.querySelector('.cv-approval .cv-options button').click()")
  await until(
    "document.querySelector('#conversation[data-phase=idle] .cv-entry textarea')?.value==='Juniper draft'",
  )
  assert.match(await run("document.querySelector('.cv-files').innerText"), /example.txt/)
  assert.equal(await run("JSON.stringify([localStorage,sessionStorage]).includes('Juniper draft')"), false)
  assert.equal(await win.webContents.executeJavaScript('gardenDesktop.attention([],false)'), false)
  responses.push('Keep open')
  firstOffice.close()
  await delay(150)
  assert.ok(!firstOffice.isDestroyed() && !win.isDestroyed() && !hosts.some((h) => h.closed))
  assert.equal(responses.length, 0)
  verified = true
  responses.push('Close now')
  console.log('Verified retained project isolation, pending review, staged file, draft and canceled close.')
  app.quit()
}

// Exercise the real IPC, local xterm assets and a disposable native PTY.
// The check's hidden window stands in for focus. No user profile is run.
async function checkTerminal(win) {
  const page = win.webContents
  const {run,until} = pageCheck(page)
  const { createRequire } = await import('node:module')
  const pty = createRequire(import.meta.url)('node-pty')
  const spawn = pty.spawn
  pty.spawn = (_file,_args,options) => {
    assert.equal(options.cwd,studio)
    return process.platform === 'win32'
      ? spawn(join(process.env.SystemRoot,'System32','cmd.exe'),['/d','/q'],options)
      : spawn('/bin/sh',[],options)
  }
  win.isFocused = () => true
  const click = (selector) => run('document.querySelector('+JSON.stringify(selector)+').click()')
  assert.equal(await run("gardenDesktop.intake({action:'discover'}).then(d=>d.candidates.length)"),1)
  await click('[data-command=terminal]')
  await until("document.querySelector('[data-td=create]')")
  await click('[data-td=create]')
  await until("document.querySelector('[data-td=accept]')")
  responses.push('Start terminal')
  await click('[data-td=accept]')
  await until("document.querySelector('.xterm-rows')?.textContent.trim()")
  await run("document.querySelector('.xterm-helper-textarea').focus()")
  for (const keyCode of 'echo garden-ready') page.sendInputEvent({type:'char',keyCode})
  page.sendInputEvent({type:'keyDown',keyCode:'Enter'})
  page.sendInputEvent({type:'keyUp',keyCode:'Enter'})
  await until("document.querySelector('.xterm-rows').textContent.includes('garden-ready')")
  await click('[data-td=hide]')
  await click('[data-command=terminal]')
  await until("document.querySelector('.xterm-rows').textContent.includes('garden-ready')")
  responses.push('End terminal')
  assert.equal(await run("gardenDesktop.terminal.list().then(({panes})=>gardenDesktop.terminal.close(panes[0].id))"),true)
  assert.equal(responses.length,0)
  writeFileSync(join(home,'passed'),'checked')
  app.quit()
}

async function verify(win, index) {
  const page = win.webContents
  const { run, until } = pageCheck(page)
  const prefs = page.getLastWebPreferences()
  assert.ok(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration && !prefs.devTools)
  while (!(await run("document.querySelector('#loading')?.hidden"))) await delay(120)
  assert.ok(await run("!!document.querySelector('canvas').getContext('webgl2')"))
  assert.equal(await run('typeof window.require'), 'undefined')
  const projects = await run('window.gardenDesktop.projects()')
  assert.equal(projects.length, index)
  assert.equal(menuItem('checkOffices').enabled, index > 1)
  if (index === 0) return welcomeCheck(page)
  assert.ok(menuItem('reader').enabled)
  assert.ok(menuItem('codexSignIn').enabled)
  assert.equal(await run('typeof window.gardenDesktop.signInCodex'), 'function')
  assert.equal(await run("window.gardenDesktop.returnChat('a'.repeat(24))"), 'unavailable')
  assert.equal(projects[0].name, index === 1 ? 'Juniper Studio' : 'Orchard')
  assert.equal(await run("fetch('api/codex').then(r=>r.status)"), 404)
  if (index === 1) {
    if (!packaged && process.env.GARDEN_CHECK_TERMINAL) return checkTerminal(win)
    await checkWorkspace(page)
    await companionCheck(win)
    // Preview only. Never write host settings or install a hook.
    const preview = await run(
      "fetch('api/hooks?host=claude').then(r=>r.json()).then(v=>v.hooks.SessionStart[0].hooks[0])",
    )
    assert.equal(preview.command, stableNode(process.env.npm_node_execpath))
    if (packaged) assert.equal(preview.args[0], join(app.getAppPath(), 'observer', 'capture.mjs'))
    assert.equal(await run('window.gardenDesktop.chooseProject()'), false)
    assert.ok(!win.isDestroyed())
    firstOffice = win
    await openDesk(page, true)
    responses.push('Keep open and switch')
    await run('window.gardenDesktop.chooseProject(); void 0')
    return
  }
  assert.equal(index, 2)
  await checkResting(page)
  assert.equal(picks, 2)
  assert.equal(menuItem('visitWaiting').enabled, false)
  assert.equal(menuItem('notify').checked, false)
  // Reception opens the same project picker as File → Find project office.
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'q',bubbles:true}))")
  await until("document.querySelector('#hq-visit [data-purpose]')")
  await run("document.querySelector('#hq-visit [data-purpose]').click()")
  await until("document.querySelector('#headquarters [data-find]')")
  await run("document.querySelector('#headquarters [data-rounds]').click()")
  await until("document.querySelector('#headquarters [data-visit]')?.textContent === 'Visit office'")
  const update = await run("document.querySelector('#headquarters .hq-story').innerText")
  assert.match(update, /Juniper Studio/)
  assert.match(update, /Review a permission request/)
  assert.doesNotMatch(update, /Sample latest|Juniper draft|example.txt/)
  await run("document.querySelector('#headquarters [data-next]').click()")
  await run("document.querySelector('#headquarters [data-return]').click()")
  await until("document.querySelector('#headquarters [data-find]')")
  await run("document.querySelector('#headquarters [data-find]').click()")
  await until("document.activeElement?.matches('[data-find-office]')")
  await until("document.querySelectorAll('.officeRow').length === 2")
  menuItem('checkOffices').click()
  await delay(100)
  assert.ok(await run("!!document.querySelector('dialog[open] #projectShelf')"))
  await run("document.querySelector('[data-campus]').click()")
  await until("document.querySelectorAll('#campus [data-site]').length === 3")
  assert.equal(
    await run("[...document.querySelectorAll('#campus [data-site] b')].at(-1).textContent"),
    'Headquarters',
  )
  // Open ground offers the next office. Nothing is chosen until it is visited.
  assert.equal(await run("document.querySelectorAll('#campus [data-plot]').length"), 1)
  assert.equal(await run("document.querySelectorAll('#campus .waiting').length"), 0)
  await run("document.querySelector('[data-survey]').click()")
  await until("!document.querySelector('[data-survey]').disabled")
  assert.equal(await run('document.activeElement?.dataset.site'), '1')
  assert.equal(await run('document.querySelector(\'[data-site="1"] .campus-hint\').textContent'), '2 waiting')
  assert.equal(
    await run("document.querySelector('.campus-readout span').textContent"),
    'Review a permission request',
  )
  assert.equal(menuItem('visitWaiting').enabled, false)
  await run("document.querySelector('.campus-close').click()")
  await until("document.querySelector('#stage #scene')")
  // A native check can bring the map forward, never switch a project.
  assert.equal(await run('gardenDesktop.setCompanion(true)'), true)
  await until("document.documentElement.dataset.companion === 'true'")
  menuItem('checkOffices').click()
  await until("document.activeElement?.matches('#campus [data-site].waiting')")
  assert.equal(await run("document.activeElement.querySelector('b').textContent"), 'Juniper Studio')
  assert.equal(await run("document.activeElement.querySelector('.campus-hint').textContent"), '2 waiting')
  assert.equal(await run("document.activeElement.getAttribute('aria-label')"), 'Juniper Studio · 2 waiting')
  assert.equal(
    await run("document.querySelector('[aria-current=location] .campus-hint').textContent"),
    'Here',
  )
  assert.equal(await run('document.documentElement.dataset.companion'), 'false')
  assert.equal(await run('gardenDesktop.projects().then(rows=>rows[0].name)'), 'Orchard')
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
  // The shortcut browses a snapshot. Only a deliberate refresh should
  // see the new hook before the original minute has elapsed.
  await recordHook(await projectKey(studio), 'claude', {
    cwd: studio,
    session_id: 'fixture',
    hook_event_name: 'SessionEnd',
  })
  await run("document.querySelector('.campus-close').focus()")
  menuItem('checkOffices').click()
  await until("document.activeElement?.matches('#campus [data-site].waiting')")
  await run("document.querySelector('[data-survey]').click()")
  await until("!document.querySelector('[data-survey]').disabled")
  assert.equal(await run("document.querySelectorAll('#campus .waiting').length"), 1)
  const [retained] = await run('gardenDesktop.checkOffices()')
  assert.deepEqual(retained, {
    key: projects[1].key,
    counts: { at: retained.counts.at, waiting: 1, working: 0, approvals: 1 },
  })
  await run("document.querySelector('dialog').requestClose()")
  await until("document.querySelector('#stage #scene')")
  assert.ok(
    await run("document.activeElement !== document.body && !document.activeElement.closest('dialog')"),
  )
  responses.push('Keep open')
  assert.equal(await run('gardenDesktop.forgetProject(' + JSON.stringify(projects[1].key) + ')'), false)
  assert.equal(menuItem('checkOffices').enabled, true)
  assert.ok(!(await page.capturePage()).isEmpty())
  // The project survives a real renderer reload. In-flight routes, active
  // companion mode and page state must belong only to the old document.
  assert.equal(await run('gardenDesktop.setCompanion(true)'), true)
  await until("document.documentElement.dataset.companion === 'true'")
  assert.equal(
    await run("gardenDesktop.attention([{id:'a'.repeat(24),personId:'b'.repeat(24)}],false)"),
    true,
  )
  assert.equal(menuItem('visitWaiting').enabled, true)
  await run('window.beforeReload = true')
  const reloaded = new Promise((resolve) => page.once('did-finish-load', resolve))
  page.reloadIgnoringCache()
  await reloaded
  await until(
    "document.querySelector('#loading')?.hidden && document.documentElement.dataset.companion === 'false'",
  )
  assert.equal(await run('window.beforeReload'), undefined)
  assert.equal(menuItem('companion').enabled, true)
  assert.equal(menuItem('companion').checked, false)
  assert.equal(menuItem('visitWaiting').enabled, false)
  assert.equal(menuItem('notify').checked, false)
  assert.equal(await run('gardenDesktop.claudeChoice()'), undefined)
  assert.equal(await run('gardenDesktop.projects().then(rows=>rows[0].name)'), 'Orchard')
  assert.equal(await run('gardenDesktop.attention([],false)'), true)
  await checkRestored(win, projects[1].key)
}

setTimeout(() => fail('Timed out waiting for the studio. Check WebGL 2 support.'), 70000)
app.on('browser-window-created', (_, win) => {
  win.show = () => {}
  win.focus = () => {}
  const index = packaged ? windows++ : ++windows
  win.webContents.once('did-finish-load', () => verify(win, index).catch(fail))
})
// A synthetic waiting signal, scoped to the disposable fixture.
await recordHook(await projectKey(studio), 'claude', {
  cwd: studio,
  session_id: 'fixture',
  hook_event_name: 'PermissionRequest',
})
await import('./main.mjs')
