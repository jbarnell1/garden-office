import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAtelier } from '../public/atelier.js'
import { courtyard } from '../public/courtyard.js'

const plan = { width: 12.8, depth: 10.4, floor: 0, veranda: true }

test('both Cascadia fires animate without rebuilding the room or changing its light count', () => {
  const { root, hearthPose } = buildAtelier(plan, 'cascadia')
  const garden = courtyard(plan, 'cascadia')
  const indoor = root.getObjectByName('Library firelight')
  const outdoor = garden.root.getObjectByName('Terrace firelight')
  for (const [mesh, pose] of [
    [indoor, hearthPose],
    [outdoor, garden.pose],
  ]) {
    assert.equal(mesh.geometry.index.count, 18, 'three quads share one draw')
    const { clock, glow } = mesh.material.uniforms
    pose(0, 0)
    const quiet = glow.value
    assert.ok(Number.isFinite(quiet))
    pose(2.7, 0.75)
    assert.equal(clock.value, 2.7)
    assert.notEqual(glow.value, quiet)
    pose(0, 0)
    assert.equal(clock.value, 0)
    assert.equal(glow.value, quiet)
  }
  garden.pose(3, 0.8, { rain: true, lit: true })
  assert.equal(outdoor.visible, false)
  assert.equal(indoor.visible, true)
  garden.pose(3, 0.8, { lit: false })
  assert.equal(outdoor.visible, false)
  garden.pose(3, 0.8, { lit: true })
  hearthPose(3, 0.8, false)
  assert.equal(outdoor.visible, true)
  assert.equal(indoor.visible, false)
})

test('the reading room and terrace use their own regional and floor plans', () => {
  for (const [region, extras] of [
    ['cascadia', { headquarters: true }],
    ['kyoto', {}],
    ['socal', {}],
  ]) {
    const p = { ...plan, ...extras }
    assert.equal(buildAtelier(p, region).hearthPose, undefined)
    assert.equal(courtyard(p, region).root.getObjectByName('Terrace firelight'), undefined)
  }
  for (const extras of [{ floor: 1 }, { floor: 0, storey: 1 }]) {
    const upstairs = courtyard({ ...plan, ...extras }, 'cascadia')
    assert.equal(upstairs.root.getObjectByName('Terrace firelight'), undefined)
    assert.doesNotThrow(() => upstairs.pose(2, 0.4, { lit: true }))
  }
})

test('reading porch fits a single batch and leaves the central landing clear on each floor', () => {
  for (const floor of [0, 1]) {
    const { root } = courtyard({ ...plan, floor }, 'atlantic')
    assert.equal(root.children.length, 1)
    const { geometry } = root.children[0]
    assert.ok(geometry.index.count / 3 < 28000)
    const { position } = geometry.attributes
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 0.06 || position.getZ(i) > -0.24) continue
      assert.ok(Math.abs(position.getX(i)) > 0.58)
    }
  }
})
