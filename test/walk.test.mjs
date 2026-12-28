import assert from 'node:assert/strict'
import test from 'node:test'
import { surveyGround, bodyRadius } from '../public/walk-ground.js'
import { walkSession } from '../public/walk-session.js'
import { walkPace } from '../public/walk-pace.js'
import { angle, comfort, lens, walkPrefs } from '../public/contracts-walk.js'
import { stick } from '../public/walk-pad.js'
import { displayPrefs } from '../public/display.js'
import { afterCaller, facing, nextCaller } from '../public/walk-focus.js'
import { matching } from '../public/walk-list.js'
import { sips, walkMoments } from '../public/walk-moment.js'
import { liftRide, rideTime } from '../public/walk-ride.js'
import { gardenGround } from '../public/garden-ground.js'
import { jettyPlan } from '../public/garden-jetty.js'
import { bend, stairs, stride } from '../public/garden-walk.js'
import { boneOf, digits, handForm, skin } from '../public/hand-form.js'
import {
  besidePerson, edgeArrow, eyeHeight, face, followRoute, groundAhead, look, lookLimit, settle, strideAhead, visitorAt, walkStep,
} from '../public/walk-rules.js'

const still = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
// Twelve triangles of a solid box, facing out.
function box(x0, y0, z0, x1, y1, z1) {
  const p = []
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d)
  quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0])
  quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1])
  quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])
  quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0])
  quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0])
  quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1])
  return { position: p, matrix: still }
}
const area = { x0: -4, z0: -4, x1: 4, z1: 4 }
const slab = box(-3, -0.1, -3, 3, 0, 3)
const survey = (...parts) => surveyGround(area, [slab, ...parts])
const forward = { forward: 1, side: 0 }

test('the ground comes from what is drawn', () => {
  const desk = box(-0.6, 0.7, -0.4, 0.6, 0.76, 0.4)
  const pane = box(1.99, 0, -2, 2, 2.4, 2)
  const lamp = box(-2, 1.9, -2, -1.6, 2.1, -1.6)
  const rug = box(-3, 0, 1, -1, 0.02, 2.5)
  const field = survey(desk, pane, lamp, rug)
  assert.equal(field.open(0, 0), false)
  assert.equal(field.open(0, 0.4 + bodyRadius - 0.06), false)
  assert.equal(field.open(0, 0.4 + bodyRadius + 0.08), true)
  // Glass thinner than a cell still stops you, from both sides.
  for (const x of [1.85, 2.15]) assert.equal(field.open(x, 0), false)
  assert.equal(field.open(-1.8, -1.8), true, 'a hanging lamp is above your head')
  assert.ok(Math.abs(field.height(-2, 2) - 0.02) < 1e-6, 'a rug is part of the floor')
  // Nobody can stand past the edge.
  assert.equal(field.open(3.2, 0), false)
  assert.equal(field.open(3 - bodyRadius / 2, 0), false)
})

test('a change elsewhere in the room leaves a visitor where they are', () => {
  const field = survey(box(-0.6, 0, -0.4, 0.6, 0.76, 0.4))
  // Off the grid and mid-stride, in the open and right beside the desk.
  for (const [x, z] of [[1.713, 1.287], [0.013, 0.4 + bodyRadius + 0.012]]) {
    const v = { x, z, vx: 0.9, vz: 0.2 }
    assert.equal(settle(v, field), true)
    assert.deepEqual(v, { x, z, vx: 0.9, vz: 0.2 })
  }
  // Somewhere a desk has just arrived, they are moved clear of it.
  const under = { x: 0.1, z: 0.1, vx: 0.9, vz: 0 }
  assert.equal(settle(under, field), true)
  assert.ok(field.stands(under.x, under.z))
  assert.equal(under.vx, 0)
})

