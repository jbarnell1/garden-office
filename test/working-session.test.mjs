import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from '../public/three.js'
import { choreography, dimensions, generate, sampleRoles } from '../public/architect.js'
import { floorPlan } from '../public/blocking.js'
import { createPerson } from '../public/characters.js'
import { locations } from '../public/climate.js'
import { terraceWalk } from '../public/terrace-walk.js'

const room = (floor, size = 4) =>
  floorPlan({
    ...generate('walk', floor, sampleRoles.slice(0, size), dimensions('walk', floor, size)),
    floor,
  })
const places = Object.keys(locations).flatMap((region) => [0, 1].map((floor) => [region, floor]))

// Put the real rigs where the scene puts them and measure the hands there.
function stage(poses) {
  return poses.map((pose, i) => {
    const actor = createPerson(i)
    actor.root.position.set(pose.position[0], pose.elevation, pose.position[1])
    actor.root.rotation.y = pose.yaw
    actor.pose({ ...pose, time: 1 })
    actor.root.updateMatrixWorld(true)
    const all = (name) => {
      const list = []
      actor.root.traverse((part) => part.name === name && list.push(part))
      return list
    }
    return { book: all('Field guide')[0], hands: all('Hand') }
  })
}
const world = (part, x = 0, y = 0, z = 0) => part.localToWorld(new THREE.Vector3(x, y, z))
const pointing = (hands) => hands.find((hand) => hand.morphTargetInfluences[3] > 0.9)

for (const [region, floor] of places)
  test(`${region} floor ${floor}: both people work from the same notebook`, () => {
    const visit = terraceWalk(room(floor), region, [0, 1], 'review', 9)
    // First the author follows a line on the page, close to the paper.
    const explaining = stage(visit.sample(visit.arrival + 2.5))
    assert.ok(explaining[0].book.visible && !explaining[1].book.visible, 'one notebook')
    const own = pointing(explaining[0].hands)
    assert.ok(own, 'the author shows the place')
    assert.equal(pointing(explaining[1].hands), undefined, 'the reviewer listens')
    const touch = explaining[0].book.worldToLocal(world(own, 0, 0, 0.145))
    assert.ok(Math.abs(touch.x) < 0.17 && Math.abs(touch.y) < 0.13, 'finger stays over the page')
    assert.ok(touch.z < 0.01 && touch.z > -0.12, `finger near the paper, ${touch.z.toFixed(3)}`)
    // Then the reviewer points at that notebook, wherever it is.
    const asking = stage(visit.sample(visit.arrival + 5.7))
    assert.equal(pointing(asking[0].hands), undefined, 'the author holds it with both hands')
    const hand = pointing(asking[1].hands)
    assert.ok(hand, 'the reviewer points')
    const wrist = world(hand),
      tip = world(hand, 0, 0, 0.145),
      target = world(asking[0].book)
    const aim = tip.clone().sub(wrist).angleTo(target.clone().sub(wrist))
    const gap = tip.distanceTo(target)
    assert.ok(gap < 0.16 || aim < 0.24, `aim ${aim.toFixed(2)} rad, ${gap.toFixed(2)} m away`)
  })

test('the turns change smoothly, in any order, and let go when the visit is cut short', () => {
  const fields = (p) => [
    p.reading ?? 0, p.nod, p.listen, p.share?.weight ?? 0, p.share?.point ?? 0, p.point?.weight ?? 0,
    p.contact?.yaw ?? 0, p.contact?.pitch ?? 0,
  ]
  for (const [region, floor] of places)
    for (const early of [false, true]) {
      const visit = terraceWalk(room(floor), region, [0, 1], 'review', 9)
      if (early) visit.shorten(visit.arrival + 5.7)
      let old = visit.sample(visit.arrival - 1)
      for (let t = visit.arrival - 1; t < visit.leave + 1; t += 1 / 30) {
        const poses = visit.sample(t)
        for (const [i, pose] of poses.entries())
          for (const [k, value] of fields(pose).entries()) {
            assert.ok(Number.isFinite(value))
            const change = Math.abs(value - fields(old[i])[k])
            assert.ok(change < 0.17, `${region} field ${k} moved ${change.toFixed(2)} at ${t.toFixed(2)}`)
          }
        old = poses
      }
      for (const pose of visit.sample(visit.leave))
        for (const value of fields(pose).slice(0, 6)) assert.ok(value < 1e-6, 'hands are free to walk home')
      const again = visit.sample(visit.arrival + 1)
      visit.sample(0)
      assert.deepEqual(visit.sample(visit.arrival + 1), again)
    }
})

test('the example review plays the same session, and an ordinary talk has no notebook', () => {
  const plan = room(0)
  const at = (kind) => {
    const clip = choreography(plan, kind, 0, 1, 'kyoto')
    return clip.sample(clip.chapters[2] + 5.7).actors
  }
  assert.ok(at('porch')[1].point.weight > 0.9)
  assert.equal(at('patio')[1].point, undefined)
  assert.ok(!at('patio')[0].reading)
})
