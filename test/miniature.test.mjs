import { test } from 'node:test'
import assert from 'node:assert/strict'
import { floorCards, miniature } from '../public/miniature.js'
import { buildOffice } from '../public/work.js'
import { filterPrefs } from '../lib/preferences.mjs'
import { buildingDirectory } from '../public/directory.js'

test('floor names follow roles rather than the alternating style and stay distinct in tall offices', () => {
  const roles = ['planning', 'studio', 'review', 'studio', 'teams', 'github', ...Array(44).fill('studio')]
  const { floors } = buildOffice('hill', { width: 10, depth: 8, roles })
  const names = floors.map((f) => f.plan.name)
  assert.deepEqual(names.slice(0, 4), ['Planning loft', 'Review room', 'Code workshop', 'Garden studio'])
  assert.equal(new Set(names).size, 25)
  const smaller = buildOffice('hill', { width: 10, depth: 8, roles: roles.slice(0, 18) })
  assert.deepEqual(
    smaller.floors.map((f) => f.plan.name),
    names.slice(0, 9),
  )
})

test('custom names belong to levels, survive closed floors and cannot change station placement', () => {
  const initial = buildOffice('ridge')
  const studio = { ...initial.settings, floorNames: [' Garden studio  ', 'Rain\u202eroom', 42, null] }
  const clean = filterPrefs({ studio }).studio
  assert.deepEqual(clean.floorNames, ['Garden studio', 'Rainroom'])
  const short = buildOffice('ridge', { ...clean, roles: clean.roles.slice(0, 2) })
  assert.equal(short.floors.length, 1)
  const reopened = buildOffice('ridge', { ...short.settings, roles: clean.roles })
  assert.deepEqual(
    reopened.floors.map((f) => f.plan.name),
    clean.floorNames,
  )
  assert.deepEqual(
    reopened.floors.map((f) => f.plan.stations),
    initial.floors.map((f) => f.plan.stations),
  )
  assert.equal(buildingDirectory({ office: reopened }, { query: 'rainroom' }).matches.length, 4)
  const bounded = filterPrefs({ studio: { floorNames: Array(100).fill('x'.repeat(100)) } }).studio.floorNames
  assert.equal(bounded.length, 25)
  assert.ok(bounded.every((n) => n.length === 20))
})

test('models reflect real desk counts, dimensions and furniture, including vacancies', () => {
  for (const width of [10, 11, 12.4, 14, 16.4]) {
    const base = { width, depth: 11.2, roles: Array(13).fill('studio') }
    const { floors } = buildOffice('bay', base, [])
    for (const f of floors) {
      const model = miniature(f)
      assert.equal((model.match(/class="modelDesk"/g) ?? []).length, f.plan.stations.length)
      assert.doesNotMatch(model, /NaN|undefined|Infinity/)
    }
    assert.notEqual(
      miniature(floors[0]),
      miniature(buildOffice('bay', { ...base, garden: false }, []).floors[0]),
    )
  }
})

test('selector escapes custom labels and shows live requests only while connected', () => {
  const { floors } = buildOffice('coast', { floorNames: ['<svg/>', 'Harbour'] })
  const p = floors[1].people[0]
  p.type = 'waiting'
  p.name = '<img/>'
  const cards = floorCards(floors, 1, false)
  assert.equal((cards.match(/aria-current/g) ?? []).length, 1)
  assert.match(cards, /Needs you · &#60;img\/&#62;/)
  assert.doesNotMatch(cards, /<svg\/>|<img\/>/)
  assert.doesNotMatch(floorCards(floors, 1, true), /Needs you|#e89018/)
})
