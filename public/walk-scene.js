import * as T from './three.js'
import { headroom, highestFloor, lowest, surveyGround } from './walk-ground.js'
import { groundMemory } from './same-ground.js'
import { shellPlan, walkShell } from './walk-shell.js'
import { walkCeiling } from './walk-ceiling.js'
import { walkHands } from './walk-hands.js'

// The visitor's side of the scene: a camera at eye level, the pieces only
// seen from inside, and the triangles their feet have to respect.
const forward = new T.Vector3(),
  from = new T.Vector3(),
  aim = new T.Quaternion(),
  start = new T.Quaternion(),
  turned = new T.Matrix4(),
  up = new T.Vector3(0, 1, 0),
  eyeAt = new T.Vector3(),
  extent = new T.Box3()

export function heading({ yaw, pitch }, into = forward) {
  return into.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
}

/** Take the camera from wherever the overhead view left it. blend 1 is inside. */
export function takeEye(camera, eye, aspect) {
  const { blend = 1 } = eye
  const wide = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) / camera.zoom)
  start.copy(camera.quaternion)
  from.copy(camera.position)
  heading(eye)
  eyeAt.set(eye.x, eye.y, eye.z)
  aim.setFromRotationMatrix(turned.lookAt(eyeAt, forward.add(eyeAt), up))
  const fov = ((eye.fov ?? 64) * Math.PI) / 180
  if (camera.view?.enabled) camera.clearViewOffset()
  camera.aspect = aspect
  camera.near = blend < 1 ? 0.1 : 0.05
  camera.zoom = 1
  camera.fov = ((wide + (fov - wide) * blend) * 180) / Math.PI
  // Drop first, then arrive level: the path stays above the desks.
  const across = 1 - (1 - blend) ** 2
  camera.position.set(
    from.x + (eye.x - from.x) * across,
    from.y + (eye.y - from.y) * blend,
    from.z + (eye.z - from.z) * across,
  )
  camera.quaternion.slerpQuaternions(start, aim, blend * blend * (3 - 2 * blend))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
}

export function groundParts(root, skip) {
  const parts = []
  // Beams overhead never touch anyone, and there are a lot of them.
  const near = (o) => {
    if (o.isInstancedMesh) return true
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    const { min, max } = extent.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
    return min.y <= headroom + highestFloor && max.y >= lowest
  }
  root.updateMatrixWorld(true)
  const visit = (o) => {
    if (skip.has(o) || !o.visible) return
    if (o.userData.unfelt) return
    if (o.isMesh && !o.isSkinnedMesh && near(o)) {
      const { attributes, index } = o.geometry
      const part = { position: attributes.position.array, index: index?.array, water: o.name === 'Garden water' }
      if (o.isInstancedMesh) {
        const one = new T.Matrix4()
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, one)
          parts.push({ ...part, matrix: one.premultiply(o.matrixWorld).toArray() })
        }
      } else parts.push({ ...part, matrix: o.matrixWorld.elements })
    }
    for (const child of o.children) visit(child)
  }
  visit(root)
  return parts
}

export function walkScene(floorRoot, dispose, scene, surfaces) {
  let shell, shellKey, ceiling, ceilingKey
  const remembered = groundMemory()
  function drop(part) {
    part?.removeFromParent()
    if (part) dispose(part)
  }
  return {
    hold: walkHands(scene),
    /** Everything that stands still. People, chairs and sliding doors are asked for each frame. */
    survey(plan, skip, garden, car) {
      const area = {
        x0: -plan.width / 2 - 2,
        x1: plan.width / 2 + plan.extension + 2,
        z0: -plan.depth / 2 - 0.5,
        z1: plan.depth / 2 + 4.5,
      }
      if (garden) {
        area.x0 = Math.min(area.x0, garden.area.x0)
        area.z1 = Math.max(area.z1, garden.area.z1)
      }
      const parts = groundParts(floorRoot, new Set([...skip, shell, ceiling]))
      if (shell) parts.push(...groundParts(shell, new Set()))
      // Its doors only exist on the way, and they open before anyone gets out.
      if (car) parts.push(...groundParts(car, new Set(car.children.filter((o) => o.name === 'Lift doors'))))
      return remembered(area, parts, garden?.height, surveyGround)
    },
    enclose(plan, region, on) {
      const key = on && (plan.headquarters || !plan.telescope) && [plan.width, plan.depth, plan.form, plan.headquarters && [plan.floor > 0, !!plan.telescope], plan.frontage?.edge, plan.extension, region].join('/')
      if (key !== shellKey) {
        drop(shell)
        shell = key ? walkShell(plan, region, surfaces) : undefined
        shellKey = key
        if (shell) floorRoot.add(shell)
      }
    },
    /** Only the top floor looks up at the sky. */
    cover(plan, region, on) {
      const key = on && shell && shellKey
      if (key !== ceilingKey) {
        drop(ceiling)
        ceiling = undefined
        if (key) {
          const { rooms } = shellPlan(plan)
          // The storey above reaches a little further than the glass doors.
          const [studio, ...others] = rooms
          ceiling = walkCeiling([{ ...studio, z1: studio.z1 + 0.28 }, ...others], region, surfaces, plan.headquarters)
          floorRoot.add(ceiling)
        }
        ceilingKey = key
      }
      const roof = shell?.getObjectByName('Open roof')
      if (roof) roof.visible = !ceiling
    },
    /** The roof waits until the camera has come down through it. */
    show(on) {
      for (const part of [shell, ceiling]) if (part) part.visible = on
    },
  }
}