test('steps join floors, water and tall drops do not', () => {
  const wide = { x0: -4, z0: -4, x1: 8, z1: 4 }
  const lower = box(3, -0.25, -3, 7, -0.15, 3)
  const field = surveyGround(wide, [slab, lower])
  field.reach(0, 0)
  assert.equal(field.open(5, 0), true)
  assert.ok(field.route([0, 0], [5, 0]))
  const deep = surveyGround(wide, [slab, box(3, -0.6, -3, 7, -0.5, 3)])
  deep.reach(0, 0)
  assert.equal(deep.open(5, 0), false)
  const pond = surveyGround(area, [slab, { ...box(-1, 0.01, -1, 1, 0.03, 1), water: true }])
  assert.equal(pond.open(0, 0), false)
})

test('a scaled or mirrored part blocks where it is drawn', () => {
  const unit = box(-0.5, 0, -0.5, 0.5, 1, 0.5).position
  const at = (sx, x) => ({ position: unit, matrix: [sx, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] })
  const field = survey(at(1, -2), at(-1, 2))
  for (const x of [-2, 2]) assert.equal(field.open(x, 0), false)
  assert.equal(field.open(0, 0), true)
  // A mirrored floor still faces up.
  const floor = surveyGround(area, [{ position: slab.position, matrix: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }])
  assert.equal(floor.open(0, 0), true)
})

test('walls stop you, slide you along and survive a long pause', () => {
  const field = survey(box(-3, 0, 0.9, 3, 2.4, 1))
  const v = visitorAt(field, 0, -1, 0)
  for (let i = 0; i < 240; i++) walkStep(v, forward, 1 / 60, field)
  assert.ok(v.z < 0.9 - bodyRadius + 0.06 && v.z > 0.5, 'stopped at the wall, at ' + v.z)
  v.yaw = 0.8
  const x = v.x
  for (let i = 0; i < 60; i++) walkStep(v, forward, 1 / 60, field)
  assert.ok(v.x > x + 0.6, 'slid along it')
  assert.ok(v.z < 0.9)
  // One frame that lasted ten seconds.
  const late = visitorAt(field, 0, 0.3, 0)
  late.vz = 3.3
  walkStep(late, { ...forward, fast: true }, 10, field)
  assert.ok(late.z < 0.9)
})

test('nobody is ever left inside something', () => {
  const field = survey(box(-1, 0, -1, 1, 1, 1))
  const inside = visitorAt(field, 0.2, 0, 0)
  assert.ok(field.open(inside.x, inside.z))
  const v = { x: 0, z: 0.1, y: eyeHeight, yaw: 0, pitch: 0, vx: 0, vz: 0 }
  assert.equal(settle(v, field), true)
  assert.ok(field.open(v.x, v.z))
  assert.equal(visitorAt(survey(box(-4, 0, -4, 4, 1, 4)), 0, 0), undefined, 'no ground at all is an answer')
})

test('people have right of way', () => {
  const field = survey()
  const v = visitorAt(field, 0, 0, 0)
  const person = [0, 0.2]
  for (let i = 0; i < 90; i++) walkStep(v, { forward: 0, side: 0 }, 1 / 60, field, [person])
  assert.ok(Math.hypot(v.x - person[0], v.z - person[1]) > 0.44, "eased aside")
  assert.deepEqual(person, [0, 0.2])
  for (let i = 0; i < 60; i++) walkStep(v, { forward: -1, side: 0 }, 1 / 60, field, [person])
  assert.ok(v.z < -0.8, 'and free to walk away')
})

