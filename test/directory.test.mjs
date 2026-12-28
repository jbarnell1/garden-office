import test from 'node:test'
import assert from 'node:assert/strict'
import { buildingDirectory, directoryRows, windowMarkup, findDeskShortcut } from '../public/directory.js'
import { morningOffice } from '../scripts/morning.mjs'
import { buildOffice } from '../public/work.js'
import { roster } from '../public/roster.js'
import { releaseOffice } from '../public/release-office.js'

function fixture(resident) {
  const now = Date.now()
  const { events, worktrees } = morningOffice(now)
  const rows = roster(events, {}, now)
  if (resident) rows.push(resident)
  const assigned = resident ? { [resident.id]: 8 } : {}
  const office = buildOffice('morning', { assigned }, rows, now)
  return { office, worktrees, local: true }
}

function iris(unread = true) {
  const desk = releaseOffice({})
  desk.sync(
    {
      id: 'a'.repeat(24),
      config: { source: 'copilot' },
      state: 'paused',
      items: [{ tag: 'v2.1.0', unread }],
    },
    desk.revision,
  )
  return desk.person()
}

test('a resident keeps her assigned window and a searchable group outside all worktrees', () => {
  const resident = iris()
  const ctx = fixture(resident)
  const model = buildingDirectory(ctx, { byTree: true, focus: 'residents' })
  assert.equal(model.grouped, true)
  assert.deepEqual(model.windows, buildingDirectory(ctx).windows)
  const group = model.groups.at(-1)
  assert.equal(group.title, 'Residents')
  assert.deepEqual(group.desks, [model.windows[7]])
  assert.deepEqual([...model.lights], [resident.id])
  assert.equal(model.windows[7].state, 'New release')
  assert.equal(model.windows[7].needs, false)
  assert.match(directoryRows(model), /data-group="residents" aria-pressed="true"/)
  for (const query of ['iris desk 8', 'residents copilot', 'v2.1.0', 'new release floor 2']) {
    const result = buildingDirectory(ctx, { byTree: true, query })
    assert.deepEqual(
      result.matches.map((r) => r.id),
      [resident.id],
    )
  }
  const missing = buildingDirectory({ ...ctx, worktrees: ctx.worktrees.slice(0, 2) }, { byTree: true })
  assert.equal(missing.grouped, false)
  assert.match(directoryRows(missing), /Iris/)
})

test('a resident alone remains searchable and the offline directory hides watch details', () => {
  const resident = iris(false)
  const office = buildOffice('small', {}, [resident])
  const small = buildingDirectory({ office, local: true }, { byTree: true })
  assert.equal(small.grouped, false)
  assert.equal(small.filterable, true)
  assert.equal(small.windows[0].state, 'Paused')
  const ctx = { ...fixture(iris()), disconnected: true }
  const model = buildingDirectory(ctx, { byTree: true, focus: 'residents' })
  assert.equal(model.grouped, true)
  assert.equal(model.lights, null)
  assert.equal(model.windows[7].state, 'Offline')
  assert.match(directoryRows(model), /data-group="residents"[^>]*disabled/)
  for (const query of ['Iris paused', 'Iris copilot', 'v2.1.0', 'new release'])
    assert.deepEqual(buildingDirectory(ctx, { query }).matches, [])
})

test('worktree groups span floors and preserve quiet desks and physical seat order', () => {
  const ctx = fixture()
  const before = JSON.stringify(ctx.office.floors)
  const floor = buildingDirectory(ctx)
  const tree = buildingDirectory(ctx, { byTree: true, focus: ctx.worktrees[0].id })
  assert.equal(tree.grouped, true)
  assert.equal(tree.groups.length, 3)
  assert.equal(tree.groups[0].ticket, 'GARDEN-12')
  assert.deepEqual(
    tree.groups[0].desks.map((d) => [d.label, d.level, d.seat]),
    [
      ['Ivy', 0, 1],
      ['Finn', 1, 6],
    ],
  )
  assert.deepEqual(
    [...tree.lights],
    tree.groups[0].desks.map((d) => d.id),
  )
  assert.equal(floor.groups[0].level, 1)
  assert.deepEqual(floor.windows, tree.windows)
  assert.equal(tree.windows[3].label, 'Maya')
  assert.equal(tree.windows[3].state, 'Last seen')
  assert.equal(JSON.stringify(ctx.office.floors), before)
})

