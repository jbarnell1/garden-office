import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { conversationLocation } from '../lib/conversations.mjs'
import { workspaceFolders } from '../lib/workspace-folders.mjs'

async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-workspace-'))
  t.after(() => rm(base, { recursive: true, force: true, maxRetries: 3 }))
  const root = join(base, 'office')
  const home = join(base, 'private')
  const first = join(base, 'One', 'tools')
  const second = join(base, 'Two', 'tools')
  await mkdir(root)
  await mkdir(join(first, '.git'), { recursive: true })
  await mkdir(second, { recursive: true })
  const open = (path = root) => workspaceFolders({ root: path, project: digest(path), home })
  const file = join(home, 'residents', digest(root), 'workspace-folders.json')
  return { open, root, home, first, second, file }
}

test('one visit stays in memory, promotion is explicit and folder authority is office-specific', async (t) => {
  const { open, first, second, file, home } = await fixture(t)
  const links = open()
  const { id } = await links.connect(first)
  assert.ok(isOpaque(id))
  assert.deepEqual(await links.connect(first), { status: 'ok', id })
  assert.deepEqual(await links.catalog(), [
    { id, path: first, label: 'tools', remembered: false, missing: false },
  ])
  assert.deepEqual(await open().catalog(), [])
  await assert.rejects(access(home), { code: 'ENOENT' })
  const before = await links.resolve(id)
  assert.equal(before.folder, (await conversationLocation(before)).folder)
  assert.equal(before.row.id, id)
  assert.equal(before.row.workspace, true)
  assert.equal((await links.connect(first, true)).id, id)
  const other = await links.connect(second)
  assert.ok(other.id && other.id !== id)
  assert.equal((await links.catalog()).length, 2)
  assert.deepEqual(await open().sources(), [before])
  assert.deepEqual(await open(second).catalog(), [])
  assert.equal(await open(second).resolve(id), undefined)
  assert.equal((await open(second).disconnect(id)).status, 'changed')
  const saved = JSON.parse(await readFile(file, 'utf8'))
  assert.deepEqual(saved.links, [{ id, path: first, folder: before.folder }])
  assert.deepEqual(await links.disconnect(id), { status: 'ok', id })
  assert.equal(await links.resolve(id), undefined)
  assert.equal(await open().resolve(id), undefined)
  assert.ok((await links.connect(first, true)).id !== id)
  assert.equal((await links.disconnect(id)).status, 'changed')
})

test('invalid native targets and an obsolete picker never establish a link', async (t) => {
  const { open, root, first, home } = await fixture(t)
  const links = open()
  for (const path of [
    root,
    null,
    {},
    '..',
    first + '\n',
    parse(root).root,
    '//server/folder',
    first + '\u202e',
  ]) {
    assert.equal((await links.connect(path, true)).status, 'invalid')
  }
  const file = join(first, 'notes.txt')
  await writeFile(file, 'local fixture')
  assert.equal((await links.connect(file)).status, 'invalid')
  assert.equal((await links.connect(first, first)).status, 'invalid')
  assert.equal(await links.resolve(first), undefined)
  assert.equal((await links.disconnect(first)).status, 'invalid')
  let calls = 0
  assert.equal((await links.connect(first, true, () => ++calls < 3)).status, 'changed')
  assert.deepEqual(await links.catalog(), [])
  await assert.rejects(access(home), { code: 'ENOENT' })
})

test('changing the checkout marker or replacing a linked folder requires a fresh selection', async (t) => {
  const { open, first, second } = await fixture(t)
  const links = open()
  const { id } = await links.connect(first, true)
  await rename(join(first, '.git'), join(first, 'earlier'))
  await mkdir(join(first, '.git'))
  assert.equal((await links.catalog())[0].missing, true)
  assert.equal(await open().resolve(id), undefined)
  assert.deepEqual(await links.sources(), [])
  assert.equal((await links.connect(first, true)).status, 'changed')
  assert.equal((await links.disconnect(id, () => false)).status, 'changed')
  assert.equal((await links.disconnect(id)).status, 'ok')
  const next = await links.connect(first, true)
  assert.notEqual(next.id, id)
  await rename(first, first + '-old')
  await mkdir(first)
  assert.equal(await links.resolve(next.id), undefined)
  await rename(first, first + '-replacement')
  try {
    await symlink(second, first, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (['EPERM', 'ENOTSUP', 'EACCES'].includes(error.code)) return
    throw error
  }
  assert.equal(await links.resolve(next.id), undefined)
  assert.equal((await links.connect(first)).status, 'invalid')
})

test('broken storage and a changed office hide saved paths and refuse stale writes', async (t) => {
  const { open, first, second, root, file } = await fixture(t)
  const links = open()
  const { id } = await links.connect(first, true)
  const original = await readFile(file, 'utf8')
  const state = JSON.parse(original)
  for (const broken of [
    '{',
    JSON.stringify({ ...state, project: digest('other') }),
    JSON.stringify({ ...state, links: [...state.links, ...state.links] }),
    JSON.stringify({ ...state, links: [{ ...state.links[0], path: '../sibling' }] }),
  ]) {
    await writeFile(file, broken)
    assert.deepEqual(await links.catalog(), [])
    assert.equal(await links.resolve(id), undefined)
    assert.equal((await links.connect(second, true)).status, 'unavailable')
    assert.equal((await links.disconnect(id)).status, 'unavailable')
    assert.equal(await readFile(file, 'utf8'), broken)
  }
  await writeFile(file, original)
  await rename(root, root + '-before')
  await mkdir(root)
  assert.deepEqual(await links.catalog(), [])
  assert.deepEqual(await open().catalog(), [])
  assert.equal(await links.resolve(id), undefined)
  assert.equal((await open().connect(second, true)).status, 'unavailable')
  assert.equal(await readFile(file, 'utf8'), original)
})

test('concurrent remembered picks are serialized and persisted disconnect invalidates other visits', async (t) => {
  const { open, first, second } = await fixture(t)
  const left = open()
  const right = open()
  const [a, b] = await Promise.all([left.connect(first, true), right.connect(second, true)])
  assert.ok(a.id && b.id)
  assert.equal((await open().sources()).length, 2)
  assert.equal((await left.connect(second)).id, b.id)
  await right.disconnect(b.id)
  assert.equal(await left.resolve(b.id), undefined)
  assert.equal((await left.catalog())[0].id, a.id)
})

test('a newly remembered folder supersedes a temporary link in another visit', async (t) => {
  const { open, first } = await fixture(t)
  const left = open()
  const right = open()
  const temp = await left.connect(first)
  const saved = await right.connect(first, true)
  assert.notEqual(saved.id, temp.id)
  assert.deepEqual(await left.catalog(), await right.catalog())
  assert.equal(await left.resolve(temp.id), undefined)
  assert.equal((await left.disconnect(saved.id)).status, 'ok')
  assert.deepEqual(await left.catalog(), [])
  assert.deepEqual(await right.catalog(), [])
})

test('a full office can remember a temporary folder or free a place by unlinking', async (t) => {
  const { open, root, second } = await fixture(t)
  const links = open()
  const folders = Array.from({ length: 32 }, (_, i) => join(root, 'package-' + i))
  for (const folder of folders) {
    await mkdir(folder)
    assert.equal((await links.connect(folder)).status, 'ok')
  }
  assert.equal((await links.connect(second)).status, 'full')
  const saved = await links.connect(folders[0], true)
  assert.equal(saved.status, 'ok')
  assert.equal((await open().catalog()).length, 1)
  await links.disconnect(saved.id)
  assert.equal((await links.connect(second)).status, 'ok')
})
