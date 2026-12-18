import test from 'node:test'
import assert from 'node:assert/strict'
import { courtyard, gardenFootprint } from '../public/courtyard.js'
import { locations } from '../public/climate.js'
import { bend } from '../public/garden-walk.js'
import { waterLevel, shore } from '../public/garden-water.js'
import { regionalGroves } from '../public/regional-groves.js'
import { Box3 } from '../public/three.js'
import { roofline } from '../public/roof.js'
import { readPostcard, postcards } from '../public/postcards.js'

test('corner gardens grow outwards without crossing the curved stair', () => {
  for (const width of [9, 10, 11, 12.8, 14, 16, 18])
    for (const depth of [8, 10.4, 14])
      for (let floor = 0; floor <= 3; floor++) {
        const { length, span, x, z } = gardenFootprint(width, depth, floor)
        assert.ok(x + span / 2 > -width / 2)
        for (let t = 0; t < length; t += 0.05) assert.ok(x + span / 2 + 0.67 < bend(t))
        assert.ok(z - length / 2 < depth / 2)
      }
  assert.ok(gardenFootprint(16, 10).span > gardenFootprint(10, 10).span)
})
test('every postcard reaches a distinct studio with a finite, bounded roof and garden', () => {
  assert.deepEqual(
    postcards.map((p) => readPostcard(p.link).light.region),
    Object.keys(locations),
  )
  const roofs = new Set()
  for (const region of Object.keys(locations)) {
    const plan = { width: 12.8, depth: 10.4, height: 6.96, floor: 0 }
    const signature = []
    function part(kind, tint, x, y, z, w, h, d, ...angles) {
      assert.ok([x, y, z, w, h, d, ...angles].every(Number.isFinite))
      signature.push([kind, tint])
    }
    roofline(region, plan, 'Spring', {
      box: (...a) => part('box', ...a),
      part,
      trough() {},
      leaf: 0x334455,
      accent: 0x778899,
    })
    roofs.add(JSON.stringify(signature))
    const { root, pose } = courtyard(plan, region)
    root.updateMatrixWorld()
    const bounds = new Box3().setFromObject(root)
    assert.ok(bounds.max.x < -3 && bounds.max.y < 3.18 && bounds.min.z > plan.depth / 2 - 0.44, region)
    let draws = 0,
      triangles = 0
    root.traverse((o) => {
      if (o.geometry) {
        for (const name of ['position', 'color', 'normal']) {
          const attr = o.geometry.attributes[name]
          if (attr) assert.ok(attr.array.every(Number.isFinite), region + ' ' + o.name + ' ' + name)
        }
        draws++
        triangles += o.geometry.index.count / 3
      }
    })
    assert.ok(draws <= 7 && triangles < 35000)
    const poseAt = (t) => {
      pose(t)
      root.updateMatrixWorld()
      const matrices = []
      root.traverse((m) => matrices.push(...m.matrixWorld.elements))
      return matrices
    }
    const still = poseAt(0)
    const playing = poseAt(2.52)
    if (['kyoto', 'venice', 'cape'].includes(region)) assert.notDeepEqual(still, playing)
    assert.deepEqual(still, poseAt(0))
  }
  assert.equal(roofs.size, 6)
})
test('upper gardens fit below the next floor and never duplicate wildlife upstairs', () => {
  for (const headquarters of [true, false]) {
    const counts = new Set()
    for (const region of Object.keys(locations)) {
      const { root } = courtyard({ width: 12, depth: 10, floor: 1, headquarters }, region)
      assert.equal(root.children.length, 1)
      const g = root.children[0].geometry
      assert.ok(g.attributes.position.array.every(Number.isFinite))
      const count = (g.index?.count ?? g.attributes.position.count) / 3
      assert.ok(count < 35000)
      counts.add(count)
      assert.ok(new Box3().setFromObject(root).max.y < 3.18)
    }
    if (!headquarters) assert.equal(counts.size, 6)
  }
})

