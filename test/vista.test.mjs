import test from 'node:test'
import assert from 'node:assert/strict'
import { floorPlan } from '../public/blocking.js'
import { outdoors } from '../public/garden.js'
import { aimLens, fitLens } from '../public/lens.js'
import { seaLevel } from '../public/inlet.js'
import { terrainHeight } from '../public/hillside.js'
import { PerspectiveCamera, Texture, Vector3 } from '../public/three.js'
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

test('the hillside and coast descend together upstairs and leave Studio glazing intact', () => {
  const { scene, update } = outdoors(floorPlan({ width: 17.6, depth: 12.6 }), 'Spring')
  const camera = new PerspectiveCamera()
  const render = (level, quiet = false) => update(7, 0.3, true, 990, 0.495, 0.51, quiet, { camera, level })
  const lake = scene.getObjectByName('Lake panorama')
  render(0)
  const sky = scene.getObjectByName('Daylight dome')
  const garden = scene.getObjectByName('Alpine headland')
  const coast = scene.getObjectByName('Outer coast')
  const facade = scene.getObjectByName('Lower storey')
  const sea = scene.getObjectByName('Tidal inlet')
  const boat = scene.getObjectByName('Moored sloop')
  assert.ok(garden.visible && coast.visible && sky.visible && !lake.visible && !facade.visible)
  const { sway, position } = garden.geometry.attributes
  assert.equal(sway.count, position.count)
  assert.ok(sway.array.some((amount) => amount > 0))
  assert.equal(garden.material.uniforms.clock.value, 7)
  assert.equal(sea.material.uniforms.clock.value, 7)
  assert.equal(coast.position.y, seaLevel)
  assert.equal(sky.geometry.type, 'SphereGeometry')
  assert.ok(coast.getObjectByName('Coastal ranges').geometry.attributes.position.count > 1000)
  scene.traverse((mesh) => {
    if (!mesh.geometry) return
    for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
    if (mesh.geometry.index)
      assert.ok(mesh.geometry.index.array.every((i) => i < mesh.geometry.attributes.position.count))
  })
  camera.position.set(2, 5, 20)
  render(2, true)
  assert.ok(facade.visible && garden.position.y < 0 && sky.position.equals(camera.position))
  assert.equal(garden.material.uniforms.clock.value, 0)
  assert.equal(sea.material.uniforms.clock.value, 0)
  assert.equal(sea.position.y, garden.position.y)
  assert.equal(coast.position.y, seaLevel + garden.position.y)
  update(10, 0, true, 600, 0.5, 0.52)
  assert.ok(
    lake.visible &&
      !sky.visible &&
      !garden.visible &&
      !facade.visible &&
      !coast.visible &&
      !boat.visible &&
      !sea.visible,
  )
  render(0)
  assert.equal(scene.getObjectByName('Alpine headland'), garden)
  assert.equal(garden.position.y + 0, 0)
  const positions = sea.geometry.attributes.position
  let land = false,
    water = false
  for (let i = 0; i < positions.count; i++) {
    land ||= positions.getY(i) > seaLevel
    water ||= positions.getY(i) < seaLevel
    assert.equal(positions.getY(i), garden.geometry.attributes.position.getY(i))
  }
  assert.ok(land && water)
})

test('level sight lines meet mid-frame, while tilting down clears the skyline and keeps the room in frame', () => {
  const camera = new PerspectiveCamera(45, 1, 0.1, 1200)
  for (const aspect of [0.55, 1.28, 2.15])
    for (const az of [0.07, 0.495, 1.49]) {
      let previous = -1
      for (const tilt of [0, 0.21, 0.47, 0.785, 1.57]) {
        const centre = 1.52 - 0.93 * Math.sin(tilt)
        const lens = fitLens(aspect, az, tilt, 12.6, 10.4, 3.36, centre)
        aimLens(camera, lens, new Vector3(0, centre, 0), 1)
        for (const x of [-6.3, 6.3])
          for (const y of [0, 3.36])
            for (const z of [-5.2, 5.2]) {
              const corner = new Vector3(x, y, z).project(camera)
              assert.ok(Math.abs(corner.x) <= 0.821 && Math.abs(corner.y) <= 0.771)
            }
        const horizon = new Vector3(-500 * Math.sin(az), camera.position.y, -500 * Math.cos(az)).project(
          camera,
        )
        if (tilt === 0) {
          assert.ok(Math.abs(horizon.y) < 1e-6)
          assert.ok(new Vector3(0, 0, 0).project(camera).y < horizon.y)
        }
        assert.ok(horizon.y > previous)
        if (tilt >= 0.785) assert.ok(horizon.y > 1)
        previous = horizon.y
      }
    }
})

test('camera motion gives nearby coast more parallax than distant peaks', () => {
  const camera = new PerspectiveCamera()
  const shifts = [0, 1].map((x) => {
    aimLens(camera, fitLens(1.28, 0, 0, 12.6, 10.4, 3.36, 1.52), new Vector3(x, 1.52, 0), 1)
    return [12, 52, 210].map((distance) => new Vector3(0, 0, -distance).project(camera).x)
  })
  const [near, island, ridge] = shifts[0].map((v, i) => v - shifts[1][i])
  assert.ok(near > island && island > ridge && ridge > 0)
})

test('loading coastal art preserves the camera, foothills and waterline, including during a lift ride', () => {
  const { scene, update } = outdoors(floorPlan(), 'Spring', 'cascadia')
  const camera = new PerspectiveCamera(45, 1, 0.1, 1200)
  aimLens(camera, fitLens(1.28, 0.495, 0.285, 12.6, 10.4, 3.36, 1.25), new Vector3(1, 1.25, 0), 1.3)
  const eye = camera.matrixWorld.clone(),
    lens = camera.projectionMatrix.clone()
  const painting = new Texture()
  let reflections = 0
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget() {},
    clear() {},
    render(_, mirror) {
      assert.ok(mirror.position.y < seaLevel)
      reflections++
    },
  }
  const render = (texture, level = 0) =>
    update(0, 0, true, 720, 0.495, 0.285, true, { camera, level, renderer }, { painting: texture })
  render(null)
  const terrain = scene.getObjectByName('Coastal ranges').geometry
  const sky = scene.getObjectByName('Daylight dome').material.uniforms
  const water = scene.getObjectByName('Tidal inlet').material.uniforms
  assert.equal(terrain.drawRange.count, terrain.index.count)
  assert.equal(water.painted.value, 0)
  render(painting)
  assert.equal(reflections, 2)
  assert.equal(sky.artwork.value, painting)
  assert.equal(water.painted.value, 1)
  assert.ok(terrain.drawRange.count > 0 && terrain.drawRange.count < terrain.index.count)
  assert.equal(terrain.drawRange.count, terrain.userData.foothills)
  assert.equal(sky.waterLevel.value, seaLevel)
  render(painting, 0.5)
  assert.equal(sky.waterLevel.value, seaLevel + scene.getObjectByName('Tidal inlet').position.y)
  render(null, 0.5)
  assert.equal(reflections, 4)
  assert.equal(sky.artwork.value, null)
  assert.equal(water.painted.value, 0)
  assert.equal(terrain.drawRange.count, terrain.index.count)
  assert.equal(scene.getObjectByName('Coastal ranges').geometry, terrain)
  assert.ok(camera.matrixWorld.equals(eye) && camera.projectionMatrix.equals(lens))
  painting.dispose()
})
