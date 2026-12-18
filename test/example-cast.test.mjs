import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exampleLooks, changeCostume } from '../public/example-cast.js'
import { dressedLook, faceOf, outfit, faces, swatches } from '../public/wardrobe.js'
import { buildOffice } from '../public/work.js'
import { postcards, readPostcard, postcardLink } from '../public/postcards.js'

test('wardrobe swaps only faces, keeping an individual sweater at each desk', () => {
  const room = buildOffice('canopy').floors[0]
  const first = changeCostume({}, room, 1, dressedLook(1, 'Sage'))
  const {
    floors: [second],
  } = buildOffice('canopy', first)
  const next = changeCostume(first, second, 0, dressedLook(1, 'Mulberry'))
  const {
    floors: [changed],
  } = buildOffice('canopy', next)
  assert.deepEqual(changed.people, room.people)
  assert.deepEqual(changed.plan.looks.slice(0, 2), [dressedLook(1, 'Mulberry'), dressedLook(0, 'Sage')])
  const reset = changeCostume(next, changed, 0)
  assert.deepEqual(reset, first)
  const { plan, light } = readPostcard(postcards[0].link)
  assert.equal(postcardLink({ ...plan, ...next }, light), postcardLink(plan, light))
})

test('a moved example cast fits each floor and a requested look always wins', () => {
  let seed = 1391
  const roll = (n) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n
  let settings = { costumes: { 1: null, 2: '8', 3: false, 5: 900 } }
  for (let turn = 0; turn < 500; turn++) {
    const count = 2 + roll(5)
    const base = roll(2) * count
    const index = roll(count)
    const looks = exampleLooks(base, count, settings.costumes)
    const choice = roll(faces * swatches.length)
    settings = changeCostume(settings, { base, plan: { looks } }, index, choice)
    const next = exampleLooks(base, count, settings.costumes)
    assert.equal(new Set(next.map(faceOf)).size, count)
    assert.equal(next[index], choice)
    next.forEach((look, i) => {
      if (i !== index) assert.equal(outfit(look), outfit(looks[i]))
    })
  }
})

test('legacy browser costumes preserve their original six faces and colors through a wardrobe expansion', () => {
  for (let n = 0; n < 42; n++) {
    const [look] = exampleLooks(0, 1, { 1: n })
    assert.equal(faceOf(look), n % 6)
    assert.equal(outfit(look), swatches[Math.floor(n / 6)])
  }
})
