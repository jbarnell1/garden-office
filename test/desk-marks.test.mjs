import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../public/three.js'
import { deskMarks, floorNews, markLabel } from '../public/desk-marks.js'
import { deskSignals } from '../public/desk-signals.js'

const now = 1_800_000_000_000
const person = (id, type, extra) => ({ id, type, at: now, history: [{}], ...extra })
const chat = (state, turn, hasReply) => ({ id: 'c'.repeat(32), session: 'a', state, turn, hasReply })

function office() {
  const marks = deskMarks()
  return {
    marks,
    read: (people, { rows = {}, notes = [], owner } = {}) =>
      marks.update({
        people,
        rowOf: (id) => rows[id],
        notes,
        owner: owner ?? ((note) => ({ person: people.find((p) => p.seat === note.seat) })),
        now,
      }),
  }
}

test('the first reading is never news, including after a reset', () => {
  const { marks, read } = office()
  const people = [person('a', 'idle'), person('b', 'idle', { seat: 2 })]
  const saved = { rows: { a: chat('idle', 't1', true) }, notes: [{ id: 'n', kind: 'checks', result: 'pass', seat: 2, at: now }] }
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(read(people, saved), [])
    assert.deepEqual(read(people, saved), [])
    assert.equal(marks.get('a') ?? marks.get('b'), undefined)
    marks.reset()
  }
})

test('one completed reply lights the lamp once, until it is seen', () => {
  const { marks, read } = office()
  const people = [person('a', 'idle', { presence: { kind: 'conversation' } })]
  const at = (...row) => read(people, { rows: { a: chat(...row) } })
  at('idle', 't1', true)
  at('working', 't2', false)
  assert.equal(marks.get('a'), undefined)
  assert.deepEqual(at('idle', 't2', true), [{ id: 'a', lamp: 'reply' }])
  assert.deepEqual(at('idle', 't2', true), [])
  assert.equal(markLabel(marks.get('a')), 'New reply')
  marks.seen('a')
  at('idle', 't2', true)
  assert.equal(marks.get('a'), undefined)
  // A dropped connection hides the row. The same reply must not return as new.
  read(people)
  at('idle', 't2', true)
  assert.equal(marks.get('a'), undefined)
})

test('a turn that ends without a reply, fails or is interrupted stays dark', () => {
  const { marks, read } = office()
  const owned = (type) => [person('a', type, { presence: { kind: 'conversation' } })]
  read(owned('working'), { rows: { a: chat('working', 't1', false) } })
  read(owned('idle'), { rows: { a: chat('idle', 't1', false) } })
  read(owned('error'), { rows: { a: chat('error', 't2', false) } })
  assert.equal(marks.get('a'), undefined)
  read([person('b', 'working')])
  read([person('b', 'idle', { history: [{ interrupted: true }] })])
  assert.equal(marks.get('b'), undefined)
})

test('observed turns count when they stop, and new work clears them', () => {
  const { marks, read } = office()
  read([person('a', 'test'), person('h', 'read', { parent: 'a' }), person('s', 'stale')])
  read([person('a', 'idle'), person('h', 'idle', { parent: 'a' }), person('s', 'idle')])
  assert.equal(markLabel(marks.get('a')), 'Turn ended')
  assert.equal(marks.get('h') ?? marks.get('s'), undefined)
  read([person('a', 'working'), person('h', 'end', { parent: 'a' })])
  assert.equal(marks.get('a'), undefined)
})

test('only an explicit result from a known desk reaches the vase, and the latest wins', () => {
  const { marks, read } = office()
  const people = [person('a', 'test', { seat: 1 })]
  const note = (id, rest) => ({ id, kind: 'checks', seat: 1, at: now, ...rest })
  read(people)
  const list = [
    note('1', { kind: 'status', text: 'All tests passed!' }),
    note('2', { result: 'maybe' }),
    note('3', { result: 'pass', seat: 9 }),
  ]
  assert.deepEqual(read(people, { notes: list }), [])
  assert.equal(marks.get('a'), undefined)
  const late = [...list, note('5', { result: 'fail', at: now - 60_000 }), note('4', { result: 'pass', at: now - 90_000 })]
  // An older report still shows, without the flourish of something just in.
  assert.deepEqual(read(people, { notes: late }), [])
  assert.equal(markLabel(marks.get('a')), 'Reported checks failed')
  assert.deepEqual(read(people, { notes: [...late, note('6', { result: 'pass' })] }), [{ id: 'a', flower: 'pass' }])
  const superseded = office()
  superseded.read(people)
  superseded.read(people, { notes: [note('7', { result: 'pass' })], owner: () => ({ superseded: true }) })
  assert.equal(superseded.marks.get('a'), undefined)
})

test('a person who stem takes their marks with them', () => {
  const { marks, read } = office()
  read([person('a', 'working')])
  read([person('a', 'idle')])
  assert.ok(marks.get('a'))
  read([])
  read([person('a', 'idle')])
  assert.equal(marks.get('a'), undefined)
})

test('a floor says one thing, in the words of its only news', () => {
  assert.equal(floorNews([]), '')
  assert.equal(floorNews([undefined, undefined]), '')
  assert.equal(floorNews([undefined, { lamp: 'reply', flower: 'pass' }]), 'New reply')
  assert.equal(floorNews([{ flower: 'fail' }]), 'Reported fail')
  assert.equal(floorNews([{ lamp: 'stopped' }, { flower: 'pass' }]), '2 new')
})

function desk() {
  const group = new T.Group()
  for (const name of ['Bud', 'Blossom', 'Wilted']) {
    const part = new T.Group()
    part.name = name
    group.add(part)
  }
  return group
}

test('lamps and flowers ease to a mark, settle, and return to rest', () => {
  const signals = deskSignals(2)
  const desks = [desk(), desk()]
  const [stem, flower, wilted] = desks[0].children
  const step = (mark, motion = true, dt = 1 / 60) =>
    signals.step(dt, { desks, model: (i) => i, marks: [{ id: 'a', ...mark }, undefined], motion })
  const settle = (mark) => {
    let n = 0
    while (step(mark) && n < 600) n++
    return n
  }
  const halo = signals.root.children[1]
  step()
  assert.equal(halo.visible, false)
  step({ lamp: 'reply' })
  assert.ok(halo.material.opacity < 0.5, 'It should warm up, not switch on')
  assert.ok(settle({ lamp: 'reply', flower: 'pass' }) < 600)
  assert.ok(halo.visible && flower.visible)
  assert.ok(settle({ flower: 'fail' }) < 600)
  assert.ok(!halo.visible && !flower.visible && !stem.visible && wilted.visible)
  settle({})
  assert.ok(stem.visible && !wilted.visible)
  assert.equal(Math.abs(stem.rotation.z), 0)
  assert.deepEqual(stem.scale.toArray(), [1, 1, 1])
  // Without motion a mark is simply there.
  assert.equal(step({ lamp: 'reply' }, false), false)
  assert.ok(halo.visible)
})

test('petals end on their own and never outgrow their pool', () => {
  const signals = deskSignals(1)
  const petals = signals.root.children.at(-1)
  const run = (motion) => signals.step(0.1, { desks: [], model: () => 0, motion })
  for (let i = 0; i < 9; i++) signals.cheer(desk())
  assert.equal(run(true), true)
  assert.ok(petals.visible)
  for (let i = 0; i < 40; i++) run(true)
  assert.equal(petals.visible, false)
  signals.cheer(desk())
  assert.equal(run(false), false)
  assert.equal(petals.visible, false)
})
