import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOffice } from '../public/work.js'
import { choreography } from '../public/architect.js'
import { clear, dist, floorPlan } from '../public/blocking.js'
import { boards, distanceTo, footprint, offsetLine, within } from '../public/footprint.js'
import { groundHeight, loungeDistance, riser, studioEdge } from '../public/levels.js'
import { placeCentre, score, sightlines, surroundings } from '../public/placement.js'
import { walkPoint } from '../public/garden-walk.js'
import { buildAtelier } from '../public/atelier.js'
import { terraceSites } from '../public/terrace-sites.js'
import { foundation } from '../public/foundation.js'
import { boardSurface } from '../public/groundworks.js'
import { terracePlan } from '../public/veranda-plan.js'

const regions = ['cascadia', 'kyoto', 'socal', 'atlantic', 'venice', 'cape']
const sizes = [[9.6, 7.6], [10.8, 8.8], [11, 10.2], [12.4, 10.2], [13.8, 10.4], [14, 11.4], [16.4, 11.4], [18, 14]]
function* rooms(floors = 2) {
  for (const [width, depth] of sizes)
    for (const veranda of [true, false]) {
      const settings = { width, depth, veranda, garden: true, glass: true, deskShift: 0 }
      const office = buildOffice('footprint', { ...settings, roles: Array(12).fill('studio') })
      for (const { plan } of office.floors.slice(0, floors)) yield floorPlan(plan)
    }
}
const area = (points) =>
  Math.abs(points.reduce((sum, [x, z], i) => sum + points.at(i - 1)[0] * z - x * points.at(i - 1)[1], 0)) / 2
