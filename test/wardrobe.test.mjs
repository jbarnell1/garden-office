import test from 'node:test'
import assert from 'node:assert/strict'
import { createPerson } from '../public/characters.js'
import { names } from '../public/core.js'
import { dressedLook, faces, faceOf, glassesOf, namedLook, outfit, swatches } from '../public/wardrobe.js'
import { roster, dress } from '../public/roster.js'
import { buildOffice } from '../public/work.js'
import { filterPrefs } from '../lib/preferences.mjs'

test('changing sweaters preserves skin, geometry and the original vertex shading on every rig', () => {
  for (let face = 0; face < faces; face++) {
    const actor = createPerson(face)
    const parts = []
    actor.root.traverse((o) => {
      if (o.geometry?.attributes.color) {
        const { color } = o.geometry.attributes
        parts.push({ o, color, original: color.array.slice() })
      }
    })
    const changing = parts.filter(({ o }) => o.geometry.userData.yarn)
    assert.deepEqual(changing.map(({ o }) => o.name).sort(), ['Knit pullover', 'Sleeve', 'Sleeve'])
    for (const { name } of swatches.slice(1)) {
      const look = dressedLook(face, name)
      assert.equal(faceOf(look), face)
      assert.equal(outfit(look).name, name)
      actor.wear(look)
      actor.pose({ walk: 1, time: 1, opacity: 0.7 })
      for (const { o, color, original } of parts) {
        assert.equal(o.geometry.attributes.color, color)
        const panels = o.geometry.userData.yarn
        if (!panels) assert.deepEqual(color.array, original)
        else {
          assert.notDeepEqual(color.array, original)
          const painted = new Set(panels.flatMap(({ offset, shade }) => shade.map((_, i) => offset + i)))
          for (let i = 0; i < color.count; i++)
            if (!painted.has(i)) assert.equal(color.getX(i), original[i * 3])
        }
      }
    }
    actor.wear(face)
    for (const { color, original } of parts) assert.deepEqual(color.array, original)
  }
})

test('outfits follow a worker across desks without changing a shared face', () => {
  const now = Date.now()
  const pref = (knit) => ({ name: 'Ash', role: 'Review', sprite: 0, knit })
  const prefs = filterPrefs({
    studio: { cast: { codex1: pref('Sage'), codex2: pref('Bluebell'), claude1: pref('invalid') } },
  })
  assert.equal(prefs.studio.cast.claude1.knit, undefined)
  const rows = roster(
    ['a', 'b'].map((session, i) => ({ session, at: now + i, host: 'codex', type: 'start' })),
    prefs,
    now + 3,
  )
  const create = (pins, previous) => dress(buildOffice('test', { pins }, rows, now + 3), previous)
  const first = create({ 1: 'a', 2: 'b' })
  const looks = first.floors[0].plan.looks
  assert.deepEqual(looks.map(faceOf), [0, 0])
  assert.deepEqual(
    looks.map((l) => outfit(l).name),
    ['Sage', 'Bluebell'],
  )
  const moved = create({ 1: 'b', 2: 'a' }, first)
  assert.deepEqual(moved.floors[0].plan.looks, [looks[1], looks[0]])
  rows.find((p) => p.id === 'a').knit = undefined
  const reset = create({ 1: 'b', 2: 'a' }, moved)
  assert.deepEqual(reset.floors[0].plan.looks, [looks[1], faceOf(looks[0])])
})

test('new portraits follow the existing cast without renumbering faces or losing props', () => {
  for (const [name, face] of [
    ['Maya', 0],
    ['Rowan', 13],
    ['Leila', 14],
    ['Ravi', 15],
  ]) {
    assert.equal(namedLook(name), face)
    const look = dressedLook(face, 'Lagoon')
    assert.equal(createPerson(look).root.name, name)
    assert.equal(Boolean(glassesOf(look)), name === 'Ravi')
  }
})

test('new characters keep the same identity in the window, portrait, preferences and seated rig', () => {
  const names = new Set()
  for (let sprite = 0; sprite < faces; sprite++) {
    const p = { name: 'Builder', role: 'Review', sprite, knit: 'Sage' }
    const saved = filterPrefs({ studio: { cast: { codex1: p } } })
    assert.deepEqual(saved.studio.cast.codex1, p)
    const look = dressedLook(sprite, p.knit)
    const actor = createPerson(look)
    const small = createPerson(look, { miniature: true })
    let vertices = 0
    small.root.traverse((o) => {
      if (o.isMesh) vertices += o.geometry.attributes.position.count
    })
    assert.ok(vertices <= 7500)
    assert.equal(actor.root.name, small.root.name)
    names.add(actor.root.name)
    for (const rig of [actor, small]) {
      rig.pose({ walk: 1, time: 1.4 })
      rig.root.traverse((o) => {
        if (o.geometry) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
      })
    }
  }
  assert.equal(names.size, faces)
})

test('people who arrive together can be told apart', () => {
  const looks = names.map(namedLook)
  assert.equal(new Set(looks).size, names.length)
  for (let i = 0; i < looks.length; i++) {
    const office = Array.from({ length: 6 }, (_, j) => faceOf(looks[(i + j) % looks.length]))
    assert.ok(new Set(office).size >= 5, names[i])
  }
  assert.equal(new Set(looks.map(faceOf)).size, faces)
})
