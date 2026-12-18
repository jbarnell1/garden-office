import * as T from './three.js'
import { surface } from './atelier.js'
import { atelierKit } from './atelier-kit.js'
import { RoundedBoxGeometry } from './merge.js'
import { grooves, sleeve } from './stereo-art.js'

const first = [
  ['cascadia', 0x319a7c],
  ['socal', 0xef6c44],
  ['atlantic', 0x357eb6],
]
const second = [
  ['kyoto', 0xc36055],
  ['venice', 0x356f76],
  ['cape', 0xd58086],
]
const brass = 0xd89548,
  gold = 0xffdc88,
  cream = 0xffedcc
const walnut = 0x8c4c32,
  honey = 0xd78750,
  sea = 0x2b6563,
  ink = 0x242c36
const tau = Math.PI * 2
const controls = new WeakMap()
const location = (plan) => new T.Vector3(-0.56, 0.519, -plan.depth / 2 + 0.307)

// Fixed to the left end of the fitted gallery cabinet, clear of the
// interchangeable prop and even the smallest planning board's chalk rail.
export function stereoView(plan) {
  const at = location(plan)
  at.y += 0.126
  return { at, az: 0.103, el: 0.49, halfWidth: 0.609, halfHeight: 0.34 }
}

function kit() {
  const { add, bake } = atelierKit()
  const box = (w, h, d, ink, ...p) => add(new T.BoxGeometry(w, h, d), ink, ...p)
  const soft = (w, h, d, r, ink, ...p) => add(new RoundedBoxGeometry(w, h, d, 1, r), ink, ...p)
  const disc = (r, h, ink, ...p) =>
    add(new T.CylinderGeometry(r, r, h, r > 0.1 ? 64 : r > 0.028 ? 32 : 16), ink, ...p)
  const mesh = () => {
    const result = bake()
    result.castShadow = false
    result.material.roughness = 0.56
    return result
  }
  return { add, box, soft, disc, mesh }
}

const platterX = -0.345,
  platterZ = -0.005
const powerX = -0.424,
  volumeX = -0.165
function cabinet() {
  const { box, soft, disc, mesh } = kit()
  // Short tapered feet, a stepped walnut plinth and brass pinstripe.
  for (const x of [-0.44, -0.145, 0.435])
    for (const z of [-0.092, 0.095]) {
      disc(0.024, 0.018, ink, x, 0.009, z)
      disc(0.026, 0.009, brass, x, 0.018, z)
    }
  soft(0.984, 0.036, 0.269, 0.011, walnut, 0, 0.034, 0)
  box(0.974, 0.005, 0.268, brass, 0, 0.047, 0)
  soft(0.982, 0.022, 0.268, 0.007, honey, 0, 0.059, 0)
  soft(0.398, 0.071, 0.274, 0.014, walnut, -0.294, 0.067, 0)
  soft(0.397, 0.041, 0.271, 0.011, honey, -0.294, 0.104, 0)
  soft(0.38, 0.009, 0.253, 0.004, sea, -0.294, 0.127, 0)
  soft(0.372, 0.079, 0.019, 0.008, cream, -0.293, 0.074, 0.135)
  soft(0.354, 0.067, 0.012, 0.005, sea, -0.293, 0.074, 0.141)
  // A slatted fabric grille between the two knobs.
  soft(0.164, 0.052, 0.012, 0.005, ink, -0.294, 0.073, 0.145)
  for (let i = -8; i <= 8; i++)
    box(0.004, 0.045, 0.004, i % 2 ? brass : honey, -0.294 + 0.009 * i, 0.073, 0.152)
  for (const x of [powerX, volumeX]) disc(0.039, 0.009, brass, x, 0.074, 0.148, Math.PI / 2)
  disc(0.121, 0.011, ink, platterX, 0.137, platterZ)
  disc(0.12, 0.004, gold, platterX, 0.143, platterZ)
  disc(0.119, 0.006, ink, platterX, 0.148, platterZ)
  disc(0.005, 0.015, cream, platterX, 0.16, platterZ)
  disc(0.027, 0.022, ink, -0.15, 0.142, -0.072)
  disc(0.022, 0.015, brass, -0.15, 0.159, -0.072)
  box(0.011, 0.036, 0.014, brass, -0.15, 0.15, 0.046)
  box(0.03, 0.006, 0.015, cream, -0.15, 0.168, 0.046)
  // The rack's brass lip leaves every cover in full view.
  soft(0.577, 0.028, 0.119, 0.006, walnut, 0.197, 0.078, 0.024)
  box(0.57, 0.017, 0.084, honey, 0.197, 0.091, 0.016)
  for (let i = 0; i < 3; i++) {
    const x = 0.007 + 0.19 * i
    box(0.174, 0.061, 0.012, walnut, x, 0.125, 0.02)
    box(0.048, 0.04, 0.008, brass, x, 0.122, 0.032)
  }
  for (let i = 0; i < 4; i++) box(0.007, 0.064, 0.091, brass, -0.089 + i * 0.19, 0.115, 0.022)
  box(0.576, 0.034, 0.013, honey, 0.197, 0.103, 0.079)
  box(0.572, 0.005, 0.014, gold, 0.197, 0.119, 0.079)
  // A continuous fine grain across the walnut case and matching ledge.
  const part = mesh()
  const points = part.geometry.attributes.position
  const uv = new T.BufferAttribute(new Float32Array(2 * points.count), 2)
  for (let i = 0; i < points.count; i++)
    uv.setXY(i, 1.6 * points.getX(i), 4 * (points.getY(i) - points.getZ(i)))
  part.geometry.setAttribute('uv', uv)
  part.material.map = surface(true, 128)
  return part
}

