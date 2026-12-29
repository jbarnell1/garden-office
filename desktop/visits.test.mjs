import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, mkdir, readFile, realpath, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { retainedVisits } from './visits.mjs'
import { projectShelf, identifyFolder } from './projects.mjs'
import { switchChoice, leavingChoice, confirmForget } from './policy.mjs'

async function fixture(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'garden-visits-')))
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  const visits = retainedVisits()
  const shelf = projectShelf()
  async function visit(name) {
    const path = join(dir, name)
    await mkdir(path, { recursive: true })
    const log = []
    let destroyed = false
    const folder = await identifyFolder(path)
    const view = {
      folder,
      log,
      allows: (url) => url === 'private',
      activeConversations: () => 2,
      setResting: (on) => {
        log.push(on)
        return true
      },
      win: {
        hide() {
          log.push('hidden')
        },
        isDestroyed: () => destroyed,
        destroy() {
          assert.equal(destroyed, false)
          destroyed = true
          visits.remove(view)
        },
        webContents: {
          setAudioMuted: (v) => log.push(['muted', v]),
          send: (...args) => log.push(args),
          getURL: () => 'private',
          isCrashed: () => false,
        },
      },
    }
    return view
  }
  return { visit, visits, shelf }
}

test('only two inactive studios can be kept, and a returning one frees its slot', async (t) => {
  const { visits, visit } = await fixture(t)
  const a = await visit('one/River')
  const b = await visit('two/River')
  const c = await visit('third')
  visits.keep(a)
  assert.deepEqual(a.log, [true, ['muted', true], ['garden:sound-stop'], ['garden:resting', true], 'hidden'])
  visits.keep(b)
  assert.equal(visits.count(), 4)
  assert.equal(visits.find(a.folder), a)
  assert.equal(visits.room(c), false)
  assert.equal(visits.room(b), true)
  assert.throws(() => visits.keep(c))
  assert.equal(await visits.prepare(a, b.folder, () => true), false)
  assert.equal(await visits.prepare(a, a.folder, () => true), true)
  assert.equal(a.log.at(-1), false)
  visits.remove(a)
  visits.keep(c)
  visits.closeAll()
  assert.ok(!a.win.isDestroyed() && b.win.isDestroyed() && c.win.isDestroyed())
  assert.equal(visits.count(), 0)
  visits.closeAll()
})

test('missing or replaced folders, expired generations and changed locations never unlock a stale view', async (t) => {
  const { visits, visit } = await fixture(t)
  const a = await visit('same')
  visits.keep(a)
  const path = a.folder.root
  await rename(path, path + '.old')
  await mkdir(path)
  assert.equal(await visits.prepare(a, a.folder, () => true), false)
  assert.equal(await visits.prepare(a, await identifyFolder(path), () => true), false)
  assert.equal(a.log.includes(false), false)
  const b = await visit('second')
  visits.keep(b)
  b.win.webContents.getURL = () => 'other'
  assert.equal(await visits.prepare(b, b.folder, () => true), false)
  b.win.webContents.getURL = () => 'private'
  let fresh = true
  b.setResting = (on) => {
    fresh = false
    b.log.push(on)
    return true
  }
  assert.equal(await visits.prepare(b, b.folder, () => fresh), false)
  assert.deepEqual(b.log.slice(-2), [false, true])
  b.setResting = () => false
  assert.equal(await visits.prepare(b, b.folder, () => true), false)
  assert.equal(visits.count(), 4)
  visits.closeAll()
})

test('a retained project remains reachable through six-place shelf churn and duplicate names', async (t) => {
  const { visits, visit, shelf } = await fixture(t)
  const a = await visit('one/Sunroom')
  shelf.visit(a.folder)
  const { key } = shelf.list()[0]
  visits.keep(a)
  for (let i = 0; i < 9; i++) shelf.visit((await visit(i + '/Sunroom')).folder, i, visits.folders())
  assert.equal(shelf.list().length, 6)
  assert.equal(visits.find(shelf.folderFor(key)), a)
  assert.equal(await shelf.reopen(key, async () => false), undefined)
  assert.deepEqual(await shelf.reopen(key, async (p) => p === a.folder.root), a.folder)
  assert.equal(shelf.forget(shelf.list()[0].key), false)
  assert.equal(shelf.forget(key), true)
  assert.equal(shelf.folderFor(key), undefined)
})

