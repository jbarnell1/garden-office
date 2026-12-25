import test from 'node:test'
import assert from 'node:assert/strict'
import { placeTags, receipt } from '../public/nametags.js'

const signal = {
  from: 'a',
  to: 'b',
  a: { name: 'Ivy', level: 0 },
  b: { name: 'Elias', level: 1 },
  kind: 'brief',
  source: 'Teammate started',
  across: true,
  expires: 100,
}

test('teammate captions are directional, temporary and specific to each participant', () => {
  assert.equal(receipt('a', [signal], 99), 'Teammate · Elias · F2')
  assert.equal(receipt('b', [signal], 99), 'Lead · Ivy · F1')
  assert.equal(receipt('c', [signal], 99), '')
  assert.equal(receipt('b', [signal], 100), '')
  const reply = { ...signal, kind: 'visit', source: 'A reply', across: false }
  assert.equal(receipt('a', [reply], 0), 'Reply → Elias')
  assert.equal(receipt('b', [reply], 0), 'Reply ← Ivy')
})

test('completion names the teammate even when both start and finish came between polls', () => {
  const end = { ...signal, source: 'Teammate finished', kind: 'deliver', across: false }
  assert.equal(receipt('a', [end], 0), 'Finished → Elias')
  assert.equal(receipt('b', [end], 0), 'Ivy finished')
  const quick = { ...end, a: undefined, b: undefined, finishedBetweenPolls: 'Ivy' }
  assert.equal(receipt('b', [quick], 0), 'Ivy finished')
  assert.equal(receipt('a', [quick], 0), '')
})

const tag = (index, left, top, extra = {}) => ({
  index,
  left,
  top,
  opacity: 1,
  w: 72,
  h: 26,
  priority: 0,
  ...extra,
})
const bounds = { width: 320, top: 56, bottom: 310 }

test('requests keep the natural anchor when there is space for only one name', () => {
  const rows = [tag(0, 160, 84, { w: 164 }), tag(1, 160, 84, { priority: 4 })]
  assert.deepEqual([...placeTags(rows, bounds)], [[1, { x: 124, y: 58, w: 72, h: 26 }]])
})

test('do not leave interactive captions at the controls or after a person fades out', () => {
  const rows = [
    tag(0, 20, 32),
    tag(1, 82, 315),
    tag(2, -4, 170),
    tag(3, 155, 147, { opacity: 0 }),
    tag(4, 319, 190),
  ]
  assert.deepEqual([...placeTags(rows, bounds)], [[4, { x: 242, y: 164, w: 72, h: 26 }]])
})

test('a label moves clear of the face behind it when two people line up', () => {
  const rows = [tag(0, 160, 140), tag(1, 160, 176)]
  const { x, w } = placeTags(rows, bounds).get(1)
  assert.ok(x + w <= 142 || x >= 178)
})

test('a front worker keeps a short leader when the back row lines up on a phone', () => {
  const rows = [[107, 217], [151, 226], [192, 196], [156, 192], [289, 202]].map(([x, y], i) =>
    tag(i, x, y, { w: 38, h: 21 }),
  )
  const layout = placeTags(rows, { ...bounds, width: 390 })
  assert.equal(layout.size, rows.length)
  const front = layout.get(1)
  assert.ok(front.x >= 169 && front.y >= 232 && front.y < 242)
  assert.ok(layout.get(3).y + 21 <= 192)
})

test('fit six mixed names and handoffs as people approach one another', () => {
  for (const width of [320, 390, 940]) {
    for (let step = 0; step <= 12; step++) {
      const rows = Array.from({ length: 6 }, (_, i) =>
        tag(
          i,
          width / 2 + (i - 2.5) * step * 3,
          260 + (i % 2) * 12,
          i < 2 ? { priority: 1, w: 132, h: 40 } : {},
        ),
      )
      const boxes = [...placeTags(rows, { ...bounds, width }).values()]
      assert.equal(boxes.length, 6)
      for (const [i, a] of boxes.entries()) {
        assert.ok(a.x >= 6 && a.x + a.w <= width - 6 && a.y >= bounds.top && a.y + a.h <= bounds.bottom)
        for (const b of boxes.slice(0, i))
          assert.ok(
            a.x + a.w + 5 <= b.x || b.x + b.w + 5 <= a.x || a.y + a.h + 5 <= b.y || b.y + b.h + 5 <= a.y,
          )
      }
    }
  }
})
