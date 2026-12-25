import assert from 'node:assert/strict'
import test from 'node:test'
import { postcards, postcardLink, readPostcard } from '../public/postcards.js'
import { buildOffice } from '../public/work.js'
import { zones } from '../public/architect.js'

test('city links still open, but new cards always use SoCal', () => {
  const { link, plan, light } = postcards[1]
  assert.equal(light.region, 'socal')
  const old = link.replace('.socal.', '.sandiego.')
  assert.deepEqual(readPostcard(old), { plan, light })
  assert.equal(postcardLink(plan, { ...light, region: 'sandiego' }), link)
  assert.equal(readPostcard(old + '.extra'), undefined)
  assert.equal(readPostcard(old.replace('805', '0805')), undefined)
  assert.equal(readPostcard(old.replace('sandiego', 'sandiego$&')), undefined)
})

test('each postcard is a bounded floor plan that opens as a fictional office', () => {
  for (const { link, plan, light } of postcards) {
    assert.deepEqual(readPostcard(link), { plan, light })
    assert.deepEqual(readPostcard(new URL(link).hash), { plan, light })
    const office = buildOffice('canopy', plan)
    assert.deepEqual(office.floors.flatMap((f) => f.people.filter(Boolean)).length, plan.roles.length)
    assert.ok(office.floors.every((f) => f.plan.width === plan.width && f.plan.interior === plan.depth))
    assert.equal(postcardLink(office.settings, light), link)
  }
})

test('serializing a plan omits all private fields and preserves the full range of desk sizes', () => {
  const { plan, light } = postcards[1]
  const extra = {
    project: 'private',
    floorNames: ['private'],
    assigned: { private: 1 },
    cast: { private: { name: 'private' } },
    reviewSeat: 2,
    titles: ['private'],
    pins: { 1: 'private' },
    note: 'private',
    chatLabels: { private: 'private' },
    sound: true,
  }
  assert.equal(postcardLink({ ...plan, ...extra }, { ...light, ...extra }), postcards[1].link)
  for (const width of [9.6, 17.6])
    for (const depth of [7.6, 12.6])
      for (const deskShift of [-0.28, -0.14, 0, 0.14, 0.28]) {
        const settings = {
          ...plan,
          width,
          depth,
          deskShift,
          roles: Array.from({ length: 50 }, (_, i) => zones[i % zones.length]),
        }
        const link = postcardLink(settings, light)
        assert.deepEqual(readPostcard(link).plan, settings)
      }
  const empty = readPostcard(postcardLink({ ...plan, roles: [] }, light))
  assert.deepEqual(empty.plan.roles, ['studio', 'review'])
})

test('links reject extra fields, unsafe text, invalid numbers, alternate origins and out of range plans', () => {
  const { link, plan, light } = postcards[0]
  for (const input of [
    null,
    {},
    '',
    link + '.extra',
    link + '\\',
    link + '\n',
    link.replace('https://', 'http://'),
    link.replace('jbarnell1', 'other'),
    link.replace('postcard=1', 'postcard=2'),
    link.replace('Spring', 'Auto'),
    link.replace('rain', 'constructor'),
    link.replace('535', '0535'),
    link.replace('535', '1195'),
    link.replace('.64.', '.98.'),
    link.replace('ipsgrt', 'i'.repeat(51)),
    link.replace('ipsgrt', '<script>'),
  ])
    assert.equal(readPostcard(input), undefined)
  for (const invalid of [
    { width: 10.05 },
    { roles: ['<b>'] },
    { depth: 13 },
    { deskShift: 0.07 },
    { roles: Array(51).fill('studio') },
  ])
    assert.throws(() => postcardLink({ ...plan, ...invalid }, light))
})
