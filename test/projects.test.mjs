import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { identifyFolder, projectShelf } from '../desktop/projects.mjs'
import { projectCards, demoOffices } from '../public/projects.js'
import { digest } from '../observer/events.mjs'
import { preferences } from '../lib/preferences.mjs'
import { conversationHistory } from '../lib/conversation-history.mjs'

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

test('project search checks live desk labels and opt-in links without exporting metadata', async (t) => {
  const make = await folders(t)
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = (await make('state')).root
  t.after(() => {
    if (previous) process.env.GARDEN_OFFICE_HOME = previous
    else delete process.env.GARDEN_OFFICE_HOME
  })
  const shelf = projectShelf()
  const sea = await make('private/Sea')
  const grove = await make('Grove')
  shelf.visit(sea)
  shelf.visit(grove)
  const [here, away] = shelf.list()
  const live = (folder, matches) => folder === grove && matches('Zoë', 'Booking')
  const history = conversationHistory(digest(sea.root))
  await history.remember({
    provider: 'codex',
    hostId: '0bb619fb-0cfa-4926-86e4-f95e96a9f898',
    folder: digest(sea.root),
    name: 'Iris',
    topic: 'Billing review',
    seat: 3,
    model: 'gpt-5',
    at: Date.now(),
  })
  assert.deepEqual(await shelf.search('Sea', live), [{ key: away.key, match: 'project' }])
  assert.deepEqual(await shelf.search('grove zoe book', live), [{ key: here.key, match: 'live' }])
  const found = await shelf.search('sea iris REVIEW', live)
  assert.deepEqual(found, [{ key: away.key, match: 'recent' }])
  assert.match(projectCards([{ ...away, ...found[0] }]), /Saved in Recent/)
  for (const term of ['private', 'codex', 'gpt-5', '0bb619fb', 'Zoe review', 'a'.repeat(161), '\n', null])
    assert.deepEqual(await shelf.search(term, live), [])
  const [card] = await history.list()
  const outfit = (name) => ({ name, role: 'Reviewer', sprite: 1 })
  const current = 'a'.repeat(24)
  const prior = 'b'.repeat(24)
  const cast = { ['chat:' + prior]: outfit('Linden') }
  const prefs = preferences(digest(grove.root))
  await prefs.save({ cast }, 'studio')
  const renamed = (folder, matches) => folder === grove && matches('Piper', 'Test coverage', current, prior)
  assert.deepEqual(await shelf.search('Linden test', renamed), [{ key: here.key, match: 'live' }])
  cast['chat:' + current] = outfit('Aster')
  await prefs.save({ cast }, 'studio')
  assert.deepEqual(await shelf.search('Linden', renamed), [])
  assert.deepEqual(await shelf.search('Aster', renamed), [{ key: here.key, match: 'live' }])
  assert.deepEqual(await shelf.search('Piper', renamed), [{ key: here.key, match: 'live' }])
  await preferences(digest(sea.root)).save({ cast: { ['chat:' + card.id]: outfit('Fennel') } }, 'studio')
  assert.deepEqual(await shelf.search('Fennel', renamed), [{ key: away.key, match: 'recent' }])
  await history.forget(card.id)
  assert.deepEqual(await shelf.search('Fennel', renamed), [])
  assert.deepEqual(await shelf.search('iris', live), [])
})

test('a late office search cannot resurrect a forgotten or replaced folder', async (t) => {
  const make = await folders(t)
  const original = await make('Orchard')
  const other = await make('Pines')
  const shelf = projectShelf()
  shelf.visit(original)
  shelf.visit(other)
  const [, away] = shelf.list()
  const none = () => false
  const entries = [
    { name: 'Iris', topic: 'Release' },
    { name: 'Maya', topic: 'Merge' },
  ]
  const saved = async (id) => (id === digest(original.root) ? entries : [])
  assert.deepEqual(await shelf.search('Maya release', none, saved), [])
  const late = shelf.search('Iris', none, saved)
  await shelf.search('Maya', none, saved)
  assert.deepEqual(await late, [])
  const changing = await shelf.search('Iris', none, async (id) => {
    if (id !== digest(original.root)) return []
    await rename(original.root, original.root + '-old')
    await mkdir(original.root)
    return entries
  })
  assert.deepEqual(changing, [])
  assert.deepEqual(await shelf.search('Iris', (folder) => folder === original, saved), [])
  const pending = shelf.search('Maya', none, saved)
  assert.ok(shelf.forget(away.key))
  assert.deepEqual(await pending, [])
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
    ['', '#home', '#hq', '#firstday', '#morning', '#tour', '#conversation', '#iris', '#inside'],
  )
  const cards = projectCards(rows, true)
  assert.equal(rows.find((r) => r.active)?.key, '#morning')
  assert.doesNotMatch(cards, /data-forget|data-office="#morning"/)
  assert.equal(demoOffices('#anything')[0].active, true)
  const local = projectCards([{ name: '<img/>', key: '" onclick="bad', art: 0 }])
  assert.doesNotMatch(local, /<img\/>|onclick="bad/)
  assert.match(local, /&#60;img/)
})
