import { test } from 'node:test'
import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, mkdtemp, mkdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { identifyFolder } from '../desktop/projects.mjs'
import { readerMenu } from '../desktop/reader.mjs'

async function setup(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'garden-reader-')))
  t.after(() => rm(root, { recursive: true, force: true }))
  const project = join(root, 'orchard')
  await mkdir(project)
  const folder = await identifyFolder(project)
  const binary = join(root, process.platform === 'win32' ? 'codex.exe' : 'codex')
  // Only a file header. No program is ever started by these tests.
  const magic = { win32: '4d5a0000', darwin: 'cffaedfe' }[process.platform] ?? '7f454c46'
  await writeFile(binary, Buffer.from(magic, 'hex'), { mode: 0o700 })
  try {
    await access(binary, constants.X_OK)
  } catch (error) {
    if (error.code !== 'EACCES') throw error
    t.skip('The temp folder is not executable. Set TMPDIR to an executable test directory to run this test.')
    return
  }
  const state = { folder, binary, current: true, picks: 0, dialogs: [], reads: [], launches: [] }
  const dialog = {
    showOpenDialog: async (_, options) => {
      assert.deepEqual(options.properties, ['openFile'])
      state.picks++
      return state.pick ?? { filePaths: [binary] }
    },
    showMessageBox: async (_, options) => {
      state.dialogs.push(options)
      assert.equal(options.defaultId, 0)
      assert.equal(options.cancelId, 0)
      if (options.buttons.includes('Connect')) assert.equal(options.checkboxChecked, false)
      return state.answer()
    },
  }
  const inspect = async (...args) => state.reads.push(args)
  const make = (initial) => readerMenu({ dialog, initial, inspect })
  const menu = make()
  state.run = (source = { folder: state.folder }, configure = menu) =>
    configure(
      source,
      () => state.current,
      async (options) => state.launches.push(options),
    )
  state.make = make
  return state
}

test('native reader requires an explicit folder, a file choice and fresh consent on the active window', async (t) => {
  const s = await setup(t)
  if (!s) return
  assert.equal(await s.run({}), false)
  assert.equal(s.picks, 0)
  s.pick = { canceled: true }
  assert.equal(await s.run(), false)
  assert.equal(s.dialogs.length, 0)
  s.pick = undefined
  s.answer = () => ({ response: 0, checkboxChecked: true })
  assert.equal(await s.run(), false)
  assert.ok(s.dialogs[0].detail.includes(s.folder.root))
  assert.ok(s.dialogs[0].detail.includes(s.binary))
  s.answer = () => {
    s.current = false
    return { response: 1 }
  }
  assert.equal(await s.run(), false)
  assert.deepEqual(s.launches, [])
  assert.deepEqual(s.reads, [])
})

test('the reader remembers only the CLI. Limits, connection and folder consent expire', async (t) => {
  const s = await setup(t)
  if (!s) return
  s.answer = () => ({ response: 1, checkboxChecked: true })
  assert.ok(await s.run())
  const { codex } = s.launches[0]
  assert.equal(codex.binary, s.binary)
  assert.equal(codex.limits, true)
  assert.equal(s.reads.length, 0)
  await codex.inspect(codex.binary, [s.folder.root], true)
  assert.equal(s.reads.length, 1)
  assert.ok(await s.run({ folder: s.folder, resolveChat: () => {} }))
  assert.deepEqual(s.launches[1], {})
  const second = await identifyFolder(tmpdir())
  s.answer = () => ({ response: 1 })
  assert.ok(await s.run({ folder: second }))
  assert.equal(s.launches[2].codex.limits, false)
  assert.ok(s.dialogs[2].detail.includes(second.root))
  assert.equal(s.picks, 1)
  s.answer = () => ({ response: 2 })
  s.pick = { canceled: true }
  assert.equal(await s.run(), false)
  assert.equal(s.launches.length, 3)
})

test('a launch CLI is a suggestion only and a changed file stops later reads', async (t) => {
  const s = await setup(t)
  if (!s) return
  const menu = s.make(s.binary)
  s.answer = () => ({ response: 0 })
  assert.equal(await s.run(undefined, menu), false)
  assert.equal(s.picks, 0)
  s.answer = () => ({ response: 1 })
  assert.ok(await s.run(undefined, menu))
  const { codex } = s.launches[0]
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(codex.inspect(s.binary, [s.folder.root], false, controller.signal), {
    name: 'AbortError',
  })
  await writeFile(s.binary, '#!/bin/sh\n')
  await assert.rejects(codex.inspect(s.binary, [s.folder.root]), /CLI changed/)
  await assert.rejects(s.run(undefined, menu), /native binary/)
  assert.equal(s.picks, 1)
  assert.equal(s.dialogs.length, 2)
  assert.equal(s.reads.length, 0)
})

test('a replacement project or CLI cannot take over an open confirmation', async (t) => {
  const s = await setup(t)
  if (!s) return
  s.answer = async () => {
    await rename(s.folder.root, s.folder.root + '-previous')
    await mkdir(s.folder.root)
    return { response: 1 }
  }
  await assert.rejects(s.run(), /Project changed/)
  s.folder = await identifyFolder(s.folder.root)
  s.answer = async () => {
    await writeFile(s.binary, 'changed')
    return { response: 1 }
  }
  await assert.rejects(s.run(), /CLI changed/)
  assert.deepEqual(s.launches, [])
  assert.deepEqual(s.reads, [])
})

test('canceling a conversation close prevents connecting or disconnecting the reader', async (t) => {
  const s = await setup(t)
  if (!s) return
  const configure = s.make()
  s.answer = () => ({ response: 1 })
  const current = () => true
  const keepOpen = async () => false
  assert.equal(await configure({ folder: s.folder }, current, keepOpen), false)
  assert.equal(await configure({ folder: s.folder, resolveChat: () => {} }, current, keepOpen), false)
  assert.deepEqual(s.reads, [])
})
