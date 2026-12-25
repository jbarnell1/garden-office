import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../public/three.js'
import { faces, swatches } from '../public/wardrobe.js'
import { departmentPlan, departments } from '../public/hq-visit.js'
import { guestAt, guestPose, guestView, hostPose } from '../public/hq-guest.js'
import { receptionGuest } from '../public/reception-guest.js'
import { centerpiece } from '../public/hq-collection.js'
import { refractor } from '../public/refractor.js'
import { readingCircle } from '../public/reading-circle.js'
import { floorPlan, clear } from '../public/blocking.js'
import { choreography } from '../public/architect.js'
import { buildOffice } from '../public/work.js'
import { floorRise, headland } from '../public/hillside.js'
import { campusPlan } from '../public/campus.js'

test('Maya has one reception, separate from the fictional project cast', () => {
  const offices = buildOffice('canopy').floors
  assert.equal(departments[0].host, 'Maya')
  assert.equal(
    offices.some((f) => f.people.some((p) => p?.name === 'Maya')),
    false,
  )
  assert.notEqual(offices[0].plan.looks[0], departmentPlan(0).looks[0])
  assert.equal(departments.length, 4)
})
test('a guest keeps their project look without borrowing the host identity or exposing a session', () => {
  const candidate = { id: 'a', name: 'Alba', floor: 0, look: departments[0].look, session: 'private' }
  assert.deepEqual(guestAt(candidate, 0), { id: 'a', name: 'Alba', look: 0, title: 'Follow Alba' })
  assert.equal(guestAt(candidate, 1), undefined)
  assert.equal(guestAt(undefined, 0), undefined)
  const limit = faces * swatches.length
  assert.equal(guestAt({ ...candidate, look: limit - 1 }, 0).look, limit - 1)
  for (const invalid of [{ id: '' }, { name: '' }, { look: 1.3 }, { look: -1 }, { look: limit }])
    assert.equal(guestAt({ ...candidate, ...invalid }, 0), undefined)
})

test('an in-flight visit cannot close a newer presentation or reopen its report', async () => {
  const row = { id: 'desk', session: 'project', turn: 'first' }
  const look = { name: 'Alba', look: 12 }
  const root = { isConnected: true }
  const modal = { open: true, close() { this.open = false } }
  let visits = 0, reports = 0
  const reception = receptionGuest({
    modal,
    appearance: (session) => session === row.session && look,
    available: () => true,
    refresh() {},
    chats: {
      person: () => row,
      async visitMoment(target, here) {
        assert.equal(target, row)
        visits++
        await Promise.resolve()
        return here()
      },
    },
  })
  const report = () => reports++
  reception.invite(root, row, report)
  assert.equal(reception.visitor().look, look.look)
  assert.equal(visits, 0)
  const pending = reception.followVisitor(row.id)
  reception.invite({ isConnected: true }, row, report)
  await pending
  assert.equal(visits, 1)
  assert.equal(reports, 0)
  assert.equal(modal.open, true)
})

test('a visiting worker reads at a meeting chair and the host acknowledges their nod', () => {
  const plan = floorPlan(departmentPlan(0))
  const host = { position: plan.seats[0], sit: 1 }
  const first = guestPose(plan, 0)
  assert.equal(first.position, plan.stools[1])
  assert.ok(clear(first.position, first.position, plan.blocks))
  assert.equal(first.sit, 1)
  assert.equal(first.reading, 1)
  const view = guestView(host.position, first.position)
  for (const [x] of [host.position, first.position]) assert.ok(Math.abs(x - view.at[0]) + 1 < view.detail.halfWidth)
  assert.ok(guestPose(plan, 2).nod > 0.5)
  assert.equal(hostPose(host, 2).nod, 0)
  assert.ok(hostPose(host, 2.76).nod > 0.5)
  assert.equal(guestPose(plan, 2.76).nod, 0)
  for (const t of [0.6, 2, 2.76, 5, 23]) {
    assert.deepEqual(guestPose(plan, t, true), first)
    assert.deepEqual(hostPose(host, t, true), hostPose(host, 0))
    assert.equal(guestPose(plan, t).position, first.position)
  }
})
test('all four HQ objects fit their reserved plot and leave walking routes', () => {
  for (const floor of departments.keys()) {
    const plan = floorPlan(departmentPlan(floor))
    const piece = centerpiece(T, floor)
    const bounds = new T.Box3().setFromObject(piece, true)
    assert.equal(plan.headquarters, true)
    for (const axis of ['x', 'z']) {
      assert.ok(bounds.min[axis] >= -0.8 && bounds.max[axis] <= 0.8)
    }
    assert.ok(bounds.max.y < 2.4 && bounds.min.y >= -0.001)
    assert.equal(!!piece.getObjectByName('rotor'), floor >= 2)
    for (const kind of ['coffee', 'read']) {
      const scene = choreography(plan, kind)
      assert.ok(scene.duration > 0)
      const fixtures = plan.blocks.filter((block) =>
        ['planter', 'archive', 'drafting', 'reading circle', 'observatory'].includes(block.name),
      )
      for (let step = 0; step <= 80; step++) {
        const frame = scene.sample((scene.duration * step) / 80)
        assert.equal(frame.actors.length, plan.seats.length)
        const [x, z] = frame.actors[0].position
        assert.ok(Number.isFinite(x + z))
        assert.ok(
          clear([x, z], [x, z], fixtures, 0.18),
          departments[floor].name + ' · ' + kind + ' · ' + step,
        )
      }
    }
  }
})
test('telescope and reading circle stay on the terrace and outside the lift threshold', () => {
  for (const [floor, key, model] of [
    [2, 'lounge', readingCircle(departments[2].lounge)],
    [3, 'telescope', refractor(T)],
  ]) {
    const room = floorPlan(departmentPlan(floor))
    if (key === 'telescope') model.position.set(room[key][0], 0.11, room[key][1])
    const bounds = new T.Box3().setFromObject(model, true)
    assert.ok(bounds.min.y >= -0.001 && bounds.max.y < 2.6)
    assert.ok(bounds.max.x < room.width / 2 - 0.35)
    assert.ok(bounds.max.z < room.depth / 2 - 0.25 && bounds.min.z > -room.depth / 2 + 0.35)
  }
})
test('a cutaway exposes one full facade per floor with the ground fixed below it', () => {
  const scene = new T.Scene()
  const update = headland(scene, departmentPlan(0), 'Spring', 'cascadia')
  const tiers = ['Lower storey', 'Conservatory 1', 'Conservatory 2'].map((name) =>
    scene.getObjectByName(name),
  )
  const garden = scene.getObjectByName('Alpine headland')
  for (const floor of [0, 2, 1, 3, 0]) {
    update(true, 0, 725, floorRise(floor))
    assert.equal(tiers.filter((t) => t.visible).length, floor)
    assert.equal(-garden.position.y, floorRise(floor))
    for (let i = 0; i < floor; i++) {
      assert.equal(tiers[i].scale.y, 1)
      assert.ok(Math.abs(tiers[i].position.y - garden.position.y - floorRise(i + 1) + 0.225) < 1e-5)
    }
  }
  update(false, 0, 725, floorRise(3))
  assert.ok(tiers.every((t) => !t.visible))
})

test('one shared island fits alongside a full shelf without changing how many share a harbor', () => {
  assert.throws(() => campusPlan(7, 1))
  for (const aspect of [0.45, 1.7]) assert.equal(campusPlan(7, aspect, { extra: 1 }).sites.length, 7)
})
