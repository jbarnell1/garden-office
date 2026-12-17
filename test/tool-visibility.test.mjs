import test from 'node:test'
import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'
import { tmpdir } from 'node:os'
import { validTools } from '../public/contracts-tools.js'
import { toolVisibility } from '../lib/tool-visibility.mjs'
import { startServer } from '../server.mjs'

// Only metadata operations are provided.
function fixture(entries) {
  const visits = []
  const files = {
    async lstat(path) {
      visits.push(path)
      const value = entries[path]
      if (!value) throw Error('Private path ' + path)
      return {
        isFile: () => ['file', 'executable'].includes(value),
        isDirectory: () => value === 'dir',
        isSymbolicLink: () => value.startsWith('link:'),
      }
    },
    async readlink(path) {
      return entries[path].slice(5)
    },
    async access(path, mode) {
      if (mode !== constants.X_OK || entries[path] !== 'executable') throw Error('Denied')
    },
  }
  return { visits, files }
}

test('only bounded command names reach the filesystem', async () => {
  const { visits, files } = fixture({})
  for (const input of [
    undefined,
    null,
    'tool',
    [],
    [true],
    [''],
    ['a', 'a'],
    ['a'.repeat(41)],
    ['tool.exe'],
    ['/bin/tool'],
    ['dir\\tool'],
    ['../name'],
    ['-arg'],
    ['a b'],
    ['CON'],
    ['Lpt1'],
    ['run;id'],
    ['$PATH'],
    ['a\u202e'],
    ['test\0'],
    Array(9).fill('x'),
  ]) {
    assert.equal(validTools(input), false)
    await assert.rejects(toolVisibility(input, undefined, { files }), RangeError)
  }
  assert.deepEqual(visits, [])
})

test('Unix executable visibility follows bounded local links, including Homebrew-style layouts', async () => {
  const { visits, files } = fixture({
    '/opt': 'dir',
    '/opt/bin': 'dir',
    '/opt/bin/test-cli': 'link:../Cellar/test-cli',
    '/opt/Cellar': 'dir',
    '/opt/Cellar/test-cli': 'executable',
    '/opt/bin/notes': 'file',
    '/opt/bin/folder': 'dir',
    '/opt/bin/cycle': 'link:cycle',
    '/opt/bin/share': 'link://server/private',
    '/opt/bin/mount': 'link:/Volumes/Remote/app',
    '/opt/network': 'link://server/bin',
  })
  const path = 'bin:.:/opt/bin:/opt/network/bin://server/bin:/Network/Remote:/net/host:/opt/../unsafe'
  const results = await toolVisibility(
    ['test-cli', 'notes', 'folder', 'cycle', 'share', 'mount', 'none'],
    undefined,
    { windows: false, path, files },
  )
  assert.deepEqual(results, [true, false, false, false, false, false, false])
  assert.ok(visits.every((file) => file.startsWith('/opt')))
  assert.equal(visits.filter((file) => file === '/opt/bin').length, 1)
  assert.equal(
    visits.some((file) => file.startsWith('/opt/network/')),
    false,
  )
})

test('Windows skips UNC, drive-relative, device, other drives and junctions before probing', async () => {
  const { visits, files } = fixture({
    'C:\\Apps': 'dir',
    'C:\\Apps\\sample.exe': 'file',
    'C:\\Apps\\script.cmd': 'file',
    'C:\\Apps\\other.ps1': 'file',
    'C:\\Apps\\folder.exe': 'dir',
    'C:\\Apps\\link.exe': 'link:\\\\server\\name',
    'C:\\redirect': 'link:\\\\server\\share',
  })
  const path = [
    '.',
    '',
    'C:bin',
    '\\bin',
    '\\\\server\\share',
    '\\\\?\\C:\\folder',
    '//server/other',
    'Z:\\mapped',
    'C:\\redirect\\bin',
    'C:\\Apps',
  ].join(';')
  const options = { windows: true, drive: 'C:', extensions: '.COM;.EXE;.CMD;.PS1', path, files }
  assert.deepEqual(
    await toolVisibility(['sample', 'script', 'other', 'folder', 'link'], undefined, options),
    [true, true, false, false, false],
  )
  assert.ok(visits.every((file) => file === 'C:\\redirect' || file.startsWith('C:\\Apps')))
  assert.equal(
    visits.some((file) => file.endsWith('.ps1')),
    false,
  )
})

test('only the private project route can return visibility flags, without invoking a provider', async (t) => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'tool-check-'))
  const projectPath = join(root, 'project')
  const bin = join(root, 'private tools')
  const keys = ['PATH', 'PATHEXT', 'SystemDrive', 'GARDEN_OFFICE_HOME']
  const before = keys.map((key) => process.env[key])
  let app
  t.after(async () => {
    try {
      await app?.close()
    } finally {
      keys.forEach((key, i) => {
        if (before[i] === undefined) delete process.env[key]
        else process.env[key] = before[i]
      })
      await rm(root, { recursive: true, force: true, maxRetries: 3 })
    }
  })
  await mkdir(projectPath)
  await mkdir(bin)
  const windows = process.platform === 'win32'
  await writeFile(join(bin, windows ? 'fixture.exe' : 'fixture'), 'inert fixture', { mode: 0o700 })
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  process.env.PATH = bin
  if (windows) {
    process.env.SystemDrive = parse(bin).root.slice(0, 2)
    process.env.PATHEXT = '.EXE'
  }
  let calls = 0
  const adapter = () => {
    calls++
  }
  const body = { action: 'tools', names: ['fixture', 'missing'] }
  const post = (data = body, origin = new URL(app.url).origin) =>
    fetch(app.url + 'api/conversations', {
      method: 'POST',
      headers: { origin, 'X-Garden': 'conversations', 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  app = await startServer({ projectPath, conversationAdapters: { find: adapter, open: adapter } })
  const response = await post()
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { status: 'ok', visible: [true, false] })
  assert.equal((await post({ ...body, path: bin })).status, 400)
  assert.equal((await post({ ...body, names: ['fixture --flag'] })).status, 400)
  assert.equal((await post(body, 'https://outside.invalid')).status, 403)
  assert.equal(calls, 0)
  await app.close()
  app = await startServer({ exampleRoot: projectPath })
  assert.equal((await post()).status, 403)
})
