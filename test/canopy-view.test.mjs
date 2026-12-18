import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crownOpacity, floorEdges } from '../public/canopy-view.js'
import { Group, Vector3 } from '../public/three.js'
import { headland } from '../public/hillside.js'

const plan = { width: 12, depth: 10, veranda: true }
const edges = floorEdges(plan)
const crown = (x, z) => ({ x, z, top: 1.7, radius: 0.82 })
const eye = (x, z, y = 1.2) => new Vector3(x, y, z)

test('a foreground tree clears the floor from either side and the facing grove stays visible', () => {
  for (const [tree, viewer] of [
    [crown(0, 7), eye(0, 21)],
    [crown(8, 0), eye(23, 0)],
    [crown(-8, 0), eye(-23, 0)],
    [crown(0, -7), eye(0, -21)],
  ]) {
    assert.equal(crownOpacity(tree, edges, viewer), 0)
    assert.equal(crownOpacity(tree, edges, eye(-viewer.x, -viewer.z)), 1)
    assert.equal(crownOpacity(tree, edges, eye(0, 0, 40)), 1)
    assert.equal(crownOpacity(tree, edges, viewer, 3.28), 1)
  }
  assert.equal(crownOpacity(crown(10, 7), edges, eye(0, 21)), 1)
})

test('the camera moves smoothly past a crown with no time integration', () => {
  const tree = crown(0, 7)
  let previous = 0
  let middle = 0
  for (let i = 0; i <= 400; i++) {
    const value = crownOpacity(tree, edges, eye(0, 21, i / 10))
    assert.ok(value >= previous && value - previous < 0.075)
    if (value > 0 && value < 1) middle++
    previous = value
  }
  assert.equal(previous, 1)
  assert.ok(middle > 20)
})

test('a veranda, garden landing and generated wing can each obscure a different tree', () => {
  const projects = floorEdges({ ...plan, form: 'court' })
  for (const [tree, camera] of [
    [crown(-4, 7.25), eye(-4, 22, 22)],
    [crown(4, 7.25), eye(4, 22, 22)],
    [crown(14, -2), eye(27, -2, 9)],
  ]) {
    assert.equal(crownOpacity(tree, projects.slice(0, 1), camera), 1)
    assert.equal(crownOpacity(tree, projects, camera), 0)
  }
})

test('a single canopy buffer survives orbit, still frames and visits to upper floors', () => {
  const group = new Group()
  const draw = headland(group, plan, 'Spring', 'kyoto')
  const camera = eye(25, 1)
  const move = (level = 0) => draw(true, 0, 740, level, {}, 0, null, camera)
  move()
  const canopy = group.getObjectByName('Near trees')
  const { position, canopy: opacity } = canopy.geometry.attributes
  assert.equal(position.count, opacity.count)
  assert.ok(opacity.array.includes(0) && opacity.array.includes(255))
  const first = opacity.array.slice(),
    version = opacity.version
  move()
  assert.equal(opacity.version, version)
  move(2)
  assert.ok(opacity.array.every((x) => x === 255))
  move()
  assert.deepEqual(opacity.array, first)
  draw(false, 0, 740)
  assert.equal(canopy.visible, false)
})
