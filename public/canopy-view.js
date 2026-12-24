import { MathUtils, Uint8BufferAttribute, DynamicDrawUsage } from './three.js'
import { bayCentre, bayDepth, bayRadius, terracePlan } from './veranda-plan.js'
import { footprint } from './footprint.js'
import { circulation } from './wing-plan.js'

const smooth = MathUtils.smoothstep
export function floorEdges(plan, region) {
  const { width, depth } = plan
  const route = circulation(plan)
  const ground = footprint(plan, region)
  const slabs = [{ width, depth, x: 0, z: 0 }, ground?.wrap ?? terracePlan(plan, region).bounds]
  if (ground) slabs.push(ground.bay)
  else if (plan.veranda)
    slabs.push({ width: 2 * bayRadius, depth: bayDepth, x: bayCentre(width), z: (depth + bayDepth) / 2 })
  if (route) slabs.push(...route.bridges)
  if (route?.wing) slabs.push(route.wing)
  return slabs
}

// Project the camera-facing edge back to the depth of the tree. The fade
// begins just outside the crown, before the later room pass can slice it.
// Depth, height and side clearance all use metres in the same plane.
function edge(eye, across, axis, cross, half, span, top, radius, y) {
  const side = Math.sign(eye)
  const out = side * axis - half
  const distance = Math.abs(eye) - half
  if (out <= 0 || distance <= out) return 0
  const t = out / distance
  const lateral = span * (1 - t) - Math.abs(cross - t * across)
  const vertical = top - (y * t - 0.21 * (1 - t))
  return smooth(out, 0, 0.3) * smooth(lateral, -radius * 0.98, radius * 0.06) * smooth(vertical, -0.21, 0.12)
}

export function crownOpacity(tree, slabs, eye, rise = 0) {
  const { x, z, top, radius } = tree
  let blocked = 0
  for (const slab of slabs) {
    const dx = eye.x - slab.x,
      dz = eye.z - slab.z,
      tx = x - slab.x,
      tz = z - slab.z
    const w = slab.width / 2,
      d = slab.depth / 2
    blocked = Math.max(
      blocked,
      edge(dx, dz, tx, tz, w, d, top - rise, radius, eye.y),
      edge(dz, dx, tz, tx, d, w, top - rise, radius, eye.y),
    )
  }
  return 1 - blocked
}

// One canopy draw, one byte per vertex. Only update changed ranges while
// moving. Every twig and its trunk fade together even with motion disabled.
export function canopyView(mesh, plan, trees, region) {
  const slabs = floorEdges(plan, region)
  const attr = new Uint8BufferAttribute(
    new Uint8Array(mesh.geometry.attributes.position.count).fill(255),
    1,
    true,
  )
  attr.setUsage(DynamicDrawUsage)
  mesh.geometry.setAttribute('canopy', attr)
  let x, y, z, level
  return (eye, rise) => {
    if (!eye || (x === eye.x && y === eye.y && z === eye.z && level === rise)) return
    x = eye.x
    y = eye.y
    z = eye.z
    level = rise
    let changed = false
    for (const tree of trees) {
      const value = Math.round(255 * crownOpacity(tree, slabs, eye, rise))
      if (attr.array[tree.start] === value) continue
      attr.array.fill(value, tree.start, tree.end)
      attr.addUpdateRange(tree.start, tree.end - tree.start)
      changed = true
    }
    if (changed) attr.needsUpdate = true
  }
}
