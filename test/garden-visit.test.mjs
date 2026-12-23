import test from 'node:test'
import assert from 'node:assert/strict'
import { courtyard } from '../public/courtyard.js'
import { bridgePath } from '../public/kyoto-garden.js'
import { rockerPose } from '../public/bamboo-rocker.js'
import { koiPath } from '../public/courtyard-life.js'
import { shore, waterLevel } from '../public/garden-water.js'

const plan = { width: 12.8, depth: 10.4, floor: 0 }
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' close to ' + y)

test('crossing clears the water and meets both engawa landings', () => {
  for (const [t, x] of [
    [-1, -0.51],
    [1, -0.83],
  ]) {
    const [u, y, z] = bridgePath(t)
    near(u, x)
    near(y, 0.213)
    near(z, t * 0.82)
  }
  const [x, y, z] = bridgePath(0)
  assert.ok(shore('kyoto', x, z) < 0.8)
  assert.ok(y > waterLevel + 0.17)
})

test('the rocker drains at the surface and the splash follows the moving spout', () => {
  const { root, pose } = courtyard(plan, 'kyoto')
  const joint = root.getObjectByName('Bamboo rocker')
  const water = root.getObjectByName('Garden water').material.uniforms
  const stream = joint.geometry.attributes.position
  const rest = stream.array.slice()
  pose(7.73, 0.66, { season: 'Autumn', sky: 'rain' })
  const drop = rockerPose(7.73)
  assert.ok(drop.flow > 0 && drop.impact > 0)
  assert.equal(joint.rotation.x, drop.angle)
  assert.deepEqual(water.splash.value.toArray(), [drop.x, drop.z, drop.impact])
  assert.ok(water.weather.value.x > 0 && water.weather.value.z > 0)
  assert.equal(water.weather.value.y, 1)
  assert.ok(stream.array.every(Number.isFinite))
  assert.notDeepEqual(stream.array, rest)
  pose(0, 0, { season: 'Winter', sky: 'snow' })
  assert.deepEqual(stream.array, rest)
  assert.deepEqual(water.weather.value.toArray(), [0, 0, 0])
  assert.equal(water.splash.value.z, 0)
})

test('koi find separate places by the veranda and rejoin the same circuit without a cut', () => {
  for (let start = 0; start < 86; start += 0.61) {
    let last
    for (let j = 0; j <= 108; j++) {
      const age = j / 6
      const path = [0, 1, 2].map((i) => koiPath(i, start + age, age))
      for (const [i, koi] of path.entries()) {
        const [x, z] = koi
        const [u, v] = path[(i + 1) % path.length]
        assert.ok(shore('kyoto', x, z) < 0.86)
        assert.ok(Math.hypot(u - x, v - z) > 0.25)
        if (age === 9) assert.ok(z > 0.13)
        if (last) assert.ok(Math.hypot(x - last[i][0], z - last[i][1]) < 0.122)
        if (age === 0 || age === 18) assert.deepEqual(koi, koiPath(i, start + age))
      }
      last = path
    }
  }
})

test('visitor response uses the scene clock and preserves the shore birds’ support foot', () => {
  for (const region of ['kyoto', 'venice', 'cape']) {
    const { root, pose } = courtyard(plan, region)
    const water = root.getObjectByName('Garden water').material.uniforms
    const head = root.getObjectByName('Head')
    const foot = root.getObjectByName('Foot 1')
    const fish = root.getObjectByName('Koi')
    function sample(age) {
      pose(1.3, 0, {}, age)
      root.updateMatrixWorld(true)
      assert.equal(water.visit.value, age ?? -1)
      return {
        look: fish ? fish.position.clone() : head.quaternion.clone(),
        foot: foot?.matrixWorld.clone(),
      }
    }
    const resting = sample()
    const engaged = sample(fish ? 9 : 1.1)
    assert.notDeepEqual(engaged.look, resting.look)
    assert.deepEqual(engaged.foot, resting.foot)
    assert.deepEqual(sample(), resting)
  }
})
