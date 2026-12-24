import * as T from './three.js'
import { spring } from './spring.js'
import { budVase } from './desk-objects.js'

// A lamp warms while a desk has something to read. The bud in the vase opens
// after checks pass and droops after they fail. Each eases from wherever it is.
const count = 48,
  burst = 16,
  life = 2.8

// Light fades with distance from the middle. No canvas, so it runs in tests.
function softness() {
  const size = 64,
    data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) / size - 0.5,
      y = (Math.floor(i / size) + 0.5) / size - 0.5
    const fade = Math.max(0, 1 - 2 * Math.hypot(x, y))
    data.set([255, 255, 255, 255 * fade * fade * (3 - 2 * fade)], i * 4)
  }
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Two lamps are opal domes and two are jointed task lights.
const bulbs = [
  [0.666, 1.024, 0.202],
  [0.571, 1.045, 0.15],
  [0.571, 1.045, 0.15],
  [0.666, 1.024, 0.202],
]
const flower = [budVase[0], budVase[1] + 0.3, budVase[2]]

export function deskSignals(seats = 6) {
  const root = new T.Group()
  root.name = 'Desk signals'
  const map = softness()
  const glow = (color) =>
    new T.MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
  const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const sets = Array.from({ length: seats }, () => {
    const pool = new T.Mesh(flat, glow(0xffb347))
    const halo = new T.Sprite(
      new T.SpriteMaterial({ map, color: 0xffc061, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    )
    pool.visible = halo.visible = false
    root.add(pool, halo)
    return { pool, halo, lit: spring({ duration: 0.9, bounce: 0.3 }), mood: spring({ duration: 0.8, bounce: 0.35 }), id: undefined }
  })
  const petals = new T.InstancedMesh(
    new T.SphereGeometry(0.05, 8, 6).scale(1, 0.24, 0.62),
    new T.MeshLambertMaterial({ emissive: 0x4a2a20 }),
    count,
  )
  petals.frustumCulled = false
  petals.visible = false
  const tints = [0xef8068, 0xffcf6b, 0xf39aa8, 0xffe9cf].map((c) => new T.Color(c))
  for (let i = 0; i < count; i++) petals.setColorAt(i, tints[i % tints.length])
  root.add(petals)
  const flights = []
  let next = 0
  const matrix = new T.Matrix4(),
    place = new T.Vector3(),
    size = new T.Vector3(),
    spin = new T.Quaternion(),
    turn = new T.Euler()

  function fly(dt, motion) {
    if (!motion) flights.length = 0
    for (const f of flights) f.age += dt
    while (flights.length && flights[0].age >= life) flights.shift()
    petals.visible = flights.length > 0
    if (!petals.visible) return false
    size.setScalar(0)
    for (let i = 0; i < count; i++) petals.setMatrixAt(i, matrix.makeScale(0, 0, 0))
    for (const { at, age, from } of flights)
      for (let i = 0; i < burst; i++) {
        const t = Math.min(1, Math.max(0, (age - (i % 5) * 0.05) / (life - 0.25)))
        const around = i * 2.4,
          out = 1 - (1 - t) ** 3
        const reach = (0.16 + 0.3 * ((i * 7) % 10) * 0.1) * out
        place.set(
          at[0] + reach * Math.cos(around) + 0.05 * Math.sin(5 * t + i),
          // Up quickly, then a slow drift back towards the desk.
          at[1] + (0.42 + 0.05 * (i % 6)) * out * (1.35 - 0.7 * t),
          at[2] + reach * Math.sin(around),
        )
        turn.set(4 * t + i, around + 2 * t, 3 * t)
        size.setScalar(Math.min(1, t * 9) * (1 - Math.max(0, (t - 0.62) / 0.38)))
        petals.setMatrixAt(from + i, matrix.compose(place, spin.setFromEuler(turn), size))
      }
    petals.instanceMatrix.needsUpdate = true
    return true
  }

  return {
    root,
    /** A few petals from the vase at this desk. */
    cheer(desk) {
      if (!desk) return
      if (flights.length * burst >= count) flights.shift()
      const { x, y, z } = desk.position
      flights.push({ age: 0, from: next, at: [x + flower[0], y + flower[1], z + flower[2]] })
      next = (next + burst) % count
    },
    clear() {
      flights.length = 0
    },
    step(dt, { desks, model, marks = [], motion, dusk = 0 }) {
      let moving = false
      sets.forEach((set, i) => {
        const desk = desks[i],
          mark = desk && marks[i]
        // Someone else's desk, or another floor. Start from how it stands.
        const settled = set.id !== mark?.id || set.desk !== desk
        set.id = mark?.id
        set.desk = desk
        const go = motion && !settled
        moving = set.lit.step(mark?.lamp ? 1 : 0, dt, go) || moving
        moving = set.mood.step({ pass: 1, fail: -1 }[mark?.flower] ?? 0, dt, go) || moving
        const lit = Math.max(0, set.lit.value)
        set.pool.visible = set.halo.visible = lit > 0.004
        if (!desk) return
        if (set.halo.visible) {
          const [x, y, z] = bulbs[model(i)]
          set.halo.position.set(desk.position.x + x, y, desk.position.z + z)
          set.halo.scale.setScalar(0.5 + 0.34 * lit)
          set.halo.material.opacity = Math.min(1, (0.92 - 0.2 * dusk) * lit)
          set.pool.position.set(desk.position.x + 0.42, 0.748, desk.position.z + 0.08)
          set.pool.scale.set(0.9 + 0.35 * lit, 1, 0.62 + 0.2 * lit)
          set.pool.material.opacity = Math.min(1, 0.62 * lit)
        }
        const stem = desk.getObjectByName('Bud'),
          bloom = desk.getObjectByName('Blossom'),
          faded = desk.getObjectByName('Wilted')
        if (!stem) return
        const mood = set.mood.value,
          low = Math.max(0, -mood),
          high = Math.max(0, mood)
        // It leans until it gives way, then settles where it hangs.
        stem.visible = low < 0.5
        faded.visible = !stem.visible
        stem.rotation.z = 1.5 * low
        faded.rotation.z = 0.8 * (low - 1)
        stem.scale.setScalar(1 + 0.12 * high)
        bloom.visible = high > 0.02
        if (bloom.visible) bloom.scale.setScalar(0.25 + 0.75 * high)
      })
      return fly(dt, motion) || moving
    },
  }
}
