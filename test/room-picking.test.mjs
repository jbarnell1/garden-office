import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from '../public/three.js'
import { roomPicker } from '../public/room-picking.js'
import { fittingSeat, furnishZones } from '../public/zones.js'
import { zones } from '../public/architect.js'
import { atelierSurfaces, buildAtelier } from '../public/atelier.js'
import { floorPlan, lobbyBoard } from '../public/blocking.js'

test('fittings for all six desk types retain their owner in shared geometry, rugs stay neutral', () => {
  const room = new Group()
  const desks = zones.map((_, i) => [i * 4, 0])
  furnishZones(room, { zones, desks })
  assert.equal(room.children.length, 3)
  const covered = new Set()
  for (const object of room.children) {
    const vertices = object.geometry.attributes.position
    for (let i = 0; i < vertices.count; i += 3) {
      const index = fittingSeat({ object, faceIndex: i / 3 })
      if (object.name === 'Woven rugs') assert.equal(index, undefined)
      else {
        assert.ok(Math.abs(vertices.getX(i) - desks[index][0]) < 2)
        covered.add(index)
      }
    }
  }
  assert.equal(covered.size, desks.length)
})

function sample(floor = 0, region = 'cascadia') {
  const plan = { width: 11.2, depth: 8, glass: true, floor }
  const root = new Group()
  function prop(owner, x, y, z, w, h, d) {
    const node = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial())
    node.position.set(x, y, z)
    owner.add(node)
    return node
  }
  const table = prop(root, 1, 0.6, 1, 1, 0.4, 1)
  const bar = prop(root, -4, 1, -2, 0.6, 1.4, 2)
  const stereo = prop(root, -0.6, 0.62, -3.69, 1, 0.23, 0.31)
  const wall = prop(root, 0, 1.4, -3.84, 2.3, 2.4, 0.12)
  const nook = { root: new Group() }
  root.add(nook.root)
  nook.root.position.set(2.6, 0, -1)
  const cat = (nook.cat = prop(nook.root, 0.4, 0.6, 0, 0.4, 0.3, 0.38))
  const desk = prop(root, -2, 1, 1, 1.7, 1.1, 0.75)
  const owner = prop(root, 4, 0.9, 2, 0.5, 1.8, 0.42)
  const visitor = prop(root, 0, 0.9, 4, 0.55, 1.8, 0.48)
  const camera = new PerspectiveCamera(45, 1, 0.1, 60)
  camera.position.set(4, 5, 13)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const actors = [{ root: owner }, { root: visitor }]
  const lift = prop(new Group(), 5.6, 1, 0, 1.1, 2, 1.3)
  const door = prop(root, 3.5, 1.1, -1.7, 1.15, 2.2, 0.03)
  door.material.transparent = true
  door.material.depthWrite = false
  door.material.opacity = 0.11
  const pick = roomPicker({ plan, table, bar, stereo, nook, actors, desks: [desk], lift, doors: [door] })
  function click(point) {
    root.updateMatrixWorld()
    lift.updateMatrixWorld()
    const v = point.clone().project(camera)
    return pick(root, { root: wall, region }, camera, 600, 600, (1 + v.x) * 300, (1 - v.y) * 300)
  }
  return {
    table,
    stereo,
    wall,
    lift,
    door,
    cat,
    bar,
    owner,
    desk,
    visitor,
    camera,
    click,
    block(point) {
      const at = point.clone().lerp(camera.position, 0.24)
      return prop(root, at.x, at.y, at.z, 0.7, 0.6, 0.65)
    },
  }
}

test('an unattended desk still leads to its owner, while a person in front wins the tap', () => {
  const { desk, owner, visitor, camera, click, block } = sample()
  assert.deepEqual(click(desk.position), { index: 0 })
  assert.deepEqual(click(owner.position), { index: 0 })
  assert.deepEqual(click(visitor.position), { index: 1 })
  visitor.position.copy(desk.position).lerp(camera.position, 0.12)
  assert.deepEqual(click(desk.position), { index: 1 })
  visitor.userData.departing = true
  assert.equal(click(desk.position), undefined)
  visitor.visible = false
  assert.deepEqual(click(desk.position), { index: 0 })
  block(desk.position)
  assert.equal(click(desk.position), undefined)
  block(owner.position)
  assert.equal(click(owner.position), undefined)
})

