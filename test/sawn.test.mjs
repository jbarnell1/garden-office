import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../public/three.js'
import { sawn } from '../public/sawn.js'

const span = (values) => Math.max(...values) - Math.min(...values)

test('the grain runs along a board however it is fixed', () => {
  const turned = new T.Matrix4().makeRotationFromEuler(new T.Euler(0.7, -1.1, 0.4)).setPosition(3, -2, 5)
  for (const [w, h, d] of [[2, 0.1, 0.2], [0.1, 2, 0.2], [0.2, 0.1, 2]])
    for (const matrix of [new T.Matrix4(), turned]) {
      const places = sawn(new T.BoxGeometry(w, h, d).applyMatrix4(matrix))
      assert.equal(places.length, 24)
      assert.ok(Math.abs(span(places.map(([along]) => along)) - 2) < 0.02, `${w} ${h} ${d}`)
      assert.ok(places.flat().every(Number.isFinite))
    }
})

test('the grain of a bent rail follows the bend', () => {
  const curve = new T.CatmullRomCurve3([[0, 0, 0], [1, 0, 0.6], [2, 0, 0]].map((p) => new T.Vector3(...p)))
  const places = sawn(new T.TubeGeometry(curve, 12, 0.05, 6, false))
  assert.ok(Math.abs(span(places.map(([along]) => along)) - curve.getLength()) < 1e-3)
  assert.ok(Math.abs(span(places.map(([, across]) => across)) - 0.1 * Math.PI) < 1e-6)
})