const about = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`)

test('one closed edge joins the café, the stair, the garden and the café wall', () => {
  for (const plan of rooms())
    for (const region of regions) {
      const shape = footprint(plan, region)
      const w = plan.width / 2,
        d = plan.depth / 2
      assert.ok(shape.outline.flat().every(Number.isFinite))
      assert.equal(shape.cafe[0][0], w)
      about(dist(shape.cafe.at(-1), shape.gate[0]), 0)
      about(dist(shape.around[0], shape.gate[1]), 0)
      about(shape.around.at(-1)[0], -w)
      about(Math.max(...shape.cafe.map(([, z]) => z)), d + plan.frontage.reach)
      // No corner sharper than a hand can follow, anywhere on the handrail.
      for (const line of [shape.cafe, shape.around])
        for (let i = 2; i < line.length; i++) {
          const [a, b, c] = line.slice(i - 2, i + 1)
          const turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])
          assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.6, `${region} ${plan.width} ${i}`)
        }
      // The garden is a court inside the building, with room to walk round it.
      for (const [x, z] of shape.court) assert.ok(within(shape.outline, x, z), region)
      const { left, front } = shape.garden
      assert.ok(distanceTo(shape.around, left, (shape.garden.rear + front) / 2) > 0.7)
      assert.ok(distanceTo(shape.around, (left + shape.garden.right) / 2, front) > 0.7)
    }
})

test('boards cover each level once and never the garden or a lower level', () => {
  for (const plan of rooms(1))
    for (const region of ['cascadia', 'kyoto']) {
      const shape = footprint(plan, region)
      for (const [polygon, holes] of [[shape.gallery, [shape.court]], [shape.tread, []], [shape.lounge, []]]) {
        const pieces = boards([polygon, ...holes], 0.165, 0)
        const covered = pieces.reduce((sum, p) => sum + ((p.far - p.near) * (p.a[1] - p.a[0] + p.b[1] - p.b[0])) / 2, 0)
        const wanted = area(polygon) - holes.reduce((sum, hole) => sum + area(hole), 0)
        assert.ok(Math.abs(covered / wanted - 1) < 0.02, `${covered} of ${wanted}`)
        for (const { near, far, a, b } of pieces)
          for (const side of [0.25, 0.75]) {
            const x = (a[0] + (a[1] - a[0]) * side + b[0] + (b[1] - b[0]) * side) / 2,
              z = (near + far) / 2
            if (a[1] - a[0] < 0.1 || b[1] - b[0] < 0.1) continue
            assert.ok(within(polygon, x, z))
            assert.ok(holes.every((hole) => !within(hole, x, z)))
          }
      }
    }
})

test('a tile that meets a curve is cut along it, with no shard over the edge and no bare gap', () => {
  for (const plan of rooms(1)) {
    const shape = footprint(plan, 'venice')
    for (const [polygon, holes] of [[shape.gallery, [shape.court]], [shape.tread, []], [shape.lounge, []]]) {
      let laid = 0
      for (const { attributes, index } of boardSurface(boards([polygon, ...holes], 0.33, 0), 0, 0.33, 0)(3))
        for (let i = 0; i < index.count; i += 3) {
          const corners = [0, 1, 2].map((k) => index.getX(i + k)).map((v) => [attributes.position.getX(v), attributes.position.getZ(v)])
          const size = area(corners)
          laid += size
          if (size < 1e-4) continue
          const [x, z] = [0, 1].map((axis) => corners.reduce((sum, p) => sum + p[axis], 0) / 3)
          assert.ok(within(polygon, x, z) || distanceTo([...polygon, polygon[0]], x, z) < 0.01, `${x} ${z}`)
        }
      const wanted = area(polygon) - holes.reduce((sum, hole) => sum + area(hole), 0)
      assert.ok(Math.abs(laid / wanted - 1) < 0.004, `${laid} of ${wanted}`)
    }
  }
})

test('the deck passes the garden stair without meeting its handrail', () => {
  for (const plan of rooms(1))
    for (const region of regions) {
      const { outline, garden } = footprint(plan, region)
      const underside = -riser - 0.25
      for (const side of [-0.7, 0.7])
        for (let t = 0.45; t < 5; t += 0.05) {
          const { x, y, z } = walkPoint(plan.depth / 2, t, side)
          if (y + 0.75 < underside) continue
          assert.ok(!within(outline, x, z), `${region} ${plan.width} ${t}`)
        }
      assert.ok(garden.right < -3.3)
    }
})

test('desks, rugs and rolling chairs stay on one level', () => {
  for (const plan of rooms()) {
    for (const [x, z] of plan.desks) {
      if (Math.abs(x) > plan.width / 2) continue
      for (const [u, v] of [[-1.125, -1.32], [1.125, -1.32], [-1.125, 0.72], [1.125, 0.72], [0, 0.72]])
        assert.equal(groundHeight(plan, x + u, z + v), 0, `${plan.width} ${plan.depth}`)
    }
    // A review chair rolls back 0.62 m without reaching the first step.
    for (const [i, [x, z]] of plan.stools.entries())
      for (const slide of [0, 0.62])
        for (const [u, v] of [[-0.3, -0.3], [0.3, 0.3]])
          about(groundHeight(plan, x + (i ? slide : -slide) + u, z + v), -3 * riser)
    about(groundHeight(plan, ...plan.table), -3 * riser)
    about(groundHeight(plan, ...plan.frontage.bed), -riser)
    about(groundHeight(plan, ...plan.frontage.gate), -riser)
    assert.equal(groundHeight(plan, ...plan.lift), 0)
    // The planter has the gallery to itself, clear of the lounge steps.
    const { bed, bedLength, lounge } = plan.frontage
    assert.ok(loungeDistance(lounge, bed[0] + bedLength / 2, bed[1] - 0.28) > 0.3)
  }
})

test('every step is one riser, and the long one never turns back on itself', () => {
  for (const plan of rooms()) {
    let last
    for (let x = -plan.width / 2; x <= plan.width / 2; x += 0.05) {
      const z = studioEdge(plan.frontage, x)
      assert.ok(last === undefined || Math.abs(z - last) < 0.1, 'a curve, never a notch')
      last = z
      const heights = []
      for (let v = -plan.depth / 2; v < plan.depth / 2 + plan.frontage.reach; v += 0.02) heights.push(groundHeight(plan, x, v))
      for (let i = 1; i < heights.length; i++) {
        const drop = heights[i - 1] - heights[i]
        assert.ok(Math.abs(drop) < 1e-9 || Math.abs(Math.abs(drop) - riser) < 1e-9, `${drop}`)
      }
    }
  }
})

test('people take the steps with both shoes on a real tread', () => {
  let descents = 0
  for (const plan of rooms(1)) {
    if (plan.seats.length < 2) continue
    for (let first = 0; first < plan.seats.length; first++) {
      const story = choreography(plan, 'review', first, (first + 1) % plan.seats.length)
      for (const route of story.routes.filter(Boolean)) {
        about(route.elevation(route.length), -3 * riser)
        for (let s = 0; s < route.length; s += 0.05) {
          // A slow, even descent of the hips, never a drop.
          assert.ok(Math.abs(route.elevation(s + 0.05) - route.elevation(s)) < 0.04)
          for (const reach of [-0.29, 0, 0.29]) {
            const gap = route.surface(route.at(s + reach)) - route.elevation(s)
            assert.ok(Math.abs(gap) < 0.29, `a foot ${gap} from the hips`)
          }
        }
        descents++
      }
    }
  }
  assert.ok(descents > 40)
})

test('garden steps begin on the gallery in every region', () => {
  for (const plan of rooms(1))
    for (const region of regions) {
      const { surface, threshold, profile } = terraceSites(plan, region)
      assert.ok(Math.abs(surface([profile.x, threshold - 0.01]) + riser) < 1e-9)
      let last = surface([profile.x - 1.2 * profile.sx, threshold - 0.3])
      for (let z = threshold - 0.3; z < threshold + 1; z += 0.01) {
        const y = surface([profile.x - 1.2 * profile.sx, z])
        assert.ok(Math.abs(y - last) < 0.26, `${region} ${y - last}`)
        last = y
      }
    }
})

test('the centrepiece leaves every aisle open and never hides the board from the door', () => {
  let pinched = 0
  for (const [width, depth] of sizes)
    for (let k = 0; k < 6; k++) {
      const { floors } = buildOffice('place' + k, { width, depth, glass: true, garden: true, deskShift: 0, roles: Array(6).fill('studio') })
      const { plan } = floors[0]
      const usual = [0, 0.79 - plan.frontage.court / 2]
      const { plan: room, blocks } = surroundings(plan)
      const lines = sightlines(room)
      assert.ok(clear(plan.bed, plan.bed, blocks, 0.77 + 0.35), `${width} ${depth}`)
      assert.deepEqual(placeCentre({ ...plan, bed: usual }), plan.bed, 'the same room always looks the same')
      const tree = [{ x: plan.bed[0], z: plan.bed[1], w: 0.77, d: 0.77 }]
      for (const { from, to } of lines.slice(0, 2)) assert.ok(clear(from, to, tree, 0.08), `${width} ${depth}`)
      // The old fixed spot, measured the same way.
      const roomy = usual[1] <= plan.frontage.edge - 1.07 && clear(usual, usual, blocks, 0.77 + 0.72)
      if (roomy) assert.ok(score(room, lines, plan.bed, usual) <= score(room, lines, usual, usual) + 1e-9)
      else pinched++
    }
  assert.ok(pinched > 0, 'some rooms needed the move')
})

test('the room draws its levels in six surfaces and one of thin leaves', () => {
  for (const region of regions) {
    const { plan } = buildOffice('draw', { width: 12.8, depth: 10.4, veranda: true, glass: true, garden: true }).floors[0]
    const shell = buildAtelier(plan, region)
    const meshes = shell.root.children.filter((n) => n.isMesh)
    assert.ok(meshes.length <= 7, `${region} ${meshes.length}`)
    let triangles = 0
    for (const { geometry } of meshes) {
      assert.ok(geometry.attributes.position.array.every(Number.isFinite))
      triangles += geometry.attributes.position.count / 3
    }
    assert.ok(triangles < 78000, `${region} ${triangles}`)
  }
})

test('a parallel line stays on its own side', () => {
  const line = [[0, 0], [0, 1], [-1, 2]]
  assert.ok(offsetLine(line, 0.1)[0][0] > 0)
  assert.ok(offsetLine(line, -0.1)[0][0] < 0)
})

test('nothing holding up the terrace comes through a floor', () => {
  for (const [width, depth] of [[9.6, 8], [12.8, 10.4], [15, 11]]) {
    const { plan } = buildOffice('beam', { width, depth, veranda: true, glass: true, garden: true }).floors[0]
    const shape = footprint(plan, 'cascadia')
    const { left, back } = plan.frontage.lounge
    foundation({
      shape, plan, deck: terracePlan({ ...plan, storey: 0 }, 'cascadia'), region: 'cascadia', height: () => -2,
      w: plan.width / 2, d: plan.depth / 2, stone() {},
      fit(geometry) {
        const p = geometry.attributes.position
        for (let i = 0; i < p.count; i++)
          if (p.getX(i) > left + 0.05 && p.getZ(i) > back + 0.05) assert.ok(p.getY(i) < -3 * riser, `${width} by ${depth}: ${p.getY(i)}`)
      },
    })
  }
})
