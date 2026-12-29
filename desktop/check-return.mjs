// Close the office twice over in a throwaway profile, with a made-up agent.
// The first run finishes a reply before it closes. The second one finds the
// same desk open, with the unsent text still in it. Nothing may ask.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { app, dialog, shell } from 'electron'
import { join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

// Private storage refuses Windows short paths. Keep this one canonical.
const home = await realpath(process.env.GARDEN_CHECK_HOME)
const profile = join(home, 'profile')
const root = join(home, 'Juniper Studio')
const mark = join(home, 'thread')
const again = existsSync(mark)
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
const answers = []
const trace = (...a) => process.env.GARDEN_TRACE && console.log(again ? 'second' : 'first', ...a)
dialog.showMessageBoxSync = (_, options) => {
  const index = options.buttons.indexOf(answers.shift())
  if (index < 0) return fail('Unexpected question: ' + options.message)
  assert.match(options.detail, /still being written/)
  return index
}

const draft = 'Then check the harbor map'
const hosts = []
let done = false
const conversationAdapters = {
  find: async (provider) => (provider === 'claude' ? { file: 'Example Claude', stamp: 'fixture' } : undefined),
  async open(_, { emit, resumeId }) {
    const host = {
      emit,
      id: resumeId ?? randomUUID(),
      sent: [],
      send: async (text) => host.sent.push(text),
      async close() {
        trace('closed', done)
        if (done) writeFileSync(join(home, again ? 'passed' : 'thread'), host.id)
      },
    }
    hosts.push(host)
    emit({ type: 'ready', hostId: host.id })
    return host
  },
}
const { projectServer } = await import('./visits.mjs')
const start = projectServer.start
projectServer.start = (options) => start({ ...options, conversationAdapters })

const field = "document.querySelector('#conversation .cv-entry textarea')"
async function verify(win) {
  const run = (code) => win.webContents.executeJavaScript(code, true)
  async function until(condition) {
    trace(condition.slice(0, 90))
    for (let i = 0; i < 120; i++) {
      if (await run('!!(' + condition + ')')) return
      await delay(100)
    }
    throw Error('Did not settle: ' + condition)
  }
  const type = (text) =>
    run(`{ const field = ${field}; field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event('input')) }`)
  await until("document.querySelector('#loading')?.hidden")
  if (again) {
    // Nobody clicks anything here.
    await until("document.querySelector('#conversation[data-phase=idle]')")
    await until(`${field}?.value === ${JSON.stringify(draft)}`)
    assert.equal(hosts.length, 1)
    assert.equal(hosts[0].id, readFileSync(mark, 'utf8'))
    assert.deepEqual(hosts[0].sent, [])
    done = true
    return app.quit()
  }
  await until("typeof window.gardenDesktop === 'object' && document.querySelector('canvas')")
  await delay(1500)
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'O',code:'KeyO',ctrlKey:true,shiftKey:true,bubbles:true}))")
  await until("document.querySelector('dialog[open] [data-preview]:enabled')")
  await run("document.querySelector('[data-preview]').click()")
  await until("document.querySelector('[data-trust]')")
  await run("document.querySelector('[data-trust]').click();document.querySelector('[data-open]').click()")
  await until("document.querySelector('#conversation[data-phase=idle]')")
  await type('Example message')
  await run("document.querySelector('#conversation [data-chat=send]').click()")
  await until("document.querySelector('#conversation[data-phase=working] .cv-entry textarea:not([readonly])')")
  await type(draft)
  await delay(900)
  // Finishing calls itself off when the person comes back to the window.
  let minimized = 0
  win.minimize = () => minimized++
  win.restore = () => win.emit('restore')
  answers.push('Finish, then close')
  win.close()
  await delay(1300)
  assert.equal(minimized, 1)
  assert.ok(!win.isDestroyed())
  win.emit('restore')
  hosts[0].emit({ type: 'text', text: 'Example reply' })
  hosts[0].emit({ type: 'done' })
  await until("document.querySelector('#conversation[data-phase=idle]')")
  await delay(1300)
  assert.ok(!win.isDestroyed(), 'coming back keeps the office open')
  await run("document.querySelector('#conversation .cv-entry textarea').value")
  // Now let it finish on its own.
  const text = `${field}.value`
  assert.equal(await run(text), draft)
  await type('Example message')
  await run("document.querySelector('#conversation [data-chat=send]').click()")
  await until("document.querySelector('#conversation[data-phase=working] .cv-entry textarea:not([readonly])')")
  await type(draft)
  answers.push('Finish, then close')
  win.close()
  assert.equal(minimized, 2)
  done = true
  hosts[0].emit({ type: 'text', text: 'Example reply' })
  hosts[0].emit({ type: 'done' })
}
app.on('browser-window-created', (_, win) => {
  win.show = () => {}
  win.focus = () => {}
  win.webContents.once('did-finish-load', () => verify(win).catch(fail))
})
setTimeout(() => fail('Timed out'), 60000)
await import('./main.mjs')