// A small falloff beneath the feet keeps the case grounded even at
// night. This never needs to invalidate the room's static shadow map.
function contact() {
  const plane = new T.PlaneGeometry(1.022, 0.28, 32, 8)
  const points = plane.attributes.position
  const colors = new T.BufferAttribute(new Float32Array(4 * points.count), 4)
  for (let i = 0; i < points.count; i++) {
    const x = T.MathUtils.smoothstep(Math.abs(points.getX(i)), 0.443, 0.511)
    const y = T.MathUtils.smoothstep(Math.abs(points.getY(i)), 0.082, 0.14)
    colors.setXYZW(i, 0.08, 0.033, 0.018, (1 - x) * (1 - y) * 0.47)
  }
  plane.setAttribute('color', colors)
  const shadow = new T.Mesh(
    plane,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.001
  return shadow
}

function powerButton() {
  const { add, disc, soft, mesh } = kit()
  disc(0.034, 0.009, ink, 0, 0, 0, Math.PI / 2)
  add(
    new T.TorusGeometry(0.02, 0.0037, 7, 32, Math.PI * 1.61),
    cream,
    0,
    -0.002,
    0.005,
    0,
    0,
    Math.PI * 0.695,
  )
  soft(0.007, 0.025, 0.006, 0.002, cream, 0, 0.013, 0.006)
  const part = mesh()
  part.name = 'power'
  part.position.set(powerX, 0.074, 0.156)
  return part
}

function volumeDial() {
  const { disc, box, mesh } = kit()
  disc(0.033, 0.016, walnut, 0, 0, 0, Math.PI / 2)
  for (let i = 0; i < 24; i++) {
    const angle = (i * tau) / 24
    box(0.0025, 0.006, 0.012, brass, 0.031 * Math.sin(angle), 0.031 * Math.cos(angle), 0.002, 0, 0, -angle)
  }
  disc(0.03, 0.009, cream, 0, 0, 0.009, Math.PI / 2)
  box(0.005, 0.021, 0.003, sea, 0, 0.018, 0.014)
  const part = mesh()
  part.name = 'volume'
  part.position.set(volumeX, 0.074, 0.16)
  return part
}

function tonearm() {
  const { add, disc, box, mesh } = kit()
  const bend = new T.CatmullRomCurve3(
    [
      [0, 0, -0.038],
      [0, 0, 0.096],
      [-0.001, 0, 0.12],
      [-0.015, 0, 0.15],
    ].map((p) => new T.Vector3(...p)),
  )
  add(new T.TubeGeometry(bend, 14, 0.005, 8), gold, 0, 0, 0)
  disc(0.015, 0.025, ink, 0, 0, -0.025, Math.PI / 2)
  disc(0.016, 0.006, brass, 0, 0, -0.03, Math.PI / 2)
  disc(0.017, 0.02, cream, 0, 0, 0)
  disc(0.007, 0.003, brass, 0, 0.011, 0)
  box(0.024, 0.017, 0.037, brass, -0.016, -0.002, 0.148, 0, -0.52)
  box(0.022, 0.008, 0.027, ink, -0.016, -0.013, 0.148, 0, -0.52)
  disc(0.002, 0.006, gold, -0.018, -0.02, 0.151)
  const part = mesh()
  part.name = 'tonearm'
  part.rotation.order = 'YXZ'
  part.position.set(-0.15, 0.174, -0.072)
  return part
}

function label() {
  const { disc, add, mesh } = kit()
  disc(0.043, 0.002, 0xffffff, 0, 0, 0)
  for (const r of [0.013, 0.036])
    add(new T.RingGeometry(r, r + 0.002, 36), 0x9c7f70, 0, 0.0015, 0, -Math.PI / 2)
  for (const s of [1, -1]) {
    const leaf = new T.Shape()
    leaf.moveTo(0, 0)
    leaf.quadraticCurveTo(0.012 * s, -0.003, 0.015 * s, 0.009)
    leaf.quadraticCurveTo(0.002 * s, 0.01, 0, 0)
    add(new T.ShapeGeometry(leaf, 6), 0x584439, 0.001 * s, 0.0016, 0.027, -Math.PI / 2)
  }
  for (let i = 0; i < 3; i++) disc(0.003 - i * 0.0005, 0.002, 0x664c37, -0.01 + i * 0.01, 0.001, -0.023)
  const part = mesh()
  part.name = 'disc'
  part.position.set(platterX, 0.153, platterZ)
  return part
}

function jacket(region, i) {
  const map = sleeve(region)
  const paper = new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.18,
    roughness: 0.9,
  })
  const shape = new T.BoxGeometry(0.18, 0.18, 0.012)
  for (let j = 0; j < shape.attributes.uv.count; j++)
    if (shape.attributes.normal.getZ(j) === 0) shape.attributes.uv.setX(j, 0.015)
  const cover = new T.Mesh(shape, paper)
  cover.name = region
  cover.position.set(0.007 + i * 0.19, 0.19, 0.025)
  cover.rotation.x = -0.23
  return cover
}

