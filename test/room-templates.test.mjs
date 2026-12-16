import assert from 'node:assert/strict'
import test from 'node:test'
import { buildOffice } from '../public/work.js'
import { roomTemplates } from '../public/room-templates.js'
import { readRoomCode, roomCode } from '../public/room-code.js'

test('room presets match their capacities and carry no desks into another project', () => {
  for (const [index, { plan, decor }] of roomTemplates.entries()) {
    const code = roomCode(plan, decor)
    const room = readRoomCode(code)
    assert.deepEqual(room, { plan, decor })
    const capacity = (index + 1) * 2
    for (const size of [0, 1, 7, 50]) {
      const roles = Array(size).fill('studio')
      const local = buildOffice('fixture', { ...room.plan, roles }, [])
      assert.equal(local.capacity, capacity)
      assert.equal(local.floors.length, Math.max(1, Math.ceil(size / capacity)))
      assert.deepEqual(local.settings.roles, roles)
      assert.equal(
        roomCode(
          {
            ...local.settings,
            floorNames: ['Private'],
            project: 'Private',
            pins: { 1: 'Private' },
            titles: ['Private'],
            cast: { Private: { name: 'Private' } },
            reviewSeat: 1,
            homes: { Private: 1 },
            assigned: { Private: 1 },
            region: 'socal',
            minute: 717,
          },
          decor,
        ),
        code,
      )
    }
  }
})

test('all decor combinations and room extremes use the canonical numeric format', () => {
  for (let i = 0; i < 256; i++) {
    const code = 'room-1.48.63.4.3.' + i.toString(4).padStart(4, '0')
    const { plan, decor } = readRoomCode(code)
    assert.deepEqual(plan, { width: 9.6, depth: 12.6, deskShift: 0.28, glass: true, garden: true })
    assert.equal(roomCode(plan, decor), code)
  }
  assert.deepEqual(readRoomCode('room-1.88.38.0.0.0000'), {
    plan: { width: 17.6, depth: 7.6, deskShift: -0.28, glass: false, garden: false },
    decor: {},
  })
})

test('room codes reject extra fields, links, unknown versions and noncanonical numbers', () => {
  const valid = 'room-1.59.49.3.2.1213'
  for (const code of [
    null,
    {},
    '',
    'https://example.invalid/' + valid,
    valid + '.private',
    valid + '\n',
    valid + ' ',
    valid.replace('room-1', 'room-2'),
    valid.replace('59', '059'),
    valid.replace('59', '9e1'),
    valid.replace('59', '47'),
    valid.replace('49', '64'),
    valid.replace('3.2', '5.2'),
    valid.replace('3.2', '3.4'),
    valid.replace('1213', '1214'),
    valid.replace('1213', '000'),
    valid.replace('59', '<svg>'),
    valid.repeat(1000),
  ])
    assert.equal(readRoomCode(code), undefined)
  const { plan } = roomTemplates[0]
  assert.throws(() => roomCode(plan, { nickname: 'Private' }))
  assert.throws(() => roomCode({ ...plan, deskShift: 0.01 }))
})
