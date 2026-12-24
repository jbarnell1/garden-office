import test from 'node:test'
import assert from 'node:assert/strict'
import { choreography, dimensions, generate, sampleRoles } from '../public/architect.js'
import { clear, dist, floorPlan } from '../public/blocking.js'
import { locations } from '../public/climate.js'
import { liveMotion, seated } from '../public/live-motion.js'
import { terraceBreaks } from '../public/terrace-breaks.js'
import { finished, terraceTalks } from '../public/terrace-talks.js'
import { freePlace, nearPlace, seatTitle, seatView, terracePlaces } from '../public/terrace-seat.js'
import { terraceSites } from '../public/terrace-sites.js'
import { terraceWalk } from '../public/terrace-walk.js'

const regions = Object.keys(locations)
const room = (size, floor) =>
  floorPlan({
    ...generate('walk', floor, sampleRoles.slice(0, size), dimensions('walk', floor, size)),
    floor,
  })
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

// Step through the whole visit. Nobody jumps, spins, or cuts a corner
// through furniture, and two people never share the same spot.
function inspect(visit, plan, name) {
  let old = visit.sample(0)
  for (let t = 1 / 30; t <= visit.duration; t += 1 / 30) {
    const poses = visit.sample(t)
    for (const [i, pose] of poses.entries()) {
      const at = `${name} · ${t.toFixed(2)}s`
      assert.ok([...pose.position, pose.yaw, pose.elevation].every(Number.isFinite), at)
      assert.ok(dist(pose.position, old[i].position) < 0.065, 'step ' + at)
      assert.ok(angle(pose.yaw, old[i].yaw) < 0.49, 'turn ' + at)
      assert.ok(Math.abs(pose.elevation - old[i].elevation) < 0.06, 'height ' + at)
      assert.ok(clear(old[i].position, pose.position, plan.blocks), 'obstacle ' + at)
    }
    if (poses[1]) assert.ok(dist(poses[0].position, poses[1].position) > 0.6, 'gap ' + name)
    old = poses
  }
}

for (const region of regions)
  test(`${region}: every desk reaches the terrace and returns to its own chair`, () => {
    for (const size of [2, 4, 6])
      for (const floor of [0, 1]) {
        const plan = room(size, floor)
        for (let i = 0; i < size; i++) {
          const name = [region, size, floor, i].join('/')
          const visit = terraceWalk(plan, region, [i], 'break', 3)
          assert.ok(visit, name)
          inspect(visit, plan, name)
          for (const t of [0, visit.duration]) {
            const [pose] = visit.sample(t)
            assert.ok(dist(pose.position, plan.seats[i]) < 1e-6 && pose.sit === 1, name)
            assert.deepEqual(pose.chair, plan.seats[i])
            assert.equal(pose.elevation, 0)
          }
          const [there] = visit.sample(visit.arrival + 1.5)
          assert.ok(there.position[1] > plan.depth / 2 - plan.frontage.recess, 'beyond the threshold')
        }
        const pair = terraceWalk(plan, region, [0, size - 1], 'review', 3)
        assert.ok(pair)
        inspect(pair, plan, [region, size, floor, 'pair'].join('/'))
      }
  })

test('calling someone back at any moment is smooth, shorter and still ends at the desk', () => {
  for (const region of regions) {
    const plan = room(4, 0)
    const full = terraceWalk(plan, region, [1], 'break', 10).duration
    for (let k = 0; k < 14; k++) {
      const visit = terraceWalk(plan, region, [1], 'break', 10)
      const at = (visit.leave * k) / 14
      visit.shorten(at)
      const { duration } = visit
      assert.ok(duration <= full + 1e-9)
      visit.shorten(at + 0.1)
      assert.equal(visit.duration, duration, 'a second request does not restart the turn')
      inspect(visit, plan, `${region} called at ${at.toFixed(2)}`)
      const [home] = visit.sample(duration)
      assert.ok(dist(home.position, plan.seats[1]) < 1e-6 && home.sit === 1)
    }
  }
})

test('invalid people, headquarters and unknown regions leave everyone at their desks', () => {
  const plan = room(3, 0)
  for (const ids of [[9], [0, 0], [], [0.5], undefined])
    assert.equal(terraceWalk(plan, 'kyoto', ids, ids?.length === 2 ? 'review' : 'break'), undefined)
  assert.equal(terraceWalk({ ...plan, headquarters: true }, 'kyoto', [0]), undefined)
  assert.equal(terraceSites(plan, 'elsewhere'), undefined)
  // The clip falls back to the coffee bar when there is nowhere to go.
  assert.equal(choreography(plan, 'terrace', 0, 1, 'elsewhere').kind, 'coffee')
})