test('looking stays level and a route arrives', () => {
  const field = survey(box(-2, 0, -0.1, 2, 2, 0.1))
  const v = visitorAt(field, 0, -1, 0)
  look(v, 0, -99999)
  assert.equal(v.pitch, lookLimit)
  look(v, 100, 0)
  assert.ok(v.yaw < 0, 'the mouse moves right and so does the view')
  const route = field.route([v.x, v.z], [0, 1])
  for (let i = 0; i < 900 && route.length; i++) {
    const next = followRoute(v, route, field)
    if (!next) break
    walkStep(v, next, 1 / 60, field)
  }
  assert.ok(Math.hypot(v.x, v.z - 1) < 0.2, 'went round the wall')
  while (face(v, [v.x + 2, v.y, v.z], 1 / 60)) continue
  assert.ok(Math.abs(v.yaw - Math.PI / 2) < 0.01)
  assert.deepEqual(groundAhead(field, { x: 0, y: 1.5, z: 1 }, [0, 0.1, 1]), undefined)
  const spot = groundAhead(field, { x: 0, y: 1.5, z: 1 }, [0, -0.83, 0.55])
  assert.ok(spot && Math.abs(spot[1] - 2) < 0.1)
})

test('you stand beside a desk, not on it', () => {
  // The desk is in front of the chair, the way an agent faces.
  const field = survey(box(-0.8, 0.7, 0.35, 0.8, 0.76, 1))
  const spot = besidePerson(field, [0, 0], 0)
  assert.ok(field.open(spot.x, spot.z))
  const away = Math.hypot(spot.x, spot.z)
  assert.ok(away > 0.8 && away < 2.3, String(away))
})

test('an arrow points only at what is out of view', () => {
  const v = { x: 0, z: 0, yaw: 0 }
  assert.equal(edgeArrow(v, 0.2, 3), undefined)
  // Looking along +z, +x is on the left.
  assert.equal(edgeArrow(v, 3, 0).side, 'left')
  assert.equal(edgeArrow(v, -3, 0).side, 'right')
})

test('one state owns the camera and keys', () => {
  const seen = []
  const s = walkSession((mode) => seen.push(mode))
  assert.equal(s.send('pause'), false)
  s.send('enter')
  assert.equal(s.send('busy'), false, 'nothing opens in mid-air')
  s.send('arrived')
  s.send('busy')
  assert.equal(s.send('pause'), false, 'a conversation is not a pause')
  s.send('free')
  s.send('pause')
  s.send('leave')
  assert.equal(s.send('enter'), false)
  s.send('left')
  assert.equal(s.active, false)
  assert.deepEqual(seen, ['arriving', 'walking', 'busy', 'walking', 'paused', 'leaving', 'outside'])
})

test('detail drops for a slow computer and not for one stall', () => {
  const pace = walkPace()
  const run = (ms, n) => Array.from({ length: n }, () => pace.feed(ms)).filter(Boolean).length
  run(16.7, 400)
  pace.feed(900)
  assert.equal(pace.level, 0)
  assert.equal(run(30, 40), 1)
  assert.equal(pace.level, 1)
  run(30, 80)
  assert.equal(pace.level, 3)
  assert.equal(pace.struggling, false)
  assert.equal(run(30, 120), 1, 'says so once')
  assert.equal(pace.struggling, true)
  run(17, 40)
  assert.equal(pace.struggling, false)
})

test('one thing at a time can be used', () => {
  const v = { x: 0, y: eyeHeight, z: 0, yaw: 0, pitch: 0 }
  const maya = { index: 2, x: 0.2, y: 1.2, z: 2 }
  const say = (hit) => (hit.index === 2 ? { title: 'Talk to Maya' } : hit.action === 'coffee' ? { title: 'Coffee' } : hit.seat ? { title: 'Sit' } : undefined)
  assert.equal(facing(v, undefined, [maya], say).title, 'Talk to Maya')
  assert.equal(facing(v, { action: 'coffee' }, [maya], say).title, 'Coffee', 'what the eye rests on wins')
  assert.equal(facing(v, { action: 'wall' }, [maya], say).index, 2)
  assert.equal(facing(v, undefined, [{ ...maya, z: 4 }], say), undefined, 'too far')
  assert.equal(facing(v, undefined, [{ ...maya, x: 3, z: 0.2 }], say), undefined, 'off to the side')
  assert.equal(facing({ ...v, pitch: -0.4 }, undefined, [], say, [{ id: 'sofa', x: 0, y: 0.5, z: 1.6 }]).seat, 'sofa')
  assert.equal(facing(v, { index: 9 }, [], say), undefined, 'an unknown seat offers nothing')
})

