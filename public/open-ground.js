import * as T from './three.js'

// Ground nobody has built on yet. The building that would stand here is
// already there as a pale outline. It comes into focus while someone looks.
const faint = 0.5
const clear = 0.9

/** @param {T.Group} group a finished house and its island */
export function openGround(group) {
  const veils = []
  const meshes = group.children.filter((child) => child.isMesh)
  for (const mesh of meshes) {
    // Draw the nearest surface only. Without this the far walls and every
    // window behind them would show through as a tangle of lines.
    const mask = new T.MeshBasicMaterial({ colorWrite: false, transparent: true, side: mesh.material.side })
    const front = mesh.isInstancedMesh
      ? new T.InstancedMesh(mesh.geometry, mask, mesh.count)
      : new T.Mesh(mesh.geometry, mask)
    if (mesh.isInstancedMesh) front.instanceMatrix = mesh.instanceMatrix
    front.renderOrder = 1
    group.add(front)
    mesh.renderOrder = 2
    mesh.castShadow = mesh.receiveShadow = false
    Object.assign(mesh.material, { transparent: true, opacity: faint, depthWrite: false })
    mesh.material.emissive.set(0xe8f6ee)
    veils.push(mesh.material)
  }
  let shown = 0
  return {
    // A still picture jumps to its end state. Otherwise it takes a breath.
    pose(looking, dt, motion) {
      const goal = looking ? 1 : 0
      shown = motion ? shown + (goal - shown) * Math.min(1, dt * 5.5) : goal
      if (Math.abs(goal - shown) < 0.004) shown = goal
      const ease = shown * shown * (3 - 2 * shown)
      for (const material of veils) {
        material.opacity = faint + (clear - faint) * ease
        material.emissiveIntensity = 0.16 * (1 - ease)
      }
      group.position.y = -0.4 * (1 - ease)
      return shown !== goal
    },
  }
}

// Four stakes and a line mark the plot, whatever the weather.
export function survey(kit) {
  const corners = [
    [-7.3, -5.1],
    [7.3, -5.1],
    [7.3, 5.6],
    [-7.3, 5.6],
  ]
  for (const [i, [x, z]] of corners.entries()) {
    const [u, v] = corners[(i + 1) % 4]
    kit.box(0xb9774c, x, -0.55, z, 0.2, 2.7, 0.2)
    kit.box(0xffebc1, x, 0.86, z, 0.25, 0.16, 0.25)
    const length = Math.hypot(u - x, v - z)
    kit.box(0xf0dcb0, (x + u) / 2, 0.52, (z + v) / 2, length, 0.055, 0.055, 0, i % 2 ? Math.PI / 2 : 0)
  }
  kit.box(0xb9774c, 7.3, 1.35, 5.6, 0.12, 1.9, 0.12)
  kit.box(0xe5815f, 7.95, 1.98, 5.6, 1.2, 0.6, 0.05)
}
