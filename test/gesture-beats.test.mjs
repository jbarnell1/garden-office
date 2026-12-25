import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from '../public/three.js'
import { floorPlan } from '../public/blocking.js'
import { choreography } from '../public/architect.js'
import { createPerson } from '../public/characters.js'
import { backgroundDesks, liveMotion, seated } from '../public/live-motion.js'
import { createAmbience } from '../public/ambience.js'
import { sleepingCat } from '../public/marmalade.js'

const team = ['a', 'b', 'c'].map((id) => ({ id, type: 'write', at: 1000 }))
const event = (from = 'a', to = 'b', received = 1000) => ({ from, to, received, expires: received + 9500 })
const plan = floorPlan({
  stations: [
    [-2, 1],
    [2, -2],
    [0, 1],
  ],
})
function desks(wall, events, people = team) {
  const poses = people.map((p, i) => seated(plan.seats[i], p?.type, wall / 1000, i, false, false))
  liveMotion().animate(plan, 0, people, poses, wall / 1000, events, wall)
  return poses
}

test('a replay leaves uninvolved workers on their own clock and keeps waiting gestures visible', () => {
  const states = ['working', 'waiting', 'read']
  for (const kind of ['coffee', 'lift', 'read', 'returnLift', 'marmalade']) {
    const scene = choreography(plan, kind, 0, 1)
    const frame = scene.sample(0.2)
    const first = structuredClone(frame.actors[0])
    backgroundDesks(frame, states, 6, false)
    assert.equal(frame.actors[1].wave, 1)
    assert.equal(frame.actors[1].type, 0)
    assert.equal(frame.actors[2].type, 0)
    if (kind === 'marmalade') assert.equal(frame.actors[0].ponder, 1)
    else assert.deepEqual(frame.actors[0], first)
    backgroundDesks(frame, states, 6, true)
    assert.equal(frame.actors[1].attention, 1)
    assert.equal(frame.actors[0].ponder ?? 0, 0)
  }
})

test('a sender opens one palm before a receipt, and overlapping exchanges stay paired', () => {
  const [sender, early] = desks(1600, [event()])
  assert.equal(sender.wave, 0)
  assert.equal(sender.offer, 1)
  assert.ok(sender.glint > 0)
  assert.equal(early.nod, undefined)
  assert.equal(early.glint, undefined)
  const [a, b, c] = desks(2440, [event(), event('b', 'c', 1100)])
  assert.equal(a.glint, undefined)
  assert.equal(b.offer, -1)
  assert.ok(b.glint < 0 && c.glint < 0 && c.nod > 0.95)
  assert.equal(b.nod, undefined)
  assert.ok(desks(2440, [event('d', 'b')])[1].nod > 0)
  for (const wall of [900, 4100, 12000])
    assert.ok(desks(wall, [event()]).every((p) => !p.glint && !p.nod && !p.offer))
})

test('approval requests keep the high hand and stale or replaced occupants inherit no receipt', () => {
  const people = [{ ...team[0], type: 'waiting' }, { ...team[1], type: 'stale' }, team[2]]
  const [a, b] = desks(2200, [event()], people)
  assert.equal(a.wave, 1)
  assert.equal(a.attention, 1)
  assert.ok(!a.offer && !a.glint && !b.nod && !b.glint)
  const replacement = desks(2200, [event()], [team[0], { ...team[1], id: 'new' }, team[2]])
  assert.ok(!replacement[1].glint && !replacement[1].nod)
  assert.ok(desks(2200, []).every((p) => !p.glint))
})

test('the desk reflection shares the lamp draw, resets between frames and never plays in quiet mode', () => {
  const room = new Group()
  const { update } = createAmbience(room, plan)
  const lamp = room.getObjectByName('Amber lamp pools')
  const values = lamp.material.uniforms.glints.value
  const actors = desks(2100, [event()])
  update({ actors })
  assert.equal(lamp.visible, true)
  assert.ok(values[0] > 0 && values[1] > 0 && values[2] === 0)
  update({ actors, quiet: true })
  assert.equal(lamp.visible, false)
  assert.ok(values.every((x) => x === 0))
  update({ actors })
  update({ dusk: 1 })
  assert.equal(lamp.visible, true)
  assert.ok(values.every((x) => x === 0))
})

function place(actor, pose, time) {
  actor.pose({ ...pose, time })
  actor.root.rotation.y = pose.yaw
  actor.root.position.set(pose.position[0], 0, pose.position[1])
  actor.root.updateMatrixWorld(true)
}
function geometry(mesh, visit) {
  const v = new Vector3()
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
    visit(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld))
}

test('the folded note rests on both palms during a delivery, including a guest from the lift', () => {
  const plan = floorPlan({ guest: 4 })
  const actor = createPerson(1)
  for (const who of [0, plan.seats.length]) {
    const clip = choreography(plan, 'deliver', who, 1)
    const meet = clip.chapters[2] + 1.18
    const frame = clip.sample(meet)
    const { card } = frame
    assert.equal(card.scale, 1)
    for (const index of clip.ids) {
      const p = frame.actors[index]
      assert.equal(p.handoff.weight, 1)
      assert.equal(p.wave, 0)
      place(actor, p, meet)
      const hand = actor.root.children.filter((m) => m.name === 'Hand')[p.handoff.side > 0 ? 1 : 0]
      let surface = -Infinity
      geometry(hand, (v) => {
        if (Math.abs(v.x - card.x) < 0.116 && Math.abs(v.z - card.z) < 0.078) surface = Math.max(surface, v.y)
      })
      assert.ok(Math.abs(card.y - 0.0045 - surface) < 0.002)
    }
    assert.equal(clip.sample(meet + 2).card, undefined)
    assert.deepEqual(clip.sample(meet), frame)
    const brief = choreography(plan, 'brief', who, 1)
    assert.equal(brief.sample(brief.chapters[2] + 1.18).card, undefined)
  }
})

