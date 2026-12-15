import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { identifyFolder, projectShelf } from '../desktop/projects.mjs'
import { projectCards, demoOffices } from '../public/projects.js'

async function folders(t) {
  const home = await mkdtemp(join(tmpdir(), 'garden-shelf-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  return async (dir) => {
    const path = join(home, dir)
    await mkdir(path, { recursive: true })
    return identifyFolder(path)
  }
}

test('only explicitly visited folders become shortcuts and history stays in one session', async (t) => {
  const make = await folders(t)
  const shelf = projectShelf()
  const first = await make('private/Orchard')
  const other = await make('separate/Spruce')
  shelf.visit(first)
  const [row] = shelf.list()
  assert.equal(row.name, 'Orchard')
  assert.equal(row.active, true)
  assert.equal(shelf.forget(row.key), false)
  assert.equal(await shelf.reopen(row.key), undefined)
  assert.deepEqual(projectShelf().list(), [])
  shelf.visit(other)
  assert.equal(shelf.list().length, 2)
  assert.doesNotMatch(JSON.stringify(shelf.list()), /private|separate|device|file|root|path/)
  assert.equal(await shelf.reopen(first.root), undefined)
  assert.equal(await shelf.reopen({ key: row.key }), undefined)
  shelf.visit(await shelf.reopen(row.key))
  assert.deepEqual(shelf.list()[0], row)
  assert.equal(shelf.list().length, 2)
  const last = shelf.list()[1]
  assert.equal(shelf.forget(last.key), true)
  assert.equal(await shelf.reopen(last.key), undefined)
  assert.deepEqual(await identifyFolder(other.root), other)
  for (let i = 0; i < 7; i++) shelf.visit(await make('team' + i))
  assert.equal(shelf.list().length, 6)
  assert.equal(await shelf.reopen(row.key), undefined)
})

test('same-name projects require a native location check and replacements invalidate old keys', async (t) => {
  const make = await folders(t)
  const first = await make('one/Spring')
  const second = await make('two/spring')
  const shelf = projectShelf()
  shelf.visit(first)
  shelf.visit(second)
  const [a, b] = shelf.list()
  assert.equal(a.duplicate, true)
  assert.notEqual(a.number, b.number)
  assert.equal(
    await shelf.reopen(b.key, async (root) => {
      assert.equal(root, first.root)
      return false
    }),
    undefined,
  )
  assert.deepEqual(await shelf.reopen(b.key, async () => true), first)
  await rename(first.root, first.root + '-old')
  const replacement = await make('one/Spring')
  await assert.rejects(
    shelf.reopen(b.key, async () => true),
    /changed/,
  )
  shelf.visit(replacement)
  assert.equal(await shelf.reopen(b.key), undefined)
})

test('only demo routes appear on Pages and project names are escaped', () => {
  const rows = demoOffices('#morning')
  assert.deepEqual(
    rows.map((r) => r.key),
    ['', '#morning', '#tour'],
  )
  const cards = projectCards(rows, true)
  assert.ok(rows[1].active)
  assert.doesNotMatch(cards, /data-forget|data-office="#morning"/)
  assert.equal(demoOffices('#anything')[0].active, true)
  const local = projectCards([{ name: '<img/>', key: '" onclick="bad', art: 0 }])
  assert.doesNotMatch(local, /<img\/>|onclick="bad/)
  assert.match(local, /&#60;img/)
})