test('both example clips replay in any order and only move their own cast', () => {
  const plan = room(5, 0)
  for (const kind of ['terrace', 'porch']) {
    const clip = choreography(plan, kind, 0, 2, 'cascadia')
    assert.deepEqual(clip.ids, kind === 'porch' ? [0, 2] : [0])
    const middle = clip.sample(clip.chapters[2] + 2)
    assert.equal(middle.stage, 2)
    clip.sample(1)
    assert.deepEqual(clip.sample(clip.chapters[2] + 2), middle)
    for (const [i, pose] of middle.actors.entries())
      assert.equal(dist(pose.position, plan.seats[i]) < 0.01, !clip.ids.includes(i))
    assert.equal(clip.sample(0).actors[0].type, 1)
    assert.equal(clip.sample(clip.duration).actors[0].type, 1)
  }
  assert.equal(choreography(room(2, 0), 'terrace').ids.length, 1)
})

test('only a rested, genuinely idle worker is offered a break, with a pause between visits', () => {
  const breaks = terraceBreaks()
  const idle = { id: 'a', type: 'idle' }
  const others = [
    { id: 'b', type: 'working' },
    { id: 'c', type: 'idle', dependency: 'Waiting for Ben' },
    { id: 'd', type: 'idle', invited: true },
  ]
  assert.equal(breaks.next([idle, ...others], 0), undefined)
  assert.equal(breaks.next([idle, ...others], 19), undefined)
  assert.equal(breaks.next([idle, ...others], 21).id, 'a')
  assert.equal(breaks.next([idle, { id: 'w', type: 'waiting' }], 22), undefined)
  const dwell = breaks.begin({ id: 'a' }, 22)
  assert.ok(dwell >= 8 && dwell <= 13)
  breaks.next([{ id: 'e', type: 'idle' }], 23)
  assert.equal(breaks.next([{ id: 'e', type: 'idle' }], 100), undefined)
  assert.equal(breaks.next([{ id: 'e', type: 'idle' }], 200).id, 'e')
})

function live() {
  const plan = room(3, 0)
  const motion = liveMotion()
  const outside = { region: 'cascadia', open: true }
  let now = 0
  return {
    plan,
    outside,
    to(end, people) {
      let poses
      for (; now <= end; now += 1 / 15) {
        poses = people.map((p, i) => seated(plan.seats[i], p?.type, now, i, false, false))
        motion.animate(plan, 0, people, poses, now, [], now * 1000, outside)
      }
      return poses
    },
  }
}
const person = (id, type) => ({ id, type, at: 0 })

test('a live request raises the hand at once and brings the worker in from the fire', () => {
  const scene = live()
  const rest = [person('a', 'idle'), person('b', 'working')]
  assert.equal(dist(scene.to(15, rest)[0].position, scene.plan.seats[0]), 0)
  const away = scene.to(33, rest)
  assert.ok(away[0].terrace && away[0].brew.carry && away[0].elevation < 0)
  assert.equal(dist(away[1].position, scene.plan.seats[1]), 0)
  const asked = [{ ...person('a', 'waiting'), at: 33000 }, rest[1]]
  const called = scene.to(34, asked)[0]
  assert.equal(called.attention, 1)
  assert.ok(called.wave > 0.9 && !called.brew, 'the mug is down before the hand goes up')
  const home = scene.to(70, asked)[0]
  assert.equal(dist(home.position, scene.plan.seats[0]), 0)
  assert.equal(home.attention, 1)
})

test('rain, new work or a different region end the visit without moving a desk', () => {
  const rest = [person('a', 'idle'), person('b', 'working')]
  const wet = live()
  wet.to(33, rest)
  wet.outside.open = false
  assert.equal(dist(wet.to(70, rest)[0].position, wet.plan.seats[0]), 0)

  const busy = live()
  busy.to(33, rest)
  const back = busy.to(70, [person('a', 'working'), rest[1]])[0]
  assert.equal(dist(back.position, busy.plan.seats[0]), 0)

  const moved = live()
  moved.to(33, rest)
  moved.outside.region = 'venice'
  assert.equal(dist(moved.to(33.2, rest)[0].position, moved.plan.seats[0]), 0)

  // Headquarters, still views and rain never start a visit.
  const indoors = live()
  indoors.outside.open = false
  assert.equal(dist(indoors.to(60, rest)[0].position, indoors.plan.seats[0]), 0)
})