test('callers keep their order and point the right way', () => {
  assert.equal(afterCaller([], 'a'), undefined)
  assert.equal(afterCaller(['a', 'b'], undefined), 'a')
  assert.equal(afterCaller(['a', 'b'], 'a'), 'b')
  assert.equal(afterCaller(['a', 'b'], 'b'), 'a')
  assert.equal(afterCaller(['b'], 'gone'), 'b')
  const row = (id, level, x) => ({ id, level, x, z: 0 })
  const v = { x: 0, z: 0 }
  assert.equal(nextCaller(v, [row('far', 0, 5), row('near', 0, 1), row('up', 1)], 0).id, 'near')
  assert.equal(nextCaller(v, [row('top', 4), row('up', 2)], 1).id, 'up')
  assert.equal(nextCaller(v, [], 0), undefined)
})

test('the list finds people by any word shown', () => {
  const rows = [{ title: 'Finch', detail: 'Floor 2 · Editing' }, { title: 'Sofa and cat' }]
  assert.equal(matching(rows, '').length, 2)
  assert.equal(matching(rows, ' FLOOR edit ')[0].title, 'Finch')
  assert.equal(matching(rows, 'cat')[0].title, 'Sofa and cat')
  assert.equal(matching(rows, 'nobody').length, 0)
  const floors = [{ title: 'Ivy', detail: 'Floor 10' }, { title: 'Floor 10' }, { title: 'Floor 1' }]
  assert.equal(matching(floors, 'floor 1')[0].title, 'Floor 1')
  assert.equal(matching(floors, 'Floor 10')[0].title, 'Floor 10')
})

test('a hand is one closed skin that follows its bones', () => {
  const form = handForm(0.003)
  const edges = new Map()
  for (let i = 0; i < form.index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = form.index[i + k], b = form.index[i + ((k + 1) % 3)]
      assert.ok(a < form.count && b < form.count)
      const key = a < b ? a + '/' + b : b + '/' + a
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
    }
  assert.equal([...edges.values()].filter(Boolean).length, 0, 'no holes')
  for (let n = 0; n < form.count; n++) {
    const sum = form.skinWeight.subarray(n * 4, n * 4 + 4).reduce((a, b) => a + b)
    assert.ok(Math.abs(sum - 1) < 1e-4)
    assert.ok(Math.abs(skin(...form.position.subarray(n * 3, n * 3 + 3))) < 0.001)
  }
  // The tip of each finger belongs to its last bone and to no other finger.
  digits.forEach(({ joints }, digit) => {
    let best = 0, near = Infinity
    for (let n = 0; n < form.count; n++) {
      const d = Math.hypot(...joints[3].map((v, i) => v - form.position[n * 3 + i]))
      if (d < near) [best, near] = [n, d]
    }
    assert.equal(form.skinIndex[best * 4], boneOf(digit, 2))
    assert.ok(form.skinWeight[best * 4] > 0.95)
  })
})