test('room gestures match the objects under the pointer across regions and floors', () => {
  for (const region of ['cascadia', 'atlantic', 'socal']) {
    for (const loft of [0, 1]) {
      const { table, stereo, wall, cat, bar, click } = sample(loft, region)
      assert.equal(click(table.position), 'gather')
      assert.equal(click(bar.position), 'coffee')
      assert.equal(click(stereo.position), 'records')
      assert.equal(click(wall.position), loft ? 'board' : 'light')
      assert.equal(click(cat.getWorldPosition(new Vector3())), 'pet')
      assert.equal(click(new Vector3(5, 0.4, 4)), undefined)
    }
  }
})
test('the deployed lift, moving glass door and board respect actor and furniture occlusion', () => {
  for (const key of ['lift', 'door', 'wall']) {
    const room = sample(1)
    const target = room[key]
    const expected = key === 'wall' ? 'board' : 'lift'
    if (key === 'door') {
      // The study door stands in only while no lift is waiting outside.
      assert.equal(room.click(target.position), undefined)
      room.lift.visible = false
    }
    assert.equal(room.click(target.position), expected)
    const shield = room.block(target.position)
    assert.equal(room.click(target.position), undefined)
    shield.visible = false
    room.visitor.position.copy(target.position).lerp(room.camera.position, 0.19)
    assert.deepEqual(room.click(target.position), { index: 1 })
    room.visitor.visible = false
    if (key === 'door') {
      target.position.x -= 0.51
      assert.equal(room.click(target.position), 'lift')
      target.material.opacity = 0.02
    } else target.visible = false
    assert.notEqual(room.click(target.position), expected)
  }
})

test('the actual batched board is reachable in each atelier, with the downstairs light left intact', () => {
  const surfaces = atelierSurfaces()
  for (const floor of [0, 1])
    for (const region of ['cascadia', 'atlantic', 'socal']) {
      const plan = floorPlan({ floor })
      const structure = buildAtelier(plan, region, surfaces)
      const textures = structure.root.children.map((mesh) => mesh.material.map).filter(Boolean)
      assert.deepEqual(new Set(textures), new Set([surfaces.ash, surfaces.stone]))
      assert.ok(textures.every((map) => map.userData.shared))
      structure.root.updateMatrixWorld()
      const blank = new Group()
      const pick = roomPicker({ plan, table: blank, bar: blank, stereo: blank, nook: { root: blank } })
      const camera = new PerspectiveCamera(45, 1, 0.1, 60)
      camera.position.set(5, 7, 13)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      const click = (x, y) => {
        const point = new Vector3(x, y, -plan.depth / 2 + 0.22).project(camera)
        return pick(structure.root, structure, camera, 600, 600, (1 + point.x) * 300, (1 - point.y) * 300)
      }
      assert.equal(click(-0.12, 1.62), floor ? 'board' : 'light')
      if (!floor) assert.equal(click(lobbyBoard.x, lobbyBoard.y), 'board')
    }
})
test('a person standing in front wins, but clear glass and hidden objects stay out of the way', () => {
  for (const key of ['table', 'stereo', 'wall', 'cat', 'bar']) {
    const room = sample()
    const point = room[key].getWorldPosition(new Vector3())
    const expected = room.click(point)
    const shield = room.block(point)
    assert.equal(room.click(point), undefined)
    shield.visible = false
    assert.equal(room.click(point), expected)
    shield.visible = true
    shield.material.transparent = true
    shield.material.opacity = 0.15
    assert.equal(room.click(point), expected)
  }
})

test('the built bookcase answers in each region, below the ceiling and apart from the fire', () => {
  const surfaces = atelierSurfaces()
  for (const region of ['cascadia', 'atlantic', 'socal']) {
    const plan = floorPlan({ floor: 0 })
    const structure = buildAtelier(plan, region, surfaces)
    structure.root.updateMatrixWorld()
    const blank = new Group()
    const pick = roomPicker({ plan, table: blank, bar: blank, stereo: blank, nook: { root: blank } })
    const camera = new PerspectiveCamera(45, 1, 0.1, 60)
    camera.position.set(5, 7, 13)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const click = (x, y, z) => {
      const point = new Vector3(x, y, z).project(camera)
      return pick(structure.root, structure, camera, 600, 600, (1 + point.x) * 300, (1 - point.y) * 300)
    }
    const wall = -plan.width / 2,
      back = -plan.depth / 2
    assert.equal(click(wall + 0.4, 2.2, back + 1.2), 'library', region)
    assert.notEqual(click(wall + 2.6, 0.01, back + 1.2), 'library', region)
    if (structure.hearthPose) assert.equal(click(wall + 0.6, 0.8, back + 1.22), 'tend')
  }
})
