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

test('return times stay private to the reopened project and its selected checkouts', async (t) => {
  const make = await folders(t)
  const one = await make('Juniper')
  const two = await make('Birch')
  const three = await make('Orchard')
  const ids = ['a'.repeat(24), 'b'.repeat(24)]
  const shelf = projectShelf()
  const at = 1_800_000_000_000
  shelf.visit(one)
  assert.equal(shelf.view(ids), undefined)
  shelf.visit(two, at)
  assert.equal(shelf.view([]), undefined)
  shelf.visit(three, at + 1)
  assert.doesNotMatch(JSON.stringify(shelf.list()), /departure|scope|180000000000/)
  shelf.visit(one)
  assert.equal(shelf.view(ids.slice().reverse()), at)
  assert.equal(shelf.view(ids), undefined)
  shelf.visit(two)
  assert.equal(shelf.view([]), at + 1)
  shelf.visit(one)
  assert.equal(shelf.view(ids.slice(1)), undefined)
  assert.equal(shelf.view(ids), undefined)
  shelf.visit(one)
  assert.equal(shelf.view(ids), undefined)
})

test('forgetting, leaving Example and invalid checkout keys cannot produce a return', async (t) => {
  const make = await folders(t)
  const one = await make('Valley')
  const two = await make('Ridge')
  const shelf = projectShelf()
  shelf.visit(one)
  for (const scope of [null, 42, ['not a key'], Array(51).fill('a'.repeat(24))]) {
    shelf.view([])
    shelf.view(scope)
    shelf.visit(two)
    shelf.visit(one)
    assert.equal(shelf.view(scope), undefined)
    assert.equal(shelf.view([]), undefined)
  }
  shelf.visit(two)
  assert.ok(shelf.forget(shelf.list()[1].key))
  shelf.visit(one)
  assert.equal(shelf.view([]), undefined)
})

test('only demo routes appear on Pages and project names are escaped', () => {
  const rows = demoOffices('#morning')
  assert.deepEqual(
    rows.map((r) => r.key),
    ['', '#firstday', '#morning', '#tour', '#conversation', '#iris', '#inside'],
  )
  const cards = projectCards(rows, true)
  assert.equal(rows.find((r) => r.active)?.key, '#morning')
  assert.doesNotMatch(cards, /data-forget|data-office="#morning"/)
  assert.equal(demoOffices('#anything')[0].active, true)
  const local = projectCards([{ name: '<img/>', key: '" onclick="bad', art: 0 }])
  assert.doesNotMatch(local, /<img\/>|onclick="bad/)
  assert.match(local, /&#60;img/)
})
