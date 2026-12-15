import { test } from 'node:test'
import assert from 'node:assert/strict'
import { floorPlan, sequence, clear, dist } from '../public/blocking.js'
import { createPerson } from '../public/characters.js'
import { Vector3 } from '../public/three.js'
import { readingNook, draftingTable } from '../public/nook.js'
import { growInside, outdoors } from '../public/garden.js'
const scenes = ['visit', 'review', 'coffee']
const programs = (floor) => (floor ? [...scenes, 'board'] : scenes)
test('every enabled footprint has a clear aisle for each story', () => {
  let total = 0
  for (let w = 0; w <= 12; w++)
    for (let d = 0; d <= 7; d++)
      for (let s = -3; s <= 3; s++)
        for (const garden of [true, false])
          for (const glass of [true, false])
            for (const floor of [0, 1]) {
              const layout = {
                width: (45 + w) / 5,
                depth: (36 + d) / 5,
                deskShift: (s * 14) / 100,
                garden,
                glass,
                floor,
              }
              const p = floorPlan(layout)
              for (const kind of programs(floor)) {
                const { routes } = sequence(p, kind)
                for (const r of routes.filter(Boolean)) {
                  for (let i = 1; i < r.points.length; i++) {
                    assert.ok(clear(r.points[i - 1], r.points[i], p.blocks))
                  }
                  assert.deepEqual(r.at(r.length), r.dest)
                }
                total++
              }
            }
  assert.equal(total, 20384)
})
test('people leave their chairs, navigate continuously and return to unchanged workstations', () => {
  for (const floor of [0, 1])
    for (const kind of programs(floor)) {
      const p = floorPlan({ floor })
      const original = structuredClone(p)
      const story = sequence(p, kind)
      const start = story.sample(0),
        end = story.sample(story.duration)
      let prev = start
      const walking = new Set()
      for (let t = 1 / 30; t < story.duration; t += 1 / 30) {
        const frame = story.sample(t)
        frame.actors.forEach((a, i) => {
          const b = prev.actors[i]
          assert.ok(dist(a.position, b.position) < 0.05)
          const angle = a.yaw - b.yaw
          assert.ok(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.48)
          assert.ok(a.sit >= 0 && a.sit <= 1)
          if (a.walk > 0.9) walking.add(i)
        })
        assert.ok(dist(...frame.actors.map((a) => a.position)) > 0.55)
        prev = frame
      }
      assert.equal(walking.size, ['review', 'board'].includes(kind) ? 2 : 1)
      for (const frame of [start, end])
        frame.actors.forEach((person, i) => {
          assert.equal(person.type, 1)
          assert.equal(person.sit, 1)
          assert.deepEqual(person.position, p.seats[i])
          assert.deepEqual(person.chair, p.seats[i])
        })
      assert.deepEqual(p, original)
    }
})
test('review has two seated speakers taking turns, coffee has one drinker', () => {
  const p = floorPlan()
  const review = sequence(p, 'review')
  const first = review.sample(review.chapters[2] + 1),
    last = review.sample(review.chapters[2] + 4)
  assert.deepEqual(
    first.actors.map((a) => [a.sit, a.talk, a.listen]),
    [
      [1, 1, 0],
      [1, 0, 1],
    ],
  )
  assert.deepEqual(
    last.actors.map((a) => [a.sit, a.talk, a.listen]),
    [
      [1, 0, 1],
      [1, 1, 0],
    ],
  )
  const coffee = sequence(p, 'coffee')
  const [a, b] = coffee.sample(coffee.chapters[2] + 2).actors
  assert.equal(a.coffee, 1)
  assert.equal(b.type, 1)
})
test('character transforms stay finite at every scene transition', () => {
  for (const floor of [0, 1]) {
    const pair = [createPerson(2 * floor), createPerson(2 * floor + 1)]
    for (const kind of programs(floor)) {
      const story = sequence(floorPlan({ floor }), kind)
      for (const t of story.chapters.flatMap((n) => [n, n + 0.5, n + 1.75])) {
        story.sample(t).actors.forEach((pose, i) => {
          const actor = pair[i]
          actor.pose(pose)
          actor.root.updateMatrixWorld(true)
          actor.root.traverse((obj) => assert.ok(obj.matrixWorld.elements.every(Number.isFinite)))
        })
      }
    }
  }
})
test('seasonal geometry renders finite positions with a separate winter landscape', () => {
  const counts = []
  for (const season of ['Spring', 'Summer', 'Autumn', 'Winter']) {
    const garden = outdoors(floorPlan(), season)
    garden.update(1, 0, true)
    let n = 0
    garden.scene.traverse((obj) => {
      if (!obj.geometry) return
      const p = obj.geometry.getAttribute('position')
      assert.ok(p.array.every(Number.isFinite))
      n += p.count
      if (obj.isPoints) assert.equal(obj.visible, season !== 'Summer')
    })
    counts.push(n)
  }
  assert.notEqual(counts[2], counts[3])
})
test('knit hem stays anchored above moving thighs during a full stride', () => {
  for (const index of [0, 1, 2, 3]) {
    const actor = createPerson(index)
    const torso = actor.root.getObjectByName('Knit pullover')
    const hem = torso.geometry.attributes.position
    const local = new Vector3()
    const vertices = []
    for (let i = 0; i < hem.count; i++) if (hem.getY(i) < 0.022) vertices.push(i)
    assert.ok(vertices.length >= 72)
    for (let step = 0; step < 24; step++) {
      actor.pose({ walk: 1, stride: (step * Math.PI) / 12, time: step / 24 })
      actor.root.updateMatrixWorld()
      for (const i of vertices) {
        local.fromBufferAttribute(hem, i).applyMatrix4(torso.matrix)
        assert.ok(local.y > 0.04 && local.y < 0.056)
      }
    }
  }
})
test('window seat, canopy and loft drafting furniture have finite geometry', () => {
  for (const floor of [0, 1]) {
    const plan = floorPlan({ floor })
    const garden = growInside(plan)
    assert.equal(Boolean(garden.getObjectByName('Citrus canopy')), floor === 0)
    const nook = readingNook(plan)
    nook.update(1)
    assert.ok(nook.root.getObjectByName('Marmalade'))
    for (const group of [garden, nook.root, draftingTable(plan.bed)])
      group.traverse((mesh) => {
        if (mesh.geometry) assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
      })
  }
})
test('loft design huddle brings both people to separate marks by the pinboard', () => {
  const plan = floorPlan({ floor: 1, glass: false, width: 10.8, depth: 8.2, deskShift: 0.14 })
  const story = sequence(plan, 'board')
  const { actors } = story.sample(story.chapters[2] + 1)
  assert.deepEqual(
    actors.map((a) => a.position),
    plan.board,
  )
  assert.deepEqual(
    actors.map((a) => [a.sit, a.talk, a.listen]),
    [
      [0, 1, 0],
      [0, 0, 1],
    ],
  )
})
