import test from 'node:test'
import assert from 'node:assert/strict'
import { groundField, bodyRadius } from '../public/walk-ground.js'
import { gardenGround } from '../public/garden-ground.js'
import { bend, stairs, stride } from '../public/garden-walk.js'
import { visitorAt, walkStep } from '../public/walk-rules.js'

// The front steps on a plain slope: the tightest curve anyone walks.
const hill = gardenGround({ d: 6, w: 6, first: 0, sea: -4, terrain: () => -2.57, solids: [] })
const { area } = hill
const w = Math.floor((area.x1 - area.x0) / 0.05), h = Math.floor((area.z1 - area.z0) / 0.05)
const floor = new Float32Array(w * h), wall = new Uint8Array(w * h)
for (let i = 0; i < w * h; i++) {
  floor[i] = hill.height(area.x0 + ((i % w) + 0.5) * 0.05, area.z0 + (Math.floor(i / w) + 0.5) * 0.05)
  wall[i] = Number.isNaN(floor[i]) ? 1 : 0
}
const field = groundField({ x0: area.x0, z0: area.z0, w, h, floor, wall })

test('nobody is held by the front steps, up or down, drifting into either rail', () => {
  let seed = 3
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let k = 0; k < 120; k++) {
    const down = k % 2 === 0, start = down ? 0.3 : 4.9, drift = random() - 0.5
    const v = visitorAt(field, bend(start) + (random() - 0.5) * 0.5, 6 + start)
    let still = 0, i = 0
    for (; i < 600; i++) {
      const t = v.z - 6
      if (down ? t > 4.9 : t < 0.25) break
      const aim = Math.max(0, t + (down ? 0.7 : -0.7))
      if (i % 25 === 0) v.yaw = Math.atan2(bend(aim) - v.x, 6 + aim - v.z) + drift
      const { x, z } = v
      walkStep(v, { forward: 1, side: 0 }, 1 / 60, field)
      if (i > 20 && Math.hypot(v.x - x, v.z - z) < 0.003) still++
    }
    assert.ok(i < 600, 'trip ' + k + ' finished')
    assert.ok(still < 12, 'trip ' + k + ' kept moving')
  }
})

test('each tread is level from rail to rail, fanned the way it is drawn', () => {
  for (const step of [2, 8, 14]) {
    const t = (step + 0.5) * stride, lean = Math.atan(0.38 * t)
    const across = [-0.5, -0.25, 0, 0.25, 0.5].map((a) => hill.height(bend(t) + a * Math.cos(lean), 6 + t + a * Math.sin(lean)))
    assert.equal(new Set(across.map((y) => y.toFixed(3))).size, 1, 'step ' + step + ': ' + across)
  }
  assert.ok(stairs * stride > 5)
})

test('a slanted wall leads on, a flat one stops, and neither is entered', () => {
  const n = 120, flat = new Float32Array(n * n), slant = new Uint8Array(n * n)
  // Solid beyond a line at about 30 degrees, drawn in square cells.
  for (let i = 0; i < n * n; i++) if (Math.floor(i / n) > 70 + (i % n) * 0.58) slant[i] = 1
  const room = groundField({ x0: 0, z0: 0, w: n, h: n, floor: flat, wall: slant })
  const gap = (v) => (70 * 0.05 + 0.05 + v.x * 0.58 - v.z) / Math.hypot(1, 0.58)
  const v = visitorAt(room, 1, 3.4)
  let slowest = Infinity
  for (let i = 0; i < 90; i++) {
    const { x, z } = v
    walkStep(v, { forward: 1, side: 0 }, 1 / 60, room)
    if (i > 30) slowest = Math.min(slowest, Math.hypot(v.x - x, v.z - z) * 60)
    assert.ok(gap(v) > bodyRadius - 0.05, 'kept out of the wall at ' + gap(v))
  }
  assert.ok(slowest > 0.7, 'never slower than ' + slowest)
  // Square on, a person stops and stays put.
  const square = visitorAt(room, v.x, v.z, Math.atan2(-0.58, 1))
  for (let i = 0; i < 60; i++) walkStep(square, { forward: 1, side: 0 }, 1 / 60, room)
  const { x, z } = square
  for (let i = 0; i < 60; i++) walkStep(square, { forward: 1, side: 0 }, 1 / 60, room)
  assert.ok(Math.hypot(square.x - x, square.z - z) < 0.05, 'no creeping')
})