test('a visitor from another floor walks from the lift to the terrace and rides home', () => {
  for (const region of regions)
    for (const size of [2, 4, 6])
      for (const floor of [0, 1]) {
        const plan = { ...room(size, floor), guest: 3 }
        const name = ['guest', region, size, floor].join('/')
        for (let host = 0; host < size; host++) {
          const visit = terraceWalk(plan, region, [size, host], 'review', 3)
          assert.ok(visit, name)
          inspect(visit, plan, name)
          for (const t of [0, visit.duration]) {
            const [guest] = visit.sample(t)
            assert.ok(dist(guest.position, plan.lift) < 1e-6, name)
            assert.equal(guest.sit, 0, 'nobody sits down in the lift')
          }
        }
        const clip = choreography(plan, 'porch', size, 0, region)
        assert.equal(clip.kind, 'porch')
        assert.equal(clip.sample(clip.duration).ride, 1)
        assert.equal(clip.sample(clip.duration - 2.7).ride, 0)
      }
  assert.equal(terraceWalk(room(4, 0), 'kyoto', [4, 0], 'review'), undefined, 'no visitor was expected')
})

test('only observed, lasting exchanges go outside, and rarely', () => {
  const talks = terraceTalks()
  const plan = room(4, 0)
  const where = { plan, region: 'kyoto', ids: [0, 1], open: true }
  const message = (id, from, to, now) => talks.note({ id, from, to }, now)
  assert.equal(message(1, 'a', 'b', 0), false)
  assert.equal(message(1, 'a', 'b', 10), false, 'a repeated receipt is still one message')
  assert.equal(message(2, 'a', 'b', 20), false)
  assert.equal(message(3, 'a', 'b', 30), false)
  assert.equal(message(4, 'a', 'b', 40), false, 'one person sending is not a conversation')
  assert.equal(message(5, 'b', 'a', 50), true)
  assert.equal(talks.place({ kind: 'visit', from: 'a', to: 'b' }, { ...where, now: 60 }), 'visit')
  assert.equal(talks.place({ kind: 'patio', from: 'a', to: 'b' }, { ...where, now: 60, open: false }), 'visit')
  assert.equal(talks.place({ kind: 'patio', from: 'a', to: 'b' }, { ...where, now: 60 }), 'patio')
  assert.equal(message(6, 'b', 'a', 70), false, 'the count starts again after a visit')
  const review = { kind: 'review', from: 'a', to: 'c' }
  assert.equal(talks.place(review, { ...where, now: 80 }), 'review', 'the next one stays at the table')
  assert.equal(talks.place(review, { ...where, now: 80, invited: true }), 'porch')
  assert.equal(talks.place(review, { ...where, now: 700000 }), 'porch')
  assert.equal(talks.place(review, { ...where, now: 2e6, region: 'nowhere' }), 'review')
  assert.equal(talks.place({ kind: 'brief', from: 'a', to: 'c' }, { ...where, now: 3e6 }), 'brief')
  assert.equal(message(7, 'a', 'b', 4e6), false, 'an old conversation has gone quiet')
})

test('the scene ends when either person leaves, finishes or needs a decision', () => {
  const people = [{ id: 'a', type: 'write' }, { id: 'b', type: 'idle' }]
  const scene = { from: 'a', to: 'b' }
  assert.equal(finished(scene, people), false)
  for (const type of ['end', 'stale', 'waiting'])
    assert.equal(finished(scene, [people[0], { id: 'b', type }]), true)
  assert.equal(finished(scene, [people[0]]), true)
})

test('every region offers a place to look from, and gives way to someone already there', () => {
  for (const region of regions)
    for (const floor of [0, 1]) {
      const plan = room(4, floor)
      const places = terracePlaces(plan, region)
      assert.equal(places.length, 2, region)
      assert.ok(seatTitle(region, floor))
      const first = freePlace(places, [], region, floor)
      const sitter = { position: [places[first].x, places[first].z] }
      assert.equal(freePlace(places, [sitter], region, floor), 1 - first)
      assert.equal(freePlace(places, [sitter], region, floor, first), 1 - first, 'people come first')
      assert.equal(freePlace(places, [], region, floor, 1 - first), 1 - first, 'nobody is moved for a better view')
      const everyone = places.map(({ x, z }) => ({ position: [x, z] }))
      assert.equal(freePlace(places, everyone, region, floor), -1)
      for (const place of places) {
        const { at, az, el, distance } = seatView(place)
        // Working back from the target has to land on the viewer's own eyes.
        const eye = [
          at[0] + Math.sin(az) * Math.cos(el) * distance,
          at[1] + Math.sin(el) * distance,
          at[2] + Math.cos(az) * Math.cos(el) * distance,
        ]
        for (const [i, v] of [place.x, place.floor + place.eye, place.z].entries())
          assert.ok(Math.abs(eye[i] - v) < 1e-9, region)
        assert.ok(nearPlace(places, place.x, place.z))
      }
      assert.ok(!nearPlace(places, ...plan.seats[0]), 'a desk is never mistaken for a seat outside')
    }
  assert.deepEqual(terracePlaces({ headquarters: true }, 'kyoto'), [])
})
