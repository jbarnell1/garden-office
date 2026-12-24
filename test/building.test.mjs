import test from 'node:test'
import assert from 'node:assert/strict'
import { createBuilding, elevation } from '../public/building.js'
import { buildOffice } from '../public/work.js'
import { bayCentre, bayDepth, bayRadius } from '../public/veranda-plan.js'

test('each window leads to the correct desk even across differently sized upper floors', () => {
  for (const [width, depth] of [
    [9.6, 7.6],
    [12.6, 10.4],
    [17.6, 12.6],
  ]) {
    const { floors } = buildOffice('canopy', { width, depth, roles: Array(49).fill('studio') })
    const layout = elevation(floors)
    const occupied = layout.bays.filter((b) => floors[b.level].people[b.index])
    assert.equal(occupied.length, 49)
    for (const [i, b] of occupied.entries()) {
      assert.equal(b.seat, i + 1)
      assert.equal(floors[b.level].people[b.index].id, String(i + 1))
      const room = floors[b.level].plan
      const wing = room.stations[b.index][0] > room.width / 2
      const slab = wing ? layout.passage.wing : { width, x: 0 }
      assert.ok(Math.abs(b.x - slab.x) + b.span / 2 <= slab.width / 2)
      assert.ok(b.y >= 0 && b.y < layout.height)
    }
  }
})

test('vacant windows keep their position when a different session takes a desk', () => {
  const settings = { roles: Array(6).fill('studio') }
  const before = buildOffice('sample', settings, [])
  const after = buildOffice('sample', settings, [{ id: 'live', seat: 6, type: 'waiting' }])
  const bay = elevation(before.floors).bays.find((b) => b.seat === 6)
  assert.deepEqual(
    bay,
    elevation(after.floors).bays.find((b) => b.seat === 6),
  )
  assert.equal(before.floors[bay.level].people[bay.index], undefined)
  assert.equal(after.floors[bay.level].people[bay.index].id, 'live')
})

test('projected labels pick their own 3D windows after orbit, seasonal changes and resizing', (t) => {
  const gradient = () => ({ addColorStop() {} })
  const ctx = {
    createRadialGradient: gradient,
    createLinearGradient: gradient,
    fillRect() {},
    beginPath() {},
    arc() {},
    lineTo() {},
    fill() {},
    stroke() {},
  }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    delete globalThis.document
  })
  const renderer = {
    domElement: Object.assign(new EventTarget(), { clientWidth: 1060, clientHeight: 800 }),
    clear() {},
    clearDepth() {},
    render(scene) {
      if (scene?.isScene) this.building = scene
    },
  }
  const retired = []
  const building = createBuilding(renderer, (group) => retired.push(group))
  const params = {
    office: buildOffice('canopy'),
    season: 'Spring',
    exterior: { scene: { userData: {} }, update() {} },
    time: 0,
    minutes: 980,
    dusk: 0,
  }
  function check() {
    const view = building.render(params)
    for (const [i, { left, top }] of view.labels.entries()) {
      const { capacity } = params.office
      assert.deepEqual(building.pick(left, top), { level: Math.floor(i / capacity), index: i % capacity })
    }
    return view.labels
  }
  check()
  const walks = []
  renderer.building.traverse((o) => o.name === 'Garden walk' && walks.push(o))
  assert.equal(walks.length, params.office.floors.length, 'every storey carries the curved balcony')
  building.orbit(42, 17)
  const anchors = check()
  function terrace() {
    return renderer.building.getObjectByName('Meeting terrace')
  }
  for (const region of ['atlantic', 'socal', 'cascadia']) {
    params.region = region
    assert.deepEqual(check(), anchors, 'switching architecture preserves framing and desk coordinates')
    const { width, depth } = elevation(params.office.floors)
    const slab = terrace()
    assert.equal(slab.position.x, bayCentre(width))
    assert.equal(slab.position.z, depth / 2)
    slab.geometry.computeBoundingBox()
    const { min, max } = slab.geometry.boundingBox
    assert.ok(Math.abs(min.z) < 1e-5 && Math.abs(max.z - bayDepth) < 1e-5)
    assert.ok(Math.abs(max.x - bayRadius) < 1e-5 && Math.abs(min.x + bayRadius) < 1e-5)
    check()
  }
  assert.equal(retired.length, 3)
  assert.equal(new Set(retired.map((group) => group.name)).size, 3)
  params.office = buildOffice('canopy', { veranda: false })
  assert.deepEqual(check(), anchors)
  assert.equal(terrace(), undefined)
  renderer.domElement.clientWidth = 390
  params.season = 'Dormant'
  check()
  params.season = 'Winter'
  const winter = check()
  const previous = retired.length
  const { zones } = params.office.floors[0].plan
  zones[0] = zones[0] === 'studio' ? 'review' : 'studio'
  assert.deepEqual(check(), winter)
  assert.equal(retired.length, previous + 1, 'a new role updates its window without moving the desk')
  for (const width of [14, 16.4]) {
    params.office = buildOffice('fixture', { width, depth: 11, roles: Array(10).fill('studio') })
    for (const viewport of [390, 1060]) {
      renderer.domElement.clientWidth = viewport
      check()
      building.orbit(22, 10)
      check()
    }
  }
})
