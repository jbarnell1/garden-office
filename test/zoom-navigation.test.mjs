import assert from 'node:assert/strict'
import test from 'node:test'
import { zoomAim, zoomBoundary, wheelScale } from '../public/zoom-navigation.js'
import { buildOffice } from '../public/work.js'
import { buildAtelier } from '../public/atelier.js'

test('a focal point stays under the cursor through successive zooms and returns to its starting pan', () => {
  const start = [0.23, -0.11]
  const point = { x: 710, y: 130 }
  const zoomed = zoomAim(start, 1.4, point, 860, 600)
  assert.ok(zoomed[0] > start[0] && zoomed[1] > start[1])
  const back = zoomAim(zoomed, 1 / 1.4, point, 860, 600)
  back.forEach((v, i) => assert.ok(Math.abs(v - start[i]) < 1e-6))
  assert.equal(zoomAim(start, 1, point, 860, 600), start)
  assert.equal(zoomAim(start, 2, undefined, 860, 600), start)
})

test('wheel units, momentum, reversed gestures and changing targets', () => {
  assert.equal(wheelScale({ deltaMode: 1, deltaY: 3 }, 800), wheelScale({ deltaY: 48 }, 800))
  assert.ok(wheelScale({ deltaMode: 2, deltaY: -2 }, 800) < 1.7)
  const gate = zoomBoundary()
  assert.equal(gate.intent(0, 1.07, 0.12, 10), false)
  assert.equal(gate.intent(1, 1.07, 0.12, 20), false)
  assert.equal(gate.intent(1, 1.07, 0.12, 300), false)
  assert.equal(gate.intent(1, 1.07, 0.12, 310), true)
  gate.crossed(1.07, 310)
  assert.equal(gate.settling(1.03, 450), true)
  assert.equal(gate.settling(0.97, 490), false)
  assert.equal(gate.settling(1.03, 510), false)
  gate.crossed(0.94, 510)
  assert.equal(gate.settling(0.98, 950), false)
})

test('the rail planting changes color in place, without adding a draw call or leaving snow in spring', () => {
  for (const coast of ['cascadia', 'socal', 'atlantic']) {
    const shell = buildAtelier(buildOffice('rail', { veranda: true }).floors[0].plan, coast)
    const meshes = shell.root.children.filter((n) => n.geometry?.attributes?.color)
    const count = meshes.length
    shell.planting('Autumn')
    const changed = meshes.filter((n) => n.geometry.attributes.color.version)
    // Solid planting and the thin leaves that let the sun through.
    assert.equal(changed.length, 2)
    const planted = changed.map((mesh) => mesh.geometry.attributes.color)
    const autumn = planted.map((colors) => colors.array.slice())
    shell.planting('Winter')
    planted.forEach((colors, n) => assert.ok(colors.array.some((v, i) => v !== autumn[n][i])))
    shell.planting('Spring')
    const spring = planted.map((colors) => colors.array.slice())
    shell.planting('Dormant')
    planted.forEach((colors, n) => assert.ok(colors.array.some((v, i) => v !== spring[n][i])))
    shell.planting('Summer')
    planted.forEach((colors, n) => assert.deepEqual(colors.array, spring[n]))
    assert.equal(shell.root.children.filter((n) => n.geometry?.attributes?.color).length, count)
  }
})