test('typing alternates contacts with the keys while keeping sleeves above the worktop', () => {
  for (const model of [0, 1]) {
    const actor = createPerson(model)
    let low = Infinity,
      high = -Infinity
    const sleeves = actor.root.children.filter((p) => p.name === 'Sleeve')
    const hand = actor.root.getObjectByName('Hand')
    for (let i = 0; i < 60; i++) {
      const type = Math.min(1, i / 24)
      actor.pose({ sit: 1, type, time: i / 30 })
      actor.root.updateMatrixWorld(true)
      for (const sleeve of sleeves)
        geometry(sleeve, (v) => {
          if (v.z >= 0.3) assert.ok(v.y >= 0.74)
        })
      if (type < 1) continue
      let contact = Infinity
      geometry(hand, (v) => {
        if (v.z >= 0.455 && v.z <= 0.585 && Math.abs(v.x) <= 0.193) contact = Math.min(contact, v.y)
      })
      low = Math.min(low, contact)
      high = Math.max(high, contact)
    }
    assert.ok(low >= 0.756 && low <= 0.759 && high > 0.766 && high < 0.776)
    actor.pose()
    const [index, middle, grip, point, hanging] = hand.morphTargetInfluences
    assert.deepEqual([index, middle, grip, point], [0, 0, 0, 0])
    assert.equal(hanging, 1)
  }
})

test('a glance leads the mouse hand, which clears the worktop and rests on the shell before returning', () => {
  const pose = (t, state = 'write', quiet = false) => seated([0, 0], state, t, 0, false, quiet)
  assert.ok(pose(9.4).glance > 0)
  assert.equal(pose(9.4).mouse, 0)
  assert.equal(pose(11).glance, 0)
  assert.equal(pose(11).mouse, 1)
  assert.equal(pose(13.6).mouse, 0)
  for (const state of ['read', 'waiting', 'dependency', 'idle', 'stale'])
    assert.equal(pose(11, state).mouse, 0)
  assert.equal(pose(11, 'write', true).mouse, 0)
  for (const model of [0, 1]) {
    const actor = createPerson(model)
    const hand = actor.root.getObjectByName('Hand')
    const sleeves = actor.root.children.filter((m) => m.name === 'Sleeve')
    for (let i = 0; i <= 144; i++) {
      const time = 9 + i / 30
      const frame = pose(time)
      actor.pose({ ...frame, time })
      actor.root.updateMatrixWorld(true)
      for (const sleeve of sleeves)
        geometry(sleeve, (v) => {
          if (v.z >= 0.3) assert.ok(v.y >= 0.74)
        })
      let contact = Infinity
      geometry(hand, (v) => {
        if (Math.hypot((v.x + 0.302) / 0.035, (v.z - 0.52) / 0.056) < 0.68) contact = Math.min(contact, v.y)
      })
      assert.ok(contact > 0.774)
      if (frame.mouse === 1) assert.ok(contact <= 0.779)
    }
  }
})

test('the mug stays on the counter before and after one sip, with a clear reach over its edge', () => {
  const room = floorPlan()
  const clip = choreography(room, 'coffee')
  const actor = createPerson(0)
  const cup = actor.root.getObjectByName('Coffee')
  const pieces = actor.root.children.filter((p) => ['Coffee', 'Hand', 'Sleeve'].includes(p.name))
  const [x, z] = room.cafe
  let sips = 0,
    up = false
  for (let n = -8; n <= 125; n++) {
    const t = clip.chapters[2] + n / 30
    const pose = clip.sample(t).actors[0]
    place(actor, pose, t)
    if (pose.brew.sip === 1 && !up) sips++
    up = pose.brew.sip === 1
    if (!pose.brew.lift) {
      const center = cup.getWorldPosition(new Vector3())
      assert.ok(center.distanceTo(new Vector3(x + 0.269, 0.964, z + 0.212)) < 1e-6)
    }
    for (const mesh of pieces)
      geometry(mesh, (v) => {
        if (v.x < x + 0.325 && Math.abs(v.z - z) < 1.2) assert.ok(v.y > 0.90999)
      })
  }
  assert.equal(sips, 1)
})

test('the reader glances down before the cat curls its tail, with no lingering motion after rewind', () => {
  const clip = choreography(floorPlan(), 'read')
  const farewell = clip.chapters[3]
  const actor = (t) => clip.sample(farewell + t).actors[0]
  assert.ok(actor(-0.63).glance > actor(-0.63).tail)
  assert.ok(actor(0.36).tail > actor(0.36).glance)
  const cat = sleepingCat()
  function pose(t, quiet = false) {
    const p = actor(t)
    cat.update(t + 5, p.reading, quiet, p.glance, p.tail)
    cat.root.updateMatrixWorld(true)
    return cat.root.children.map((m) => [...m.matrixWorld.elements])
  }
  const awake = pose(-0.41)
  assert.notDeepEqual(awake, pose(0.62))
  assert.deepEqual(awake, pose(-0.41))
  assert.deepEqual(pose(-0.41, true), pose(1, true))
})