test('the bonsai has separate folded leaves and koi turn below the surface with synchronized wakes', () => {
  const { root, pose } = courtyard({ width: 12.8, depth: 10.4 }, 'kyoto')
  const leaves = root.getObjectByName('Bonsai leaves').geometry
  assert.ok(leaves.attributes.position.count > 9000)
  const fish = root.children.filter((m) => m.name === 'Koi')
  assert.equal(fish.length, 3)
  const water = root.getObjectByName('Garden water').material.uniforms
  const tail = fish[0].geometry.attributes.position
  const rest = tail.array.slice()
  for (let frame = 0; frame < 240; frame++) {
    const t = frame * 0.25
    pose(t, 0.5)
    assert.equal(water.clock.value, t)
    for (const [i, f] of fish.entries()) {
      const { x, y, z } = f.position
      assert.ok(shore('kyoto', x, z) < 0.86 && y > 0 && y < waterLevel)
      assert.deepEqual(water.shoal.value[i].toArray(), [x, z, f.rotation.y])
      assert.ok(f.position.distanceTo(fish[(i + 1) % 3].position) > 0.25)
    }
  }
  assert.notDeepEqual(tail.array, rest)
  pose(0)
  assert.deepEqual(tail.array, rest)
})
test('the gondola rocks on its mooring while shore birds keep their feet planted', () => {
  const plan = { width: 12.8, depth: 10.4 }
  for (const region of ['venice', 'cape']) {
    const { root, pose } = courtyard(plan, region)
    const bird = root.getObjectByName(region === 'venice' ? 'Gull' : 'Penguin')
    const foot = bird.getObjectByName('Foot -1'),
      neck = bird.getObjectByName('Head')
    const feet = foot.position.clone(),
      head = neck.quaternion.clone()
    pose(1.5)
    assert.ok(feet.equals(foot.position))
    assert.ok(!head.equals(neck.quaternion))
    if (region === 'venice') {
      const boat = root.getObjectByName('Gondola')
      assert.ok(boat.position.y !== waterLevel && Math.abs(boat.position.y - waterLevel) < 0.01)
    }
    const upstairs = courtyard({ ...plan, floor: 1 }, region)
    assert.equal(upstairs.root.children.length, 1)
  }
})
test('regional crowns and branches have finite geometry at both distances', () => {
  for (const region of ['kyoto', 'venice', 'cape']) {
    let vertices = 0
    const indices = []
    const tree = regionalGroves(
      region,
      'Spring',
      (g) => assert.ok(g.attributes.position.array.every(Number.isFinite)),
      (x, y, z, c, n) => {
        assert.ok([x, y, z, ...c.toArray(), ...n.toArray()].every(Number.isFinite))
        return vertices++
      },
      (...ids) => indices.push(...ids),
    )
    for (const near of [false, true]) tree({ x: 4, y: -1, z: -3, h: 2.3 }, near)
    assert.ok(vertices > 300)
    assert.ok(indices.every((i) => i >= 0 && i < vertices))
  }
})

