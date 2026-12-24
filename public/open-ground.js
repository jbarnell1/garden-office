import * as T from './three.js'
import { spring } from './spring.js'

// Ground nobody has built on yet. The building that would stand here is
// already there as a pale outline. While someone looks, colour rises through
// it like water filling a glass, and it drains away when they move on.
const faint = 0.5
const clear = 0.94

// The surface sits at a height in the plot's own space. Its waves grow with
// the speed of the fill and settle as it slows.
const varyings = 'varying vec3 poured;\n'
const uniforms = 'uniform float level,slosh,swell;\n'
const surface = `
  float wave = slosh * (.62*sin(poured.x*.82+swell*4.1) + .34*sin(poured.z*1.3-swell*5.3) + .16*sin((poured.x+poured.z)*2.4+swell*7.));
  float depth = level + wave - poured.y;
  float wet = smoothstep(-.07, .07, depth);
  vec3 dry = mix(gl_FragColor.rgb, vec3(.8,.93,.87), .34);
  // New colour arrives tinted by the water that carried it.
  vec3 full = mix(gl_FragColor.rgb, vec3(.3,.72,.68), .5 * exp(-1.15*max(depth,0.)) * step(.001, slosh));
  float line = (1.-smoothstep(.05,.17,abs(depth-.05))) * smoothstep(0.,.12,slosh);
  gl_FragColor.rgb = mix(mix(dry, full, wet), vec3(.97,1.,.93), line*.85);
  gl_FragColor.a = max(mix(${faint.toFixed(2)}, ${clear.toFixed(2)}, wet), line*.95);
`

/** @param {T.Group} group a finished house and its island */
export function openGround(group) {
  const water = { level: { value: 0 }, slosh: { value: 0 }, swell: { value: 0 } }
  const meshes = group.children.filter((child) => child.isMesh)
  const bounds = new T.Box3().setFromObject(group)
  const low = -1.9,
    high = bounds.max.y + 1.1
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
    Object.assign(mesh.material, { transparent: true, opacity: 1, depthWrite: false })
    mesh.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, water)
      shader.vertexShader =
        varyings +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
  vec4 place = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    place = instanceMatrix * place;
  #endif
  poured = place.xyz;`,
        )
      shader.fragmentShader =
        varyings +
        uniforms +
        shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>' + surface)
    }
    mesh.material.customProgramCacheKey = () => 'open-ground'
  }
  const fill = spring({ duration: 1.25, bounce: 0.2 })
  return {
    // A still picture jumps to its end state. Otherwise it pours.
    pose(looking, dt, motion) {
      const goal = looking ? 1 : 0
      const moving = fill.step(goal, dt, motion)
      water.level.value = low + (high - low) * fill.value
      water.slosh.value = moving ? Math.min(0.62, Math.abs(fill.speed) * 0.42) : 0
      water.swell.value += dt
      group.position.y = -0.4 * (1 - Math.min(1, Math.max(0, fill.value)))
      return moving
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
