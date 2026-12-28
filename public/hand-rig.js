import * as T from './three.js'
import { boneOf, digits, nailForm } from './hand-form.js'

// A jointed hand for close up: sixteen bones under one skin, with nails and
// creases. Colours come from the same skin tones as everyone in the office.
const flat = new T.Vector3(1, 1, 1)

// Fine lines, knuckle folds and a soft light through the edges. The folds are
// laid out in the hand's own resting shape, so they travel with the skin.
function skinMaterial(shades) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glow = shades.glow
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 crease;\nvarying vec3 vCrease;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrease = crease;\nvRest = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vCrease;
varying vec3 vRest;
uniform vec3 glow;
float speck(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float grain(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(speck(i), speck(i + vec3(1,0,0)), f.x), mix(speck(i + vec3(0,1,0)), speck(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(speck(i + vec3(0,0,1)), speck(i + vec3(1,0,1)), f.x), mix(speck(i + vec3(0,1,1)), speck(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float line(float at, float width) { return exp(-at * at / (width * width)); }
float folds() {
  float back = smoothstep(.1, .7, vCrease.y), under = smoothstep(.1, .7, -vCrease.y);
  // No two folds are quite straight.
  float s = vCrease.x + (grain(vRest * 210.) - .5) * .0013;
  float knuckle = line(s + .0031, .00062) * .5 + line(s + .0011, .00072) + line(s - .0011, .00068) * .85 + line(s - .003, .0006) * .4;
  float bend = line(s, .0008);
  return (knuckle * back + bend * under) * vCrease.z;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float fold = folds();
float mottle = grain(vRest * 95.) * .6 + grain(vRest * 260.) * .4;
diffuseColor.rgb *= (1. - fold * .13) * (.965 + mottle * .07);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float near = 1. - smoothstep(.35, .8, length(vViewPosition));
  float relief = (-fold * .00019 + grain(vRest * vec3(900., 900., 620.)) * .00005) * near;
  vec3 across = dFdx(-vViewPosition), upward = dFdy(-vViewPosition);
  vec3 r1 = cross(upward, normal), r2 = cross(normal, across);
  float area = dot(across, r1);
  vec3 slope = sign(area) * (dFdx(relief) * r1 + dFdy(relief) * r2);
  normal = normalize(abs(area) * normal - slope);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += glow * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.4);`,
      )
  }
  return material
}

const mixed = new T.Color(), warm = new T.Color(), pale = new T.Color()
const rose = new T.Color().setRGB(0.86, 0.53, 0.38)
/** 0 for light skin, 1 for the deepest. */
const depth = ({ r, g, b }) => 1 - T.MathUtils.smoothstep(0.2126 * r + 0.7152 * g + 0.0722 * b, 0.08, 0.36)
export function paint(colors, form, tone) {
  const skin = new T.Color(tone)
  const { r, g, b } = skin
  const deep = depth(skin)
  // A palm is a lighter shade of the same skin, never a colour of its own.
  // Knuckles and tips are warmer, less so on deep skin, where red turns to brick.
  pale.copy(skin).lerp(rose, 0.34 - deep * 0.12)
  warm.setRGB(r * (1.02 - deep * 0.08), g * (0.76 + deep * 0.12), b * (0.7 + deep * 0.16))
  const { position, normal, crease, count } = form
  for (let n = 0; n < count; n++) {
    const y = normal[n * 3 + 1], z = position[n * 3 + 2]
    // The change is gradual, all the way round the side of the hand.
    const under = T.MathUtils.smoothstep(-y, -0.35, 0.95)
    let blush = crease[n * 3 + 2] * 0.42
    for (const { joints } of digits) {
      const tip = joints[3], knuckle = joints[0]
      const at = (p, reach) => Math.exp(-((position[n * 3] - p[0]) ** 2 + (position[n * 3 + 1] - p[1]) ** 2 + (z - p[2]) ** 2) / reach ** 2)
      blush += at(tip, 0.014) * 0.5 + at(knuckle, 0.0115) * 0.38 * (y > 0 ? 1 : 0.2)
    }
    mixed.copy(skin).lerp(pale, under * 0.85).lerp(warm, Math.min(0.75, blush))
    mixed.toArray(colors, n * 3)
  }
}

/** Cuff ribs, a hem and a few soft folds, along the arm out of the picture. */
function sleeve() {
  const curve = new T.CatmullRomCurve3([[0.002, -0.002, 0.026], [0.006, -0.002, 0.07], [0.022, 0.008, 0.16], [0.075, 0.04, 0.36]].map((p) => new T.Vector3(...p)))
  const around = 168, long = 110
  const position = [], color = [], index = []
  const knit = new T.Color(0xefe0c2), wool = new T.Color(0xc4693c), c = new T.Color()
  const at = new T.Vector3(), way = new T.Vector3(), side = new T.Vector3(1, 0, 0), up = new T.Vector3()
  for (let r = 0; r <= long; r++) {
    // Turn the first rows inward, so the cuff has an edge.
    const lip = r < 5 ? r : 5
    const t = Math.max(0, r - 5) / (long - 5)
    curve.getPointAt(t, at)
    curve.getTangentAt(t, way)
    up.crossVectors(way, side).normalize()
    const cuff = t < 0.17
    const past = Math.max(0, t - 0.17)
    const body = cuff ? 0.0288 + 0.0014 * Math.sin((t / 0.17) * Math.PI) : 0.0325 + 0.0075 * (1 - Math.exp(-past * 30)) + past * 0.017
    for (let a = 0; a <= around; a++) {
      const u = (a / around) * Math.PI * 2
      const rib = cuff ? 0.0007 * Math.cos(u * 28) : 0.00022 * Math.cos(u * 84) * Math.sin(past * 900)
      const slack = cuff ? 0 : (0.0017 * Math.sin(past * 62 + 1.4 * Math.sin(u)) + 0.0011 * Math.sin(past * 118 + u * 2)) * Math.exp(-past * 4)
      const radius = body + rib + slack - (5 - lip) ** 2 * 0.00022
      const x = Math.cos(u) * radius, y = Math.sin(u) * radius * 0.88
      position.push(at.x + side.x * x + up.x * y, at.y + side.y * x + up.y * y, at.z + side.z * x + up.z * y)
      c.copy(cuff ? knit : wool).multiplyScalar(cuff ? 0.9 + 0.1 * Math.cos(u * 28) : 0.97 + slack * 26)
      color.push(c.r, c.g, c.b)
    }
  }
  const w = around + 1
  for (let r = 0; r < long; r++) for (let a = 0; a < around; a++) {
    const i = r * w + a
    index.push(i, i + 1, i + w, i + 1, i + w + 1, i + w)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide }))
}

/**
 * @param {object} form from sculptHand
 * @param {boolean} left mirror it
 */
export function handRig(form, left) {
  const s = left ? -1 : 1
  const mirror = (list, size) => (left ? list.map((v, i) => (i % size ? v : -v)) : list)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(mirror(form.position, 3), 3))
  g.setAttribute('normal', new T.BufferAttribute(mirror(form.normal, 3), 3))
  g.setAttribute('skinIndex', new T.BufferAttribute(form.skinIndex, 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(form.skinWeight, 4))
  g.setAttribute('crease', new T.BufferAttribute(form.crease, 3))
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(form.count * 3), 3))
  g.setIndex(new T.BufferAttribute(left ? form.index.map((v, i, all) => (i % 3 ? all[i % 3 === 1 ? i + 1 : i - 1] : v)) : form.index, 1))

  // Each bone looks down its own length. Bending is always a turn about x.
  const wrist = new T.Bone()
  const bones = [wrist]
  const rest = []
  const place = new T.Matrix4()
  digits.forEach(({ joints }, i) => {
    let parent = wrist
    for (let j = 0; j < 3; j++) {
      const from = new T.Vector3(...joints[j]), to = new T.Vector3(...joints[j + 1])
      from.x *= s
      to.x *= s
      const back = from.clone().sub(to).normalize()
      // The thumb faces across the palm, so it folds toward the fingers.
      const top = i === 4 ? new T.Vector3(-0.62 * s, 0.78, 0) : new T.Vector3(0, 1, 0)
      const side = top.cross(back).normalize()
      place.makeBasis(side, back.clone().cross(side), back).setPosition(from)
      const bone = new T.Bone()
      bone.name = digits[i].name + j
      const world = place.clone()
      const local = parent === wrist ? world : parent.userData.world.clone().invert().multiply(world)
      local.decompose(bone.position, bone.quaternion, flat.set(1, 1, 1))
      bone.userData.world = world
      rest.push(bone.quaternion.clone())
      parent.add(bone)
      bones.push(bone)
      parent = bone
    }
  })
  const glow = { value: new T.Color() }
  const mesh = new T.SkinnedMesh(g, skinMaterial({ glow }))
  mesh.frustumCulled = false
  mesh.add(wrist)
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))

  const nail = new T.MeshStandardMaterial({ roughness: 0.3 })
  digits.forEach(({ radii, joints }, i) => {
    const tip = bones[boneOf(i, 2)]
    const length = new T.Vector3(...joints[3]).distanceTo(new T.Vector3(...joints[2]))
    const wide = radii[3] * 0.8, long = radii[3] * (i === 4 ? 1.75 : 1.68)
    const { position, index } = nailForm(wide, long)
    const plate = new T.BufferGeometry()
    plate.setAttribute('position', new T.BufferAttribute(position, 3))
    plate.setIndex(index)
    plate.computeVertexNormals()
    const shown = new T.Mesh(plate, nail)
    // Rooted in the skin at the cuticle, clear of it at the free edge.
    shown.position.set(0, radii[3] * 0.65, -(length + radii[3] * 0.8 - long))
    shown.rotation.x = -0.16
    tip.add(shown)
  })
  const root = new T.Group()
  root.add(mesh, sleeve())
  const turn = new T.Quaternion()
  const euler = new T.Euler()
  /** Bend one joint: curl toward the palm, spread away from the middle finger. */
  function bend(digit, joint, curl, spread = 0, roll = 0) {
    const i = boneOf(digit, joint)
    bones[i].quaternion.copy(rest[i - 1]).multiply(turn.setFromEuler(euler.set(-curl, spread * s, roll * s)))
  }
  return {
    root,
    mesh,
    bones,
    bend,
    tone(value) {
      const { color } = g.attributes
      paint(color.array, form, value)
      color.needsUpdate = true
      const skin = new T.Color(value)
      const deep = depth(skin)
      nail.color.copy(skin).lerp(new T.Color(0xffc9bb), 0.55 - deep * 0.2)
      glow.value.copy(skin).lerp(new T.Color(0xff7a50), 0.35 - deep * 0.25).multiplyScalar(0.09)
    },
    /** Close each joint until the pad of the finger rests on a round thing. */
    wrap(axis, along, radius, only = [0, 1, 2, 3], limit = 1.5) {
      const p = new T.Vector3()
      const gap = (i, j) => {
        root.updateMatrixWorld(true)
        const bone = bones[boneOf(i, j)]
        const { joints, radii } = digits[i]
        const l = new T.Vector3(...joints[j + 1]).distanceTo(new T.Vector3(...joints[j]))
        p.set(0, 0, -l).applyMatrix4(bone.matrixWorld).sub(axis)
        p.addScaledVector(along, -p.dot(along))
        return p.length() - radius - radii[j + 1] * 0.94
      }
      const found = []
      for (const i of only) for (let j = 0; j < 3; j++) {
        let open = -0.25, shut = limit
        for (let n = 0; n < 15; n++) {
          const mid = (open + shut) / 2
          bend(i, j, mid)
          if (gap(i, j) > 0) open = mid
          else shut = mid
        }
        bend(i, j, open)
        found.push([i, j, open])
      }
      return found
    },
  }
}