test('coffee, a seat and the cat start, finish and leave nothing behind', () => {
  const m = walkMoments(() => true)
  const run = (seconds) => { for (let t = 0; t < seconds; t += 0.05) m.step(0.05) }
  assert.equal(m.hands(), undefined)
  assert.equal(m.sip(), false, 'nothing to drink yet')
  m.pour()
  run(1)
  for (let i = 0; i < sips; i++) {
    assert.equal(m.sip(), true)
    assert.equal(m.sip(), false, 'one sip at a time')
    run(2)
  }
  assert.equal(m.left, 0)
  assert.equal(m.sip(), false, 'an empty cup')
  m.putDown()
  run(1)
  assert.equal(m.hands(), undefined)
  const from = { x: 1, y: 1.56, z: 2, yaw: 3, pitch: -0.4 }
  const seat = { id: 'sofa', x: 1.5, z: 1.2, eye: 1.17, yaw: 0 }
  assert.equal(m.sit(seat, from), true)
  assert.equal(m.sit(seat, from), false)
  run(1)
  assert.equal(m.eyes().y, 1.17)
  assert.equal(m.seat, 'sofa')
  m.stand()
  assert.equal(m.seat, undefined)
  run(1)
  assert.deepEqual(m.eyes(), { x: 1, y: 1.56, z: 2 })
  assert.equal(m.resting, false)
  m.pet()
  run(2)
  assert.ok(m.lean() > 0.9)
  run(3)
  assert.equal(m.petting, false)
  assert.equal(m.lean(), 0)
  const still = walkMoments(() => false)
  still.sit(seat, from)
  still.step(0.016)
  assert.equal(still.eyes().y, 1.17, 'reduced motion arrives at once')
})

test('the front steps lead from the terrace to the shore, and no further', () => {
  const d = 6, w = 6.3, sea = -4.65
  // A lane that falls away to the west, with one tree beside it.
  const terrain = (x) => -2.57 - Math.max(0, bend(stairs * stride) - 2.5 - x) * 1.6
  const tree = [-8, d + 9.2, 0.5]
  const garden = gardenGround({ d, w, first: 1, sea, terrain, solids: [tree], jetty: jettyPlan({ d, sea, height: terrain }) })
  const deck = box(-6, -0.3, -4, 2, -0.153, d + 0.25)
  const { area: { x0, z1 } } = garden
  const field = surveyGround({ x0, z0: -5, x1: 3, z1 }, [deck], garden.height)
  field.reach(0, 0)
  const shore = garden.shore()
  assert.ok(shore && field.open(...shore))
  assert.ok(field.height(...shore) > sea + 0.2 && field.height(...shore) < sea + 0.4, 'just above the water')
  const v = visitorAt(field, 0, 3, 0)
  const route = field.route([v.x, v.z], shore)
  assert.ok(route, 'a way down')
  let lowest = Infinity
  for (let i = 0; i < 60 * 40; i++) {
    const going = followRoute(v, route, field)
    if (!going) break
    walkStep(v, going, 1 / 60, field)
    lowest = Math.min(lowest, v.y)
    assert.ok(field.open(v.x, v.z))
  }
  assert.ok(Math.hypot(v.x - shore[0], v.z - shore[1]) < 0.15)
  assert.ok(lowest < -2.5)
  // Into the water, over the rail and through the tree are not ways on.
  for (const side of [-1.2, 1.2]) assert.equal(field.open(shore[0], shore[1] + side), false)
  for (let x = shore[0] - 0.8; x > x0; x -= 0.1) assert.equal(field.open(x, shore[1]), false)
  assert.equal(field.open(tree[0], tree[1]), false)
  const t = 2, a = Math.atan(0.38 * t)
  assert.equal(field.line([bend(t), d + t], [bend(t) + 1.4 * Math.cos(a), d + t + 1.4 * Math.sin(a)]), false)
})

test('a lift ride changes floors only behind shut doors', () => {
  const start = { x: 4.6, z: 1.1 }
  const ride = liftRide({ from: 0, to: 9, start, dock: [6.9, 0.41] })
  assert.deepEqual([ride.pose().x, ride.pose().z], [start.x, start.z])
  let last = ride.pose(), waited = 0, changed = false
  for (let i = 0; i < 60 * 30 && !ride.done; i++) {
    ride.step(1 / 60)
    const pose = ride.pose()
    assert.ok(Math.hypot(pose.x - last.x, pose.z - last.z) < 0.08, 'no jump')
    assert.ok(pose.level >= last.level && pose.level - last.level < 0.05)
    if (pose.level !== last.level) assert.ok(pose.doors > 0.99)
    if (ride.phase === 'changing') {
      assert.equal(pose.doors, 1)
      assert.equal(pose.level, 0)
      if (++waited === 40) {
        ride.ready([7.4, 0.41], [6.1, 0.41])
        changed = true
      }
    }
    last = pose
  }
  assert.ok(changed && ride.done)
  assert.equal(last.level, 9)
  assert.equal(last.doors, 0)
  assert.ok(Math.abs(last.x - 6.1) < 1e-6)
  assert.ok(rideTime(1) < rideTime(9) && rideTime(40) <= 7)
})