test('search lights matches while keeping out-of-scope approval windows amber and reachable', () => {
  const ctx = fixture()
  const model = buildingDirectory(ctx, { byTree: true, query: 'garden-18 CLAUDE' })
  assert.deepEqual(
    model.matches.map((d) => d.label),
    ['Elias'],
  )
  assert.equal(model.groups.length, 1)
  assert.doesNotMatch(directoryRows(model), /Finn/)
  assert.match(windowMarkup(model), /windowAsk.*Finn · Needs you/)
  const empty = buildingDirectory(ctx, { query: 'nothing matches' })
  assert.equal(empty.lights.size, 0)
  assert.match(directoryRows(empty), /No matching desks/)
  assert.match(windowMarkup(empty), /Finn · Needs you/)
})

test('numbered addresses match the exact desk, floor or checkout even when tickets share digits', () => {
  const ctx = fixture()
  const names = (query) => buildingDirectory(ctx, { query }).matches.map((d) => d.label)
  assert.deepEqual(names('Floor 02'), ['June', 'Finn'])
  assert.deepEqual(names('F2 codex'), ['Finn'])
  assert.deepEqual(names('Desk   2'), ['Theo'])
  assert.deepEqual(names('Worktree 2'), ['Maya', 'June'])
  assert.deepEqual(names('floor 3'), [])
})

test('no fake checkout or attention when the feed drops or a worktree disappears', () => {
  const ctx = fixture()
  const opts = { byTree: true, focus: ctx.worktrees[1].id }
  const offline = buildingDirectory({ ...ctx, disconnected: true }, opts)
  assert.equal(offline.lights, null)
  assert.doesNotMatch(directoryRows(offline) + windowMarkup(offline), /Needs you|GARDEN-/)
  const missing = buildingDirectory({ ...ctx, worktrees: ctx.worktrees.slice(0, 2) }, opts)
  assert.equal(missing.grouped, false)
  assert.equal(missing.lights, null)
  assert.match(directoryRows(missing), /June/)
})

test('desk search accepts accented names and local chat labels without printing private labels', () => {
  const ctx = fixture()
  const finn = ctx.office.floors[1].people.find((p) => p?.name === 'Finn')
  ctx.chatLabel = (p) => (p.id === finn.id ? 'Café release' : undefined)
  const options = { query: 'cafe RELEASE floor 2' }
  const result = buildingDirectory(ctx, options)
  assert.deepEqual(
    result.matches.map((r) => r.label),
    ['Finn'],
  )
  assert.doesNotMatch(directoryRows(result) + windowMarkup(result), /Café|release/)
  assert.equal(buildingDirectory({ ...ctx, disconnected: true }, options).matches.length, 0)
  assert.equal(buildingDirectory({ ...ctx, local: false }, options).matches.length, 0)
  finn.parent = 'someone-else'
  assert.equal(buildingDirectory(ctx, options).matches.length, 0)
  delete finn.parent
  finn.type = 'stale'
  assert.equal(buildingDirectory(ctx, options).matches.length, 0)
  finn.name = 'Renée'
  assert.equal(buildingDirectory(ctx, { query: 'renee' }).matches[0].id, finn.id)
})

test('the desk shortcut leaves composition, native reader commands and modified keys alone', () => {
  const key = { key: 'k', ctrlKey: true, metaKey: false }
  assert.equal(findDeskShortcut(key), true)
  assert.equal(findDeskShortcut({ ...key, ctrlKey: false, metaKey: true, key: 'K' }), true)
  for (const other of [
    { ctrlKey: false },
    { key: 'j' },
    { shiftKey: true },
    { metaKey: true },
    { altKey: true },
    { isComposing: true },
    { defaultPrevented: true },
    { repeat: true },
  ])
    assert.equal(findDeskShortcut({ ...key, ...other }), false)
})

test('sample workers and untrusted display labels never open new connections or inject markup', () => {
  const ctx = fixture()
  const sample = buildingDirectory({ ...ctx, local: false, office: buildOffice('test') }, { byTree: true })
  assert.equal(sample.grouped, false)
  assert.equal(sample.matches.length, 8)
  ctx.worktrees[1].label = '<svg/>'
  ctx.office.floors[0].people[1].name = '<img/>'
  const model = buildingDirectory(ctx, { byTree: true })
  assert.doesNotMatch(directoryRows(model) + windowMarkup(model), /<svg\/>|<img\/>/)
  assert.match(directoryRows(model), /&#60;img\/&#62;/)
})