export function createStereo(plan) {
  const root = new T.Group()
  root.name = 'garden-stereo'
  root.position.copy(location(plan))
  const press = new T.Mesh(
    new T.CircleGeometry(0.118, 64),
    new T.MeshBasicMaterial({ map: grooves(), toneMapped: false }),
  )
  press.rotation.x = -Math.PI / 2
  press.position.set(platterX, 0.1517, platterZ)
  const power = powerButton(),
    volume = volumeDial(),
    disc = label(),
    arm = tonearm()
  const jackets = first.map(([region], i) => jacket(region, i))
  root.add(cabinet(), contact(), press, disc, arm, power, volume, ...jackets)
  controls.set(root, {
    targets: [power, ...jackets, volume],
    power,
    volume,
    disc,
    arm,
    jackets,
    time: 0,
    cue: 0,
    lifts: [1, 0, 0],
  })
  updateStereo(root, { motion: false })
  return root
}

// Reversing mid-movement retraces the same arc, without snapping to
// either end. Return whether another frame is needed after a change.
function approach(value, selected, step) {
  return T.MathUtils.clamp(value + (selected ? step : -step), 0, 1)
}

export const stereoTargets = (root) => controls.get(root)?.targets ?? []
export function updateStereo(
  group,
  { power = false, record = 'cascadia', sideB = false, volume = 0.5, motion = true, time = 0 } = {},
) {
  const deck = controls.get(group)
  if (!deck) return false
  const elapsed = Math.max(0, time - deck.time)
  deck.time = time
  const changedPower = deck.on !== power
  const changedRecord = deck.record !== record || deck.sideB !== sideB
  if (changedPower) {
    deck.on = power
    deck.power.material.emissive.setHex(power ? 0x119966 : 0)
  }
  if (changedRecord) {
    deck.record = record
    deck.sideB = sideB
    const bank = second.some(([id]) => id === record) ? second : first
    for (const [i, jacket] of deck.jackets.entries()) {
      const id = bank[i][0]
      if (jacket.name === id) continue
      jacket.name = id
      const paper = jacket.material
      paper.map.dispose()
      paper.map = paper.emissiveMap = sleeve(id)
    }
    deck.selected = Math.max(
      0,
      bank.findIndex(([id]) => id === record),
    )
    deck.disc.material.color.setHex(
      sideB ? [0xe0ac53, 0x428f98, 0xd87160][deck.selected] : bank[deck.selected][1],
    )
  }
  deck.volume.rotation.z = (0.5 - T.MathUtils.clamp(volume, 0, 1)) * 4.65
  if (deck.spinning && power && motion)
    deck.disc.rotation.y = (deck.disc.rotation.y - (elapsed * tau * 5) / 9) % tau
  deck.spinning = power && motion
  if (!changedPower && !changedRecord && !deck.moving) return false

  const armStep = !motion ? 1 : changedPower ? 0 : elapsed / 0.39
  deck.cue = approach(deck.cue, power, armStep)
  deck.arm.rotation.y = -0.64 * T.MathUtils.smoothstep(deck.cue, 0.15, 0.85)
  deck.arm.rotation.x = -0.142 * Math.sin(Math.PI * deck.cue)
  deck.moving = deck.cue !== Number(power)
  const liftStep = !motion ? 1 : changedRecord ? 0 : elapsed / 0.29
  for (let i = 0; i < deck.jackets.length; i++) {
    const selected = i === deck.selected
    deck.lifts[i] = approach(deck.lifts[i], selected, liftStep)
    const lift = T.MathUtils.smoothstep(deck.lifts[i], 0, 1)
    deck.jackets[i].position.y = 0.19 + 0.022 * lift
    deck.jackets[i].material.emissiveIntensity = 0.12 + 0.17 * lift
    if (deck.lifts[i] !== Number(selected)) deck.moving = true
  }
  return deck.moving
}