test('comfort choices are checked, and less motion hops until told otherwise', () => {
  assert.deepEqual(walkPrefs({ view: 999, hop: 'yes', steps: true, hands: -1, where: [1, 2] }), { steps: true })
  assert.deepEqual(walkPrefs([]), {})
  assert.equal(comfort(undefined, true).hop, false)
  assert.equal(comfort(undefined, false).hop, true)
  assert.equal(comfort({ hop: false }, false).hop, false)
  const chosen = { walk: { view: 72, keep: true, hands: 0xf1bb94 } }
  assert.deepEqual(displayPrefs(chosen), chosen)
  assert.deepEqual(displayPrefs({ walk: { view: 'wide' } }), {})
  assert.equal(lens(angle.usual, 16 / 9), angle.usual)
  assert.ok(lens(angle.usual, 0.46) > 80 && lens(angle.usual, 0.46) <= 86)
})

test('a stick at rest does nothing and a full push is a full push', () => {
  assert.deepEqual(stick(0.1, -0.09), [0, 0])
  assert.ok(Math.abs(Math.hypot(...stick(0.7, 0.72)) - 1) < 1e-9)
  assert.ok(stick(0.3, 0)[0] < 0.25)
})

test('a hop lands where a walk would have, and never through a wall', () => {
  const field = survey(box(-3, 0, 1, 3, 2, 1.1))
  const v = visitorAt(field, 0, -1)
  const clear = strideAhead(v, forward, field, [])
  assert.ok(clear.z > 0.3 && clear.z < 1 - bodyRadius + 0.05)
  assert.equal(v.z, visitorAt(field, 0, -1).z)
  const wall = visitorAt(field, 0, 0.8)
  assert.equal(strideAhead(wall, forward, field, []), undefined)
})

test('a room that grows around the sofa takes the visitor with it', () => {
  const moments = walkMoments(() => false)
  const sofa = { id: 'sofa', x: 2, z: 1, eye: 1.17, yaw: 0, y: 0.5 }
  moments.sit(sofa, { x: 1, y: 1.6, z: 1, yaw: 0, pitch: 0 })
  moments.step(1)
  moments.keepSeat({ ...sofa, x: 3.5 }, (x, z) => [x, z + 0.1])
  assert.equal(moments.seat, 'sofa')
  assert.equal(moments.eyes().x, 3.5)
  moments.stand()
  moments.step(1)
  const feet = moments.eyes()
  assert.ok(Math.abs(feet.x - 2.5) < 1e-9 && Math.abs(feet.z - 1.1) < 1e-9, 'and the way up is clear too')
})

test('a palm stays a lighter shade of the same skin in every tone', async () => {
  const { paint } = await import('../public/hand-rig.js')
  const { skinTones } = await import('../public/skin-tones.js')
  // One point on the back of the hand and one on the palm, away from any joint.
  const form = { position: [0, 1, 0, 0, -1, 0], normal: [0, 1, 0, 0, -1, 0], crease: [0, 0, 0, 0, 0, 0], count: 2 }
  for (const tone of skinTones) {
    const colors = []
    paint(colors, form, tone)
    const [back, palm] = [0, 3].map((i) => 0.2126 * colors[i] + 0.7152 * colors[i + 1] + 0.0722 * colors[i + 2])
    const ratio = palm / back
    assert(ratio >= 1 && ratio < 2.8, tone.toString(16) + ' palm is ' + ratio.toFixed(2) + ' times as light')
  }
})
