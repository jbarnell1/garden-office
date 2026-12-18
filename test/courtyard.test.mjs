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
      return root.children.flatMap((m) => [...m.matrixWorld.elements])
    }
    const still = poseAt(0)
    const playing = poseAt(2.52)
    if (['kyoto', 'venice', 'cape'].includes(region)) assert.notDeepEqual(still, playing)
    assert.deepEqual(still, poseAt(0))
  }
  assert.equal(roofs.size, 6)
})
test('the headquarters atrium fits below the next floor and never duplicates wildlife upstairs', () => {
  for (const headquarters of [true, false]) {
    const { root } = courtyard({ width: 12, depth: 10, floor: 1, headquarters }, 'kyoto')
    assert.equal(root.children.length, 1)
    assert.ok(new Box3().setFromObject(root).max.y < 3.18)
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
    const feet = bird.position.clone(),
      head = bird.children[0].quaternion.clone()
    pose(1.5)
    assert.ok(feet.equals(bird.position))
    assert.ok(!head.equals(bird.children[0].quaternion))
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
