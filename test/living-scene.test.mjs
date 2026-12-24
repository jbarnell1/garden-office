import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../public/three.js'
import { spring } from '../public/spring.js'
import { nudges } from '../public/nudge.js'
import { liftStops } from '../public/lift-panel.js'
import { openGround } from '../public/open-ground.js'

test('a spring settles exactly, whatever the frame rate, and snaps without motion', () => {
  for (const dt of [1 / 240, 1 / 60, 0.1, 3]) {
    const s = spring({ duration: 0.5, bounce: 0.4 })
    let peak = 0
    for (let i = 0; i < 4000 && s.step(1, dt); i++) peak = Math.max(peak, s.value)
    assert.equal(s.value, 1)
    assert.equal(s.speed, 0)
    assert.ok(peak < 1.5, String(peak))
  }
  const still = spring()
  still.kick(9)
  assert.equal(still.step(1, 1 / 60, false), false)
  assert.equal(still.value, 1)
})

test('a spring turns around from where it is', () => {
  const s = spring({ duration: 1.2 })
  for (let i = 0; i < 20; i++) s.step(1, 1 / 60)
  const { value, speed } = s
  assert.ok(value > 0 && value < 1 && speed > 0)
  s.step(0, 1 / 120)
  assert.ok(Math.abs(s.value - value) < 0.03)
})

test('furniture returns to its exact place, however often it is greeted', () => {
  const room = new T.Group()
  const table = new T.Mesh(new T.BoxGeometry(1, 0.7, 1).translate(3, 0.35, 2))
  table.position.y = -0.2
  room.add(table)
  const { greet, step } = nudges()
  for (let round = 0; round < 3; round++) {
    greet(table)
    step(0.03, true)
    // It stretches where it stands, with its feet on the ground.
    const box = new T.Box3().setFromObject(table)
    assert.ok(Math.abs(box.min.y + 0.2) < 1e-6)
    assert.ok(Math.abs((box.min.x + box.max.x) / 2 - 3) < 1e-6)
    assert.ok(table.scale.y > 1)
    greet(table)
    for (let i = 0; i < 400 && step(1 / 60, true); i++);
    assert.deepEqual(table.position.toArray(), [0, -0.2, 0])
    assert.deepEqual(table.scale.toArray(), [1, 1, 1])
  }
  greet(table)
  assert.equal(step(1 / 60, false), false)
  assert.deepEqual(table.scale.toArray(), [1, 1, 1])
})

test('the lift offers every other floor that fits, highest first', () => {
  const floors = (n, marks = {}) => Array.from({ length: n }, (_, i) => ({ name: 'F' + i, ...marks[i] }))
  assert.deepEqual(liftStops(floors(2), 0, 6), [1])
  assert.deepEqual(liftStops(floors(5), 4, 6), [3, 2, 1, 0])
  assert.deepEqual(liftStops(floors(12), 5, 6), [7, 6, 4, 3, 2])
  for (let level = 0; level < 50; level++)
    for (const room of [3, 6]) {
      const stops = liftStops(floors(50), level, room)
      assert.equal(stops.length, room - 1)
      assert.ok(!stops.includes(level) && stops[0] < 50 && stops.at(-1) >= 0)
      assert.ok(level === 49 || stops.includes(level + 1))
    }
  // A far floor with something to say takes the place of a quiet near one.
  const busy = floors(12, { 0: { waiting: true }, 9: { news: 'New reply' }, 11: { news: 'Turn ended' } })
  assert.deepEqual(liftStops(busy, 5, 6), [11, 9, 6, 4, 0])
  // With little room, a person who is waiting comes before anything else.
  assert.ok(liftStops(busy, 5, 3).includes(0))
  assert.deepEqual(liftStops(busy, 5, 2), [0])
})

test('open ground fills while someone looks and empties again', () => {
  const group = new T.Group()
  group.add(new T.Mesh(new T.BoxGeometry(4, 5, 4).translate(0, 2.5, 0), new T.MeshLambertMaterial()))
  const ground = openGround(group)
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  group.children[0].material.onBeforeCompile(shader)
  const { level, slosh } = shader.uniforms
  const run = (looking) => {
    let waves = 0
    for (let i = 0; i < 400 && ground.pose(looking, 1 / 60, true); i++) waves = Math.max(waves, slosh.value)
    return waves
  }
  assert.ok(run(true) > 0.2)
  assert.ok(level.value > 5)
  assert.equal(slosh.value, 0)
  assert.ok(run(false) > 0.2)
  assert.ok(level.value < -1.8)
  ground.pose(true, 0, false)
  assert.ok(level.value > 5 && slosh.value === 0)
})
