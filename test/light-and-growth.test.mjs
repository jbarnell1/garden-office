import test from 'node:test'
import assert from 'node:assert/strict'
import { ShaderChunk, Group, MeshStandardMaterial, Mesh, DoubleSide } from '../public/three.js'
import { buildOffice } from '../public/work.js'
import { colonize } from '../public/space-colony.js'
import { derive, railing, railings, repeat, split } from '../public/shape-grammar.js'
import { petalPose, petalScene, driftingPetals } from '../public/drifting-petals.js'
import { softenShadows } from '../public/soft-shadow.js'
import { framePace } from '../public/picture-finish.js'
import { roomLight } from '../public/room-light.js'
import { tracer } from '../public/groundworks.js'
import { footprint, within } from '../public/footprint.js'

const regions = ['cascadia', 'kyoto', 'socal', 'atlantic', 'venice', 'cape']
const office = () =>
  buildOffice('light', { width: 12.8, depth: 10.4, veranda: true, glass: true, garden: true }).floors[0].plan
const wall = { width: 6, foot: () => -0.4, top: (u) => 0.4 + 0.1 * Math.sin(u), root: () => 0, seed: 3 }

test('a climber grows the same way each time, stays on its wall and thickens toward the root', () => {
  const nodes = colonize(wall)
  const plain = (list) => list.map(({ u, v }) => [u, v])
  assert.deepEqual(plain(nodes), plain(colonize(wall)))
  assert.notDeepEqual(plain(nodes), plain(colonize({ ...wall, seed: 4 })))
  assert.ok(nodes.length > 60 && nodes.length < 900, nodes.length)
  let forks = 0
  for (const n of nodes) {
    assert.ok(n.u >= 0 && n.u <= wall.width && n.v >= -0.4 && n.v <= wall.top(n.u) + 1e-9)
    if (!n.parent) continue
    assert.ok(n.parent.load > n.load)
    assert.ok(Math.hypot(n.u - n.parent.u, n.v - n.parent.v) < 0.08)
    if (nodes.filter((o) => o.parent === n.parent).length > 1) forks++
  }
  assert.ok(forks > 4, 'stems branch')
})

test('a wall shorter than one plant grows nothing', () => {
  assert.deepEqual(colonize({ ...wall, width: 0.2 }), [])
})

test('splits fill their scope exactly and fixed lengths stay fixed', () => {
  const scope = { u: 2, v: 0, w: 1.3, h: 0.4 }
  const parts = split(scope, 'u', [[{ m: 0.1 }, 'post'], [1, 'a'], [3, 'b']])
  assert.equal(parts[0].w, 0.1)
  assert.ok(Math.abs(parts.reduce((sum, p) => sum + p.w, 0) - 1.3) < 1e-9)
  assert.ok(Math.abs(parts[2].w - 3 * parts[1].w) < 1e-9)
  assert.equal(repeat(scope, 'u', 0.13, 'slot').length, 10)
  assert.throws(() => derive({ loop: (s) => [s] }, { ...scope, name: 'loop' }), /does not finish/)
})

test('every region has its own rail and no piece leaves its bay', () => {
  const seen = new Set()
  for (const region of regions) {
    assert.ok(Object.hasOwn(railings, region))
    const names = []
    for (const w of [0.7, 0.92, 1.2])
      for (let bay = 0; bay < 4; bay++)
        for (const p of railing(region, { u: 5, v: 0, w, h: 0.375, bay })) {
          names.push(p.name + (p.w > p.h ? '-' : '|'))
          assert.ok(['gap', 'bar', 'ring', 'brace'].includes(p.name), p.name)
          assert.ok(p.u > 5 - 1e-9 && p.u + p.w < 5 + w + 1e-9 && p.v > -1e-9 && p.v + p.h < 0.375 + 1e-9)
          assert.ok(p.w > 0 && p.h > 0)
        }
    seen.add(names.join())
  }
  assert.equal(seen.size, regions.length)
})

test('a tracer reads a bent line by its length', () => {
  const line = tracer([[0, 0], [2, 0], [2, 3]])
  assert.equal(line.length, 5)
  assert.deepEqual([line.at(1).x, line.at(1).z], [1, 0])
  assert.deepEqual([line.at(4).x, line.at(4).z], [2, 2])
  assert.deepEqual([line.at(99).x, line.at(99).z], [2, 3])
})