test('switch, quit and forget each default to preserving current work', () => {
  let choice = 0,
    options
  const left = { working: 1, waiting: 0, unsaved: 0 }
  const source = { win: {}, activeConversations: () => 1, leaving: () => left }
  const dialog = {
    showMessageBoxSync(win, opts) {
      assert.equal(source.win, win)
      assert.equal(opts.cancelId, 0)
      assert.equal(opts.defaultId, 0)
      options = opts
      return choice
    },
  }
  assert.equal(switchChoice(source, dialog, true), 'stay')
  assert.equal(switchChoice(source, dialog, false), 'stay')
  const parked = { leaving: () => ({ working: 1, waiting: 1, unsaved: 0 }) }
  assert.equal(leavingChoice([source, parked], dialog), 'stay')
  assert.match(options.detail, /2 replies are still being written.*\nSomeone is waiting/)
  assert.deepEqual(options.buttons, ['Keep open', 'Finish, then close', 'Close now'])
  assert.equal(confirmForget(source, dialog, { root: 'untouched' }), false)
  choice = 1
  assert.equal(switchChoice(source, dialog, true), 'keep')
  assert.equal(switchChoice(source, dialog, false), 'close')
  assert.equal(confirmForget(source, dialog, { root: 'untouched' }), true)
  choice = 2
  assert.equal(switchChoice(source, dialog, true), 'close')
  assert.equal(leavingChoice([source, parked], dialog), 'close')
  choice = 1
  assert.equal(leavingChoice([source, parked], dialog), 'finish')
  // Resting conversations stay open behind the next project without a word.
  options = undefined
  left.working = 0
  assert.equal(switchChoice(source, dialog, true), 'keep')
  assert.equal(switchChoice(source, dialog, false), 'close')
  assert.equal(options, undefined)
})

test('resting rotates a private document generation and sends only a boolean to the app', async () => {
  const ipcRenderer = new EventEmitter()
  const calls = [],
    states = []
  ipcRenderer.invoke = async (...args) => {
    calls.push(args)
  }
  let api
  const window = new EventTarget(),
    document = { documentElement: { dataset: {} } }
  const contextBridge = {
    exposeInMainWorld: (_, v) => {
      api = v
    },
  }
  runInNewContext(await readFile(new URL('./preload.cjs', import.meta.url), 'utf8'), {
    window,
    document,
    Event,
    process: { platform: 'darwin' },
    require: () => ({ contextBridge, ipcRenderer }),
  })
  const unsubscribe = api.onResting((...args) => states.push(args))
  ipcRenderer.emit('garden:ready', {}, 5)
  await api.setListening(true)
  assert.equal((await api.chooseWorkspace('/project')).status, 'invalid')
  assert.equal((await api.disconnectWorkspace('/project')).status, 'invalid')
  assert.equal((await api.gatherFolders('/project')).status, 'invalid')
  await api.chooseWorkspace()
  ipcRenderer.emit('garden:resting', { sender: 'private' }, true, 99)
  ipcRenderer.emit('garden:cadence', {}, 'normal')
  assert.equal(document.documentElement.dataset.cadence, 'pause')
  await api.setListening(false)
  ipcRenderer.emit('garden:resting', {}, false, 'invalid')
  ipcRenderer.emit('garden:resting', {}, false, 7)
  await api.setListening(true)
  await api.chooseWorkspace(true)
  await api.gatherFolders('file')
  await api.disconnectWorkspace('b'.repeat(24))
  unsubscribe()
  ipcRenderer.emit('garden:resting', {}, true)
  assert.deepEqual(states, [[true], [false]])
  assert.deepEqual(calls, [
    ['garden:listening', 5, true],
    ['garden:choose-workspace', 5, false],
    ['garden:listening', undefined, false],
    ['garden:listening', 7, true],
    ['garden:choose-workspace', 7, true],
    ['garden:gather-folders', 7, 'file'],
    ['garden:disconnect-workspace', 7, 'b'.repeat(24)],
  ])
})