test('shore birds stretch, blink and tuck one foot without moving the support foot or accumulating rotations', () => {
  for (const region of ['cape', 'venice']) {
    const { root, pose } = courtyard({ width: 12.8, depth: 10.4 }, region)
    const bird = root.children.find((o) => o.isSkinnedMesh)
    const wing = bird.getObjectByName('Wing 1')
    const fixed = bird.getObjectByName('Foot 1'),
      other = bird.getObjectByName('Foot -1'),
      head = bird.getObjectByName('Head')
    root.updateMatrixWorld(true)
    const planted = fixed.matrixWorld.clone(),
      start = wing.matrixWorld.clone()
    const at = (t) => {
      pose(t)
      root.updateMatrixWorld(true)
      assert.ok(planted.equals(fixed.matrixWorld))
      assert.ok(bird.skeleton.bones.every((b) => b.matrixWorld.elements.every(Number.isFinite)))
    }
    at(1.14)
    assert.equal(head.morphTargetInfluences[0], 1)
    at(4)
    assert.ok(wing.quaternion.angleTo(fixed.quaternion) > 0.65)
    at(8)
    assert.ok(other.position.y > 0.025)
    at(13)
    assert.ok(head.rotation.y < -1)
    at(0)
    assert.equal(other.position.y, 0)
    assert.equal(head.morphTargetInfluences[0], 0)
    assert.ok(start.equals(wing.matrixWorld))
  }
})
test('koi bank into bends without elongating the spine or detaching their fins', () => {
  const { root, pose } = courtyard({ width: 9, depth: 9 }, 'kyoto')
  const fish = root.children.filter((o) => o.name === 'Koi')
  // Follow the centroids of the 24 longitudinal rings of the body.
  for (let i = 0; i < 100; i++) {
    pose(i * 0.171)
    for (const koi of fish) {
      const p = koi.geometry.attributes.position
      let length = 0,
        last
      for (let j = 0; j < 24; j++) {
        const center = [0, 0]
        for (let k = j * 18; k < (j + 1) * 18; k++) {
          center[0] += p.getX(k) / 18
          center[1] += p.getZ(k) / 18
        }
        if (last) length += Math.hypot(center[0] - last[0], center[1] - last[1])
        last = center
      }
      assert.ok(Math.abs(length - 0.367) < 0.006)
      assert.ok(p.array.every(Number.isFinite))
    }
  }
})

test('both penguins approach the tide line without skating and settle on their original marks', () => {
  const { root, pose } = courtyard({ width: 12.8, depth: 10.4 }, 'cape')
  const birds = root.children.filter((o) => o.name === 'Penguin')
  assert.equal(birds.length, 2)
  for (const [i, bird] of birds.entries()) {
    const feet = [-1, 1].map((s) => bird.getObjectByName('Foot ' + s))
    const at = (t) => {
      pose(t - i * 8.29)
      root.updateMatrixWorld(true)
      return feet.map((f) => f.matrixWorld.clone())
    }
    const start = at(15.4)
    let prev = start
    for (let k = 0; k < 330; k++) {
      const next = at(15.4 + k / 60)
      assert.ok(next.some((m, j) => m.equals(prev[j]) && m.elements[13] === start[j].elements[13]))
      prev = next
    }
    const close = at(17.7)
    assert.ok(close.every((m, j) => Math.abs(m.elements[12] - start[j].elements[12]) > 0.07))
    assert.deepEqual(at(21), start)
  }
})

test('the gull tucks its feet, flares, lands on the original quay and folds its wings', () => {
  const { root, pose } = courtyard({ width: 12.8, depth: 10.4 }, 'venice')
  const gull = root.getObjectByName('Gull')
  const foot = gull.getObjectByName('Foot 1')
  const wing = gull.getObjectByName('Wing 1')
  const home = gull.position.clone()
  const folded = wing.quaternion.clone()
  pose(16.95)
  assert.ok(gull.position.y > 1 && gull.position.z > 2 && foot.position.y > 0.08)
  assert.ok(wing.quaternion.angleTo(folded) > 1)
  pose(18.49)
  assert.ok(home.distanceTo(gull.position) < 1e-8)
  assert.equal(foot.position.y, 0)
  assert.ok(wing.quaternion.angleTo(folded) > 1)
  pose(19.09)
  assert.ok(wing.quaternion.angleTo(folded) < 0.001)
  pose(0)
  assert.deepEqual(gull.position, home)
})
test('koi come up to inspect the bank then turn back into deeper water', () => {
  const { root, pose } = courtyard({ width: 12.8, depth: 10.4 }, 'kyoto')
  for (const fish of root.children.filter((m) => m.name === 'Koi')) {
    let near = 0,
      far = 0
    for (let k = 0; k < 300; k++) {
      pose(k * 0.22)
      const { x, y, z } = fish.position
      const bank = shore('kyoto', x, z)
      if (bank > 0.7 && y > 0.089) near++
      if (bank < 0.55 && y < 0.084) far++
      assert.ok(bank < 0.86)
    }
    assert.ok(near > 0 && far > 0)
  }
})