test('petals fall, land on a surface that is really there and stay out of the furniture', () => {
  for (const region of regions) {
    const plan = office()
    const scene = petalScene(plan, region)
    const { outline, garden } = footprint(plan, region)
    let landed = 0,
      floating = 0
    for (let i = 0; i < 96; i++) {
      let last
      for (let t = 0; t < 30; t += 0.25) {
        const q = petalPose(i, t, scene)
        assert.ok([q.x, q.y, q.z, q.turn, q.tilt, q.roll, q.size].every(Number.isFinite))
        if (last && q.size > 0 && last.size > 0 && !q.resting) assert.ok(q.y <= last.y + 1e-6 || q.size < 1)
        last = q
        if (!q.resting) continue
        const place = scene.ground(q.x, q.z)
        if (q.water) floating++
        else if (place && !place.water && within(outline, q.x, q.z)) {
          landed++
          assert.ok(Math.abs(q.y - place.y - 0.008) < 1e-6)
          const inGarden = q.x > garden.left && q.x < garden.right && q.z > garden.rear && q.z < garden.front
          assert.ok(!inGarden)
        }
      }
    }
    assert.ok(landed > 20, region)
    if (region === 'kyoto') assert.ok(floating > 0)
  }
})

test('petals follow the season and weather, and rest when motion is reduced', () => {
  const room = new Group()
  const pose = driftingPetals(room, office())
  const mesh = room.getObjectByName('Drifting petals')
  const usual = { region: 'kyoto', time: 4, season: 'Spring', dusk: 0 }
  pose(usual)
  assert.ok(mesh.visible)
  for (const change of [{ season: 'Winter' }, { season: 'Summer' }, { rain: true }, { snow: true }, { dusk: 1 }]) {
    pose({ ...usual, ...change })
    assert.equal(mesh.visible, false, JSON.stringify(change))
  }
  pose({ ...usual, quiet: true })
  const still = [...mesh.instanceMatrix.array]
  pose({ ...usual, quiet: true, time: 90 })
  assert.deepEqual([...mesh.instanceMatrix.array], still)
  // Headquarters has no open court.
  assert.doesNotThrow(() => driftingPetals(new Group(), { width: 10, depth: 8 })(usual))
})

test('shadows soften with distance through a shader the current renderer still has', () => {
  softenShadows()
  const once = ShaderChunk.shadowmap_pars_fragment
  softenShadows()
  assert.equal(ShaderChunk.shadowmap_pars_fragment, once)
  assert.match(once, /texture2DCompare/)
})

test('room light patches each solid material once and lets only thin leaves glow', () => {
  const { catchLight, water } = roomLight()
  const solid = new MeshStandardMaterial({ vertexColors: true })
  const thin = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide })
  const clear = new MeshStandardMaterial({ transparent: true })
  const root = new Group()
  for (const m of [solid, thin, clear]) root.add(new Mesh(undefined, m))
  catchLight(root)
  const patched = solid.onBeforeCompile
  catchLight(root)
  assert.equal(solid.onBeforeCompile, patched)
  const compile = (m) => {
    const shader = {
      uniforms: {},
      fragmentShader: '#include <clipping_planes_pars_fragment>\n#include <lights_fragment_end>',
    }
    m.onBeforeCompile(shader)
    return shader
  }
  assert.doesNotMatch(compile(solid).fragmentShader, /behind/)
  assert.match(compile(thin).fragmentShader, /behind/)
  assert.notEqual(solid.customProgramCacheKey(), thin.customProgramCacheKey())
  assert.equal(clear.userData.cloud, undefined)
  const { glint, pool } = compile(solid).uniforms
  water({ x: 1, z: 2, sx: 1, sz: 1 }, -0.2, 5, 0.8)
  assert.equal(glint.value.z, 0.8)
  assert.deepEqual([pool.value.x, pool.value.y], [1, 2])
  water(undefined, 0, 5, 0.8)
  assert.equal(glint.value.z, 0)
})

test('the finish leaves only when a computer stays behind', () => {
  const run = (hz, gaps) => {
    const pace = framePace()
    let now = 0
    return gaps.every((gap) => {
      const steady = pace.keepsUp((now += gap))
      pace.ask(hz)
      return steady
    })
  }
  // The office slows itself down when it is quiet, in the background or
  // saving power. None of those means that the computer is slow.
  for (const hz of [15, 20, 24, 30, 60]) assert.ok(run(hz, Array(600).fill(1000 / hz + 2)), hz)
  assert.ok(run(0, Array(200).fill(200)), 'a still office draws only when something changes')
  assert.ok(run(30, Array(200).fill(900)), 'a resting office draws rarely')
  assert.ok(run(60, Array.from({ length: 600 }, (_, i) => (i % 5 ? 17 : 90))), 'a stumble recovers')
  assert.equal(run(60, Array(60).fill(70)), false)
  assert.equal(run(30, Array(60).fill(70)), false)
})
