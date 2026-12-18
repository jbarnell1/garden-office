import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from '../public/three.js'
import { floorPlan } from '../public/blocking.js'
import { choreography } from '../public/architect.js'
import { outdoors } from '../public/garden.js'
import { floorRise } from '../public/hillside.js'
import { createPerson } from '../public/characters.js'
import { sleepingCat } from '../public/marmalade.js'
import { seated } from '../public/live-motion.js'
import { windowPose } from '../public/window-actors.js'

test('the same flock clears the roof and stays in the landscape through a lift ride', () => {
  const { scene, update } = outdoors(floorPlan(), 'Spring', 'cascadia')
  const bird = scene.getObjectByName('Martins over the lake')
  const camera = new PerspectiveCamera()
  const fly = (time, level, weather = true, quiet = false, air = {}, dusk = 0) => {
    update(time, dusk, weather, 720, 0.49, 0.5, quiet, level === null ? null : { camera, level }, air)
    return bird.visible
  }
  const p = bird.geometry.attributes.position
  assert.ok(fly(4, null))
  assert.ok(bird.material.stencilWrite)
  assert.ok(fly(4, 0))
  assert.equal(bird.material.stencilWrite, false)
  assert.ok(p.getY(0) > 3.4)
  assert.ok(p.array.every(Number.isFinite))
  assert.ok(bird.geometry.index.array.every((i) => i < p.count))
  const first = p.array.slice()
  assert.ok(fly(4, 1.25))
  assert.equal(bird.position.y, -floorRise(1.25))
  assert.deepEqual(p.array, first)
  fly(5, 0)
  assert.ok(p.getX(0) > first[0])
  fly(35, 0)
  const x = p.getX(0)
  fly(36, 0)
  assert.ok(p.getX(0) < x)
  assert.ok(!fly(18, 0))
  assert.ok(!fly(4, 0, false))
  assert.ok(!fly(4, 0, true, true))
  assert.ok(!fly(4, 0, true, false, { rain: true }))
  assert.ok(!fly(4, 0, true, false, { snow: true }))
  assert.ok(!fly(4, 0, true, false, {}, 0.9))
  fly(4, 0)
  assert.deepEqual(p.array, first)
})

test('both head rigs face a partner at the right height and dip toward the review notes', () => {
  const cast = [createPerson(), createPerson(1)]
  const measure = (clip, age) => {
    const time = clip.chapters[2] + age
    const { actors } = clip.sample(time)
    const heads = cast.map(({ root, pose }, i) => {
      const actor = actors[i]
      pose({ ...actor, time })
      root.position.set(actor.position[0], 0, actor.position[1])
      root.rotation.y = actor.yaw
      root.updateMatrixWorld(true)
      return root.getObjectByName('Head')
    })
    const pos = heads.map((h) => h.getWorldPosition(new Vector3()))
    return heads.map((h, i) => h.getWorldDirection(new Vector3()).angleTo(pos[1 - i].clone().sub(pos[i])))
  }
  const visit = choreography(floorPlan(), 'visit')
  const review = choreography(floorPlan(), 'review')
  for (const scene of [visit, review]) {
    const facing = measure(scene, 3.4)
    assert.ok(facing.every((angle) => angle < 0.16))
    const reply = scene.sample(scene.chapters[2] + 1.16).actors
    assert.equal(reply[1].contact.smile, 1)
    assert.equal(reply[0].contact.smile, 0)
    assert.deepEqual(measure(scene, 3.4), facing)
  }
  assert.ok(measure(review, 2.24).every((angle) => angle > 0.28))
  const actors = visit.sample(visit.chapters[2] + 0.67).actors
  assert.ok(actors[0].contact.pitch > 0.25 && actors[1].contact.pitch < -0.25)
})

test('the reader lowers the field guide and the cat answers the blink on its own beat', () => {
  const clip = choreography(floorPlan(), 'read')
  const cat = sleepingCat()
  const person = createPerson()
  function frame(age, still = false) {
    const time = clip.chapters[2] + age
    const actor = clip.sample(time).actors[0]
    person.pose({ ...actor, time, still })
    cat.update(time, actor.reading, still, actor.glance, actor.tail, time, actor.catReply)
    return {
      peek: cat.muzzle.children[2].morphTargetInfluences[0],
      smile: person.root.getObjectByName('Smile').morphTargetInfluences[1],
      blink: person.root.getObjectByName('Lids').morphTargetInfluences[0],
      page: person.root.getObjectByName('Field guide').position.y,
    }
  }
  const hello = frame(1.57)
  assert.equal(hello.blink, 1)
  assert.equal(hello.smile, 1)
  assert.ok(hello.peek > 0.8)
  assert.ok(hello.page < frame(0.7).page - 0.08)
  assert.equal(frame(2.15).peek, 0)
  assert.deepEqual(frame(1.57), hello)
  const quiet = frame(1.57, true)
  assert.equal(quiet.smile + quiet.blink + quiet.peek, 0)
})

test('working hands settle without leaving the keys, including in building miniatures', () => {
  const pose = seated([0, 0], 'working', 18, 0, false, false)
  assert.equal(pose.settle, 1)
  assert.equal(windowPose({ type: 'write' }, 0, 18, false, false).settle, 1)
  assert.equal(seated([0, 0], 'working', 18, 0, false, true).settle, 0)
  for (const state of ['waiting', 'dependency', 'stale', 'idle'])
    assert.equal(seated([0, 0], state, 18, 0, false, false).settle, 0)
  const person = createPerson()
  const hands = person.root.children.filter((m) => m.name === 'Hand')
  person.pose({ ...pose, time: 18 })
  assert.ok(hands.every((h) => h.morphTargetInfluences.every((v) => v === 0)))
  const rest = hands.map((h) => h.position.clone())
  const pelvis = person.root.getObjectByName('Pelvis')
  const x = pelvis.position.x
  person.pose({ ...pose, time: 18, settle: 0 })
  assert.ok(x > pelvis.position.x)
  assert.deepEqual(
    hands.map((h) => h.position),
    rest,
  )
})
