import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3, Vector4, PerspectiveCamera } from '../public/three.js'
import { walkingCat } from '../public/cat-rig.js'
import { sleepingCat } from '../public/marmalade.js'
import { catTrip, napStart, napEnd, tripLength, rugHeight } from '../public/cat-trip.js'
import { sofa, perch, dishes } from '../public/cat-sites.js'
import { catHome } from '../public/cat-home.js'
import { roomPicker } from '../public/room-picking.js'

const distance = (p, q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} vs ${y}`)

test('both routes stay continuous through takeoff, contact, pivots and the final curl', () => {
  for (const food of [true, false]) {
    let last = catTrip(0, food)
    near(distance(last, sofa), 0)
    for (let i = 1; i <= tripLength * 120; i++) {
      const pose = catTrip(i / 120, food)
      assert.ok(distance(last, pose) < 0.04, `root at ${pose.time}`)
      assert.ok(Math.abs(Math.sin((pose.yaw - last.yaw) / 2)) < 0.016)
      for (const [j, paw] of pose.paws.entries()) {
        if (pose.time >= 3.5 && pose.time <= 15.55) {
          // Include the toes in the test, because the far dish is across
          // the approach to the water.
          const x = paw.x + 0.034 * Math.sin(paw.yaw)
          const z = paw.z + 0.034 * Math.cos(paw.yaw)
          for (const center of [dishes.x - 0.16, dishes.x + 0.16])
            assert.ok(Math.hypot(x - center, z - dishes.z) > 0.16)
          assert.ok(Math.hypot(paw.x - pose.x, paw.z - pose.z) < 0.31)
        }
        assert.ok(distance(paw, last.paws[j]) < 0.067, `paw ${j} at ${pose.time}`)
      }
      if (pose.time >= napStart && pose.time <= napEnd) {
        near(distance(pose, perch), 0)
        assert.equal(pose.rise, 0)
      }
      if (pose.time > 3.5 && pose.time < 9.3) {
        const supported = pose.paws.filter((p) => p.y - rugHeight(p.z) < 0.0001)
        assert.ok(supported.length >= 2)
        const still = pose.paws.filter((p, j) => distance(p, last.paws[j]) < 1e-7)
        assert.ok(still.length >= 2)
      }
      last = pose
    }
    near(distance(last, sofa), 0)
    const sip = catTrip(10.6, food)
    near(sip.dip, 1)
    const dx = dishes.x + (food ? 0.16 : -0.16) - sip.x
    assert.ok(Math.abs(dx - 0.345 * Math.sin(sip.yaw)) < 0.006)
    assert.ok(Math.abs(dishes.z - sip.z - 0.345 * Math.cos(sip.yaw)) < 0.006)
  }
})

test('jumps gather through the hips, travel under gravity and load the front before the rear', () => {
  for (const [start, end] of [
    [2.65, 3.054],
    [16.02, 16.585],
    [26.11, 26.65],
  ]) {
    const crouch = catTrip(start - 0.14)
    assert.ok(crouch.hip < crouch.chest && crouch.chest < 0)
    const mid = (start + end) / 2
    const acceleration = (catTrip(mid + 0.1).y + catTrip(mid - 0.1).y - 2 * catTrip(mid).y) / 0.01
    near(acceleration, -9.81)
    const landing = catTrip(end + 0.02)
    for (const offset of [0, 2]) {
      const pad = landing.paws[offset + 1]
      near(pad.y, landing.y < 0.04 ? rugHeight(pad.z) : landing.y)
      assert.ok(landing.paws[offset].y > pad.y)
    }
    assert.ok(catTrip(end + 0.06).chest < catTrip(end + 0.06).hip)
  }
})

test('the skinned tabby has valid weights, planted pads and reversible joint transforms', () => {
  const rig = walkingCat(sleepingCat().body)
  const skin = rig.root.children.find((c) => c.isSkinnedMesh)
  const { bones } = skin.skeleton
  const { skinWeight, skinIndex } = skin.geometry.attributes
  for (let i = 0; i < skinWeight.count; i++) {
    const weights = new Vector4().fromBufferAttribute(skinWeight, i)
    near(weights.x + weights.y + weights.z + weights.w, 1)
    assert.ok(
      new Vector4()
        .fromBufferAttribute(skinIndex, i)
        .toArray()
        .every((n) => n < bones.length),
    )
  }
  const pads = ['Hind L', 'Fore L', 'Hind R', 'Fore R'].map((s) => bones.find((b) => b.name === s + ' 8'))
  let reference
  for (const t of [4.9, 0, 1.1, 2.85, 6.9, 10.3, 16.21, 17.8, 20, 26.55, 29.5, 4.9]) {
    const pose = catTrip(t)
    rig.pose(pose)
    rig.root.updateMatrixWorld(true)
    skin.skeleton.update()
    assert.ok(skin.skeleton.boneMatrices.every(Number.isFinite))
    if (pose.rise === 1 && pose.stretch === 0) {
      for (const [j, b] of pads.entries()) {
        const p = b.getWorldPosition(new Vector3())
        p.y -= 0.032
        near(distance(p, pose.paws[j]), 0)
      }
    }
    if (reference && t === 4.9) assert.deepEqual(skin.skeleton.boneMatrices, reference)
    reference ??= skin.skeleton.boneMatrices.slice()
  }
})

test('the ambient clock leaves time for a long perch nap, respects quiet and never stacks trips', () => {
  const room = catHome(new Group())
  const draw = (t, quiet = false) => room.update(t, 0, quiet, 0, 0, t, { free: true })
  draw(74)
  assert.equal(room.cat.children.length, 1)
  draw(75)
  assert.equal(draw(76), true)
  assert.equal(room.invite(78), false)
  assert.ok(room.away())
  assert.ok(room.pet(79))
  assert.equal(room.pet(80), false)
  assert.equal(draw(110), false)
  assert.ok(room.away())
  near(distance(room.cat.children[0].position, perch), 0)
  draw(155)
  assert.equal(room.away(), false)
  draw(180)
  assert.equal(room.away(), false)
  assert.ok(room.invite(181, false))
  draw(191.48)
  assert.ok(room.dishes.children[0].visible)
  draw(192, true)
  assert.equal(room.away(), false)
  assert.equal(room.dishes.children[0].visible, false)
  draw(245)
  assert.equal(room.away(), false)
})

test('ray hits distinguish the two bowls, the tree and Marmalade away from her cushion', () => {
  const root = new Group()
  const nook = { root, ...catHome(root) }
  const empty = new Group()
  const plan = { depth: 8, nook: [0, 0] }
  const pick = roomPicker({ plan, nook, table: empty, bar: empty, stereo: empty })
  const camera = new PerspectiveCamera(40, 1, 0.01, 10)
  const tap = (point) => {
    root.updateMatrixWorld(true)
    camera.position.set(point.x, 3, point.z + 0.001)
    camera.lookAt(point.x, point.y, point.z)
    camera.updateMatrixWorld()
    return pick(root, { root: empty }, camera, 500, 500, 250, 250)
  }
  assert.equal(tap(sofa), 'pet')
  assert.equal(tap(perch), 'marmalade')
  for (const [side, action] of [
    [-1, 'water'],
    [1, 'food'],
  ]) {
    assert.equal(tap({ ...dishes, x: dishes.x + side * 0.16 }), action)
  }
  for (const clip of [4, 7, 22]) {
    nook.update(0, 0, true, 0, 0, 0, { clip })
    assert.equal(tap(catTrip(clip)), 'pet')
    assert.equal(tap(sofa), undefined)
  }
})
