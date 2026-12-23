import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from '../public/three.js'
import { walkingCat } from '../public/cat-rig.js'
import { sleepingCat } from '../public/marmalade.js'
import { floorPlan } from '../public/blocking.js'
import { seated } from '../public/live-motion.js'
import { catVisit } from '../public/cat-trip.js'
import { deskRhythm, passingGlance } from '../public/desk-rhythm.js'
import { gardenBays } from '../public/garden-bays.js'
import { railMartin } from '../public/rail-martin.js'
import { windowSounds } from '../public/window-sounds.js'

const plan = floorPlan({
  width: 12.8,
  depth: 10.4,
  stations: [
    [-2, 1],
    [2, -2],
    [-3, -2],
    [1, 2],
  ],
})
test('activity beats win over ambient gestures, and a pending decision suppresses both', () => {
  const states = ['working', 'working', 'waiting', 'dependency']
  const actors = plan.seats.map((s, i) => seated(s, states[i], 3, i, false, false))
  deskRhythm(plan, actors, states, 3, ['test', 'read', 'test', 'github'])
  assert.equal(actors[0].console, 1)
  assert.equal(actors[0].type, 0)
  assert.ok(actors.every((p) => !p.habit))
  assert.equal(actors[2].attention, 1)
  assert.equal(actors[2].console, undefined)
  assert.equal(actors[3].document, undefined)
  const busy = plan.seats.map((s, i) => seated(s, 'idle', 3, i, false, false))
  deskRhythm(
    plan,
    busy,
    states.map(() => 'idle'),
    3,
  )
  assert.equal(busy[0].habit, 'drink')
  assert.equal(busy.filter((x) => x.habit).length, 1)
})
test('a glance needs a real, nearby occupied seat', () => {
  const walker = { walk: 1, position: [0, 0], yaw: 0 }
  const reader = { sit: 1, position: [0.45, 0.8] }
  passingGlance([walker, reader], [1, null])
  assert.equal(walker.passing, undefined)
  passingGlance([walker, reader], [1, 1])
  assert.ok(walker.passing > 0 && reader.passing < 0)
})
test('the cat takes a reversible, planted detour only to an accessible occupied desk', () => {
  assert.equal(catVisit(plan, []), undefined)
  const visit = catVisit(plan, [0, 0, 1])
  const cat = walkingCat(sleepingCat().body)
  const pad = cat.root.getObjectByName('Fore L 8')
  assert.equal(visit.index, 2)
  const first = visit.sample(0),
    last = visit.sample(visit.end)
  assert.ok(Math.hypot(first.x - last.x, first.z - last.z) < 0.0001)
  let watching = false,
    stretching = false
  for (let t = 0; t < visit.end; t += 0.08) {
    const pose = visit.sample(t)
    assert.ok(Number.isFinite(pose.x + pose.y + pose.z))
    watching ||= pose.watch > 0.95
    stretching ||= pose.stretch > 0.95
    if (pose.stretch > 0) {
      cat.pose(pose)
      const foot = pad.getWorldPosition(new Vector3())
      const target = pose.paws[1]
      assert.ok(Math.hypot(foot.x - target.x, foot.z - target.z) < 1e-6)
    }
  }
  assert.ok(watching && stretching)
  assert.equal(catVisit({ ...plan, blocks: [{ x: -3, z: -2, w: 6, d: 6 }] }, [0, 0, 1]), undefined)
})
test('the rail visitor leaves and respects weather and reduced motion', () => {
  const group = new Group()
  const tick = railMartin(group, plan)
  const bird = group.getObjectByName('Terrace martin')
  tick(17, true)
  assert.ok(bird.visible)
  const y = bird.position.y
  tick(17.61, true)
  assert.ok(bird.position.y > y)
  tick(17, false)
  assert.equal(bird.visible, false)
  tick(38, true)
  assert.equal(bird.visible, false)
})
test('a terrace bird tracks movement independently and keeps its grip until the hop', () => {
  const group = new Group()
  const tick = railMartin(group, plan)
  const feet = group.getObjectByName('Martin feet')
  const head = group.getObjectByName('Martin gaze')
  const at = (t) => {
    tick(t - 1, true)
    return feet.localToWorld(new Vector3(0.018, -0.057, 0.008))
  }
  const start = at(16.85)
  assert.equal(head.rotation.y, 0)
  assert.ok(at(17.37).distanceTo(start) < 1e-6)
  assert.ok(head.rotation.y > 0.6)
  assert.ok(at(18.58).y > start.y + 0.08)
  const landing = at(19.12)
  assert.ok(landing.x > start.x + 0.09)
  assert.ok(landing.distanceTo(at(19.91)) < 1e-6)
  assert.ok(head.rotation.x > 0.4)
  assert.ok(at(16.85).distanceTo(start) < 1e-6)
})
test('the external bays adapt to depth without taking up any walking space', () => {
  const profile = (region, depth, headquarters = false) => {
    const parts = []
    gardenBays({ region, depth, headquarters }, (shape, c, u, y, inset, w, h, d) => {
      assert.ok(inset <= 0.01 && u > 0 && u < depth && Number.isFinite(y + w + d + h))
      parts.push(shape)
    })
    return parts
  }
  for (const r of ['cascadia', 'socal', 'atlantic'])
    assert.ok(profile(r, 12.6).length > profile(r, 7.6).length)
  assert.ok(profile('socal', 9).includes('tile'))
  assert.ok(profile('atlantic', 9).includes('lamp'))
  assert.ok(profile('cascadia', 9, true).includes('arch'))
})
test('voice attenuates both channels without changing the chosen volumes or starting audio', () => {
  let open = 0,
    air,
    music
  const ctx = { resume: async () => {}, close: async () => {} }
  const sounds = windowSounds(
    () => {},
    () => {
      open++
      return ctx
    },
    () => ({ level: (n) => (air = n) }),
    () => ({ play: (_, n) => (music = n), level: (n) => (music = n), stop() {} }),
  )
  sounds.duck(true)
  assert.equal(open, 0)
  const weather = { region: 'socal' }
  sounds.toggle(weather)
  sounds.select('auto', weather)
  sounds.setVolume(40)
  assert.equal(air, 18)
  assert.equal(music, 0.45 * sounds.musicVolume)
  sounds.duck(false)
  assert.equal(air, 40)
  assert.equal(music, 62)
  sounds.close()
})
