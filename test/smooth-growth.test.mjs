import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../public/three.js'
import { RoundedBoxGeometry } from '../public/merge.js'
import { place, roundedBlock } from '../public/rounded-block.js'
import { groundMemory } from '../public/same-ground.js'
import { keepPrograms } from '../public/kept-programs.js'
import { outdoors } from '../public/garden.js'
import { floorPlan } from '../public/blocking.js'

const close = (a, b, by = 1e-5) => {
  assert.equal(a.length, b.length)
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < by, `${i}: ${a[i]} and ${b[i]}`)
}

test('a shared block is the same shape as one worked out from scratch', () => {
  for (const size of [[1, 0.4, 0.2, 0.02], [0.05, 2, 0.3, 0.5], [0.61, 0.61, 0.61, 0]]) {
    const [w, h, d, r] = size
    const plain = new RoundedBoxGeometry(w, h, d, 3, r).rotateX(0.3).rotateY(0).rotateZ(-1).translate(1, 2, 3)
    const shared = place(roundedBlock(w, h, d, 3, r), 1, 2, 3, 0.3, 0, -1)
    close(shared.attributes.position.array, plain.attributes.position.array)
    close(shared.attributes.normal.array, plain.attributes.normal.array)
  }
  const flat = place(new T.SphereGeometry(1, 8, 6), 0, 0, 0)
  flat.attributes.normal.setXYZ(0, 0, 0.1, 0)
  assert.equal(place(flat, 0, 0, 0).attributes.normal.getY(0), 1, 'a stretched normal is set right')
})

test('the ground is surveyed again only when something that stands still has moved', () => {
  const remember = groundMemory(2)
  let surveys = 0
  const survey = () => ({ number: ++surveys })
  const position = new Float32Array(9), other = new Float32Array(9)
  const at = (x) => new T.Matrix4().setPosition(x, 0, 0).toArray()
  const area = { x0: 0, z0: 0, x1: 1, z1: 1 }
  const first = remember(area, [{ position, matrix: at(1) }], undefined, survey)
  assert.equal(remember(area, [{ position, matrix: at(1) }], undefined, survey), first)
  assert.notEqual(remember(area, [{ position, matrix: at(1.01) }], undefined, survey), first)
  assert.equal(remember(area, [{ position, matrix: at(1) }], undefined, survey), first, 'the floor below is still known')
  assert.notEqual(remember(area, [{ position: other, matrix: at(1) }], undefined, survey), first)
  assert.notEqual(remember({ ...area, x1: 2 }, [{ position, matrix: at(1) }], undefined, survey), first)
  assert.equal(surveys, 4, 'and nothing older is kept')
})

test('a shader stays for the next room that needs it', () => {
  const programs = []
  const renderer = { info: { programs }, render: (program) => program && programs.push(program) }
  keepPrograms(renderer)
  const a = { usedTimes: 1 }, b = { usedTimes: 1 }
  renderer.render(a)
  renderer.render()
  renderer.render(b)
  renderer.render()
  assert.deepEqual([a.usedTimes, b.usedTimes], [2, 2])
  const own = { usedTimes: 1, type: 'ShaderMaterial' }
  renderer.render(own)
  assert.equal(own.usedTimes, 1, 'a hand-written one is numbered afresh and never found again')
})

test('a hillside made a little at a time is the one made at once', () => {
  const made = () => outdoors(floorPlan(), 'Autumn', 'kyoto')
  const slowly = made(), quickly = made()
  let steps = 0
  while (!slowly.prepare()) steps++
  assert.ok(steps > 40, steps + ' steps')
  assert.equal(slowly.ground.height(-1.6, 6.2), quickly.ground.height(-1.6, 6.2))
  const [a, b] = [slowly, quickly].map((g) => g.scene.getObjectByName('Alpine headland').geometry.attributes)
  assert.deepEqual(a.position.array, b.position.array)
  assert.deepEqual(a.color.array, b.color.array)
})
