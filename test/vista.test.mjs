import test from 'node:test'
import assert from 'node:assert/strict'
import { floorPlan } from '../public/blocking.js'
import { outdoors } from '../public/garden.js'
import { horizonAt } from '../public/vista.js'
import { seaLevel } from '../public/inlet.js'
import { terrainHeight } from '../public/hillside.js'
import { MirroredRepeatWrapping } from '../public/three.js'
import { observe, signalRows } from '../public/core.js'
import { fromHook } from '../observer/events.mjs'

test('window panoramas meet at the corner and respond to light, motion settings and camera', () => {
  for (const floor of [0, 1]) {
    const { scene, update } = outdoors(floorPlan({ floor }), 'Winter')
    const [rear, left] = scene.children.filter((mesh) => mesh.name === 'Lake panorama')
    const u = rear.material.uniforms
    assert.equal(left.material, rear.material)
    assert.equal(rear.geometry.attributes.uv.getX(0), left.geometry.attributes.uv.getX(1))
    assert.equal(u.winter.value, 1)
    update(5, 0, true, 480, 0.495, 0.51)
    assert.equal(u.phase.value, 0)
    assert.equal(u.drift.value, 0)
    assert.equal(u.tick.value, 5)
    update(15, 0, true, 980, 0.87, 0.65, true)
    assert.equal(u.tick.value, 0)
    assert.equal(u.gold.value, 1)
    assert.ok(u.drift.value > 0)
    update(23, 1, false, 1020)
    assert.equal(u.dusk.value, 1)
  }
})
test('signal snapshot merges selected desks and only passes display fields', () => {
  const record = (i, fields) =>
    fromHook('a'.repeat(24), 'claude', { session_id: 'parent', prompt: 'PRIVATE', ...fields }, 1000 + i)
  const records = [
    record(1, { hook_event_name: 'SessionStart', model: 'claude-sonnet-4-5' }),
    record(2, { hook_event_name: 'SubagentStart', agent_id: 'child' }),
    record(3, { hook_event_name: 'PreToolUse', agent_id: 'child', tool_name: 'Edit' }),
    record(4, { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' }),
  ]
  const pair = observe(records, 1006)
  assert.equal(pair[1].parent, pair[0].id)
  const output = signalRows(pair)
  assert.deepEqual(
    output.map((r) => r.title),
    ['Needs you', 'Editing', 'Subagent started', 'Session started'],
  )
  assert.deepEqual(
    output.map((r) => r.desk),
    [0, 1, 1, 0],
  )
  assert.equal(output.at(-1).model, 'claude-sonnet-4-5')
  assert.equal(output[0].host, 'Claude Code')
  assert.equal(output[0].model, undefined)
  assert.equal(signalRows([undefined, pair[1]], 1)[0].title, 'Editing')
  assert.deepEqual(signalRows([undefined, undefined]), [])
  for (const id of ['PRIVATE', pair[0].id, pair[1].id]) assert.ok(!JSON.stringify(output).includes(id))
})
test('both glazed sides fall away faster than the foreground across supported footprints', () => {
  for (const [w, d] of [
    [4.8, 3.8],
    [6.2, 5.1],
    [8.8, 6.3],
  ]) {
    for (const distance of [0.25, 1, 2, 4]) {
      const x = w + distance,
        z = d + distance
      assert.ok(terrainHeight(-x, 0, w, d) < terrainHeight(x, 0, w, d))
      assert.ok(terrainHeight(0, -z, w, d) < terrainHeight(0, z, w, d))
      // At the normal pitch a ray looking down from a low window clears the rise.
      assert.ok(terrainHeight(-x, 0, w, d) < -distance * Math.tan(0.51))
      assert.ok(terrainHeight(0, -z, w, d) < -distance * Math.tan(0.51))
    }
  }
})
test('the hillside shares a horizon, lowers the garden upstairs and restores the original cutaway', () => {
  const { scene, update } = outdoors(floorPlan({ width: 17.6, depth: 12.6 }), 'Spring')
  const camera = { right: 12, top: 9 }
  const target = { x: 0, y: 1.44, z: 0 }
  const render = (level, quiet = false) =>
    update(7, 0.3, true, 990, 0.495, 0.51, quiet, { camera, target, level })
  const sky = scene.getObjectByName('Alpine horizon')
  const lake = scene.getObjectByName('Lake panorama')
  const mist = scene.getObjectByName('Valley mist')
  assert.equal(sky.visible, false)
  render(0)
  const garden = scene.getObjectByName('Alpine headland')
  const facade = scene.getObjectByName('Lower storey')
  assert.ok(garden.visible && sky.visible && mist.visible && !lake.visible && !facade.visible)
  const u = sky.material.uniforms
  assert.equal(u.ridge.value.wrapS, MirroredRepeatWrapping)
  assert.equal(u.tick.value, 7)
  const frame = u.frame.value.clone()
  assert.ok(frame.x > 0 && frame.y > 0)
  for (const mesh of [garden, facade]) {
    for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
    assert.ok(mesh.geometry.index.array.every((i) => i < mesh.geometry.attributes.position.count))
  }
  target.x = 2
  render(2, true)
  assert.ok(facade.visible && garden.position.y < 0 && u.frame.value.z > frame.z)
  assert.equal(mist.material.uniforms.tick.value, 0)
  update(10, 0, true, 600, 0.5, 0.52)
  assert.ok(lake.visible && !sky.visible && !garden.visible && !facade.visible && !mist.visible)
  render(0)
  assert.equal(scene.getObjectByName('Alpine headland'), garden)
  assert.equal(garden.position.y + 0, 0)
})

test('pitch raises the horizon out of frame while the shore and sky stay registered', () => {
  const { scene, update } = outdoors(floorPlan({ width: 12.6, depth: 10.4 }), 'Summer', 'cascadia')
  const view = { camera: { right: 9, top: 7 }, target: { x: 0, y: 1.44, z: 0 }, level: 0 }
  const draw = (angle, quiet = false) =>
    update(13, 0.1, true, 660, 0.495, angle, quiet, view, { region: 'cascadia', fog: 0.1 })
  const sky = scene.getObjectByName('Alpine horizon')
  let previous = 0
  for (const pitch of [0.038, 0.24, 0.51, 0.68, 0.8, 0.97, 1.57]) {
    draw(pitch)
    const { y, w } = sky.material.uniforms.crop.value
    const screenHorizon = 0.5 + (0.51 - w) / y
    assert.ok(screenHorizon > previous || previous > 1)
    assert.ok(Math.abs(screenHorizon - horizonAt(pitch)) < 1e-6)
    previous = screenHorizon
  }
  assert.ok(horizonAt(0.038) < 0.31 && horizonAt(0.51) > 0.63 && horizonAt(0.8) > 1)
  assert.equal(sky.visible, false)
  assert.equal(scene.getObjectByName('Valley mist').visible, false)
  const sea = scene.getObjectByName('Tidal inlet')
  const boat = scene.getObjectByName('Moored sloop')
  const hillside = scene.getObjectByName('Alpine headland')
  assert.ok(sea.visible && boat.visible && hillside.visible)
  const positions = sea.geometry.attributes.position
  let land = false,
    water = false
  for (let i = 0; i < positions.count; i++) {
    land ||= positions.getY(i) > seaLevel
    water ||= positions.getY(i) < seaLevel
    assert.equal(positions.getY(i), hillside.geometry.attributes.position.getY(i))
  }
  assert.ok(land && water)
  draw(0.51, true)
  assert.equal(sea.material.uniforms.clock.value, 0)
  assert.equal(sky.visible, true)
  update(5, 0, true, 740, 0.5, 0.51)
  assert.ok(!sea.visible && !boat.visible && !hillside.visible)
})
