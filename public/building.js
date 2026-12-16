import { winterGarden } from './climate.js'
import { fitLens, aimLens } from './lens.js'
import * as T from './three.js'

const step = 3.48
const V = (x, y, z) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp

// The front elevation is a directory. Each bay maps to a numbered desk,
// even when a workstation faces a different way in the room.
export function elevation(floors) {
  const width = Math.max(...floors.map((f) => f.plan.width))
  const depth = Math.max(...floors.map((f) => f.plan.depth))
  const bays = floors.flatMap((f, level) =>
    f.people.map((p, index) => {
      const span = (width - 0.64) / f.people.length
      return {
        level,
        index,
        seat: f.base + index + 1,
        span,
        x: (index + 0.5) * span - (width - 0.64) / 2,
        y: level * step,
        z: depth / 2,
      }
    }),
  )
  return { width, depth, height: step * floors.length, bays }
}

export function createBuilding(renderer, portraits, dispose) {
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 1200)
  const scene = new T.Scene()
  const sky = new T.HemisphereLight(0xfff9f5, 0xe4bcad, 1.8)
  const sun = new T.DirectionalLight(0xffebbf, 2.3)
  scene.add(sky, sun, sun.target)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.016
  sun.shadow.bias = -0.00018
  sun.shadow.intensity = 0.62
  sun.shadow.autoUpdate = false
  let sunMinute
  const ray = new T.Raycaster()
  const plane = new T.PlaneGeometry(1, 1)
  // Painted ambient occlusion on the rear wall, with a pool of pendant light.
  const light = document.createElement('canvas')
  light.width = light.height = 256
  const ctx = light.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  for (const [step, c] of [
    [0, '#685454'],
    [0.32, '#b6a29c'],
    [0.55, '#eee5e0'],
    [0.83, '#d9cec2'],
    [1, '#73504b'],
  ])
    gradient.addColorStop(step, c)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  const glow = ctx.createRadialGradient(186, 106, 4, 186, 106, 92)
  glow.addColorStop(0, '#fffbe9')
  glow.addColorStop(1, '#fff9e600')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 256, 256)
  const bounce = new T.CanvasTexture(light)
  bounce.colorSpace = T.SRGBColorSpace
  bounce.userData.shared = true
  const hitMaterial = new T.MeshBasicMaterial({ visible: false })
  let halfSpan = 1
  let key, model, layout, windows, az, el, zoom, offsetX, offsetY
  function reset() {
    az = 0.335
    el = 0.224
    zoom = 1
    offsetX = offsetY = 0
  }
  reset()

  function build(floors, season) {
    if (model) {
      scene.remove(model)
      model.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
      })
      dispose(model)
    }
    model = new T.Group()
    scene.add(model)
    layout = elevation(floors)
    const { width: w, depth: d, height: h, bays } = layout
    const z = d / 2,
      x = w / 2
    const radius = Math.hypot(x + 1, z + 1, h / 2 + 3)
    sun.target.position.set(0, h / 2, 0)
    Object.assign(sun.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: 0.5,
      far: 2 * radius + 6,
    })
    sun.shadow.camera.updateProjectionMatrix()
    sunMinute = null
    const snow = season === 'Winter'
    const dormant = season === 'Dormant'
    const accent = dormant || snow ? winterGarden.juniper : 0x9aa565
    const bronze = 0x57423c,
      wood = 0xb67449,
      sand = 0xffda99,
      cream = 0xffedce,
      trim = 0x365359
    const leaf = {
      Dormant: winterGarden.spruce,
      Winter: 0x587d73,
      Spring: 0x8ba968,
      Summer: 0x588057,
      Autumn: 0xb35835,
    }[season]
    const boxes = [],
      plants = []
    const part = (parts, c, a, b, f, u, v, r, angle = 0) => parts.push([c, a, b, f, u, v, r, angle])
    const box = (...args) => part(boxes, ...args)
    function trough(a, b, f, length) {
      box(0x96533b, a, b + 0.14, f, length, 0.28, 0.42)
      box(0xc8885c, a, b + 0.28, f, length + 0.055, 0.068, 0.48)
      for (let j = 0; j < length * 7; j++) {
        const X = a - length / 2 + 0.1 + j / 7
        const y = b + 0.37 + Math.cos(7 * j) * 0.07
        part(plants, j % 3 ? leaf : accent, X, y, f, 0.18, 0.19 + (j % 4) * 0.05, 0.24, j)
        if (snow || j % 3 === 0)
          part(
            plants,
            snow ? 0xfffaf4 : dormant ? winterGarden.berry : 0xffb296,
            X,
            y + (snow ? 0.19 : 0.13),
            f + 0.06,
            0.14,
            0.082,
            0.15,
          )
        if (j % 6 === 0)
          for (let k = 0; k < 4; k++)
            part(plants, leaf, X + 0.055 * Math.sin(k), y - k * 0.117, f + 0.26, 0.088, 0.14, 0.07, k)
      }
    }
    // Foundation, shaded cedar soffits and wrap-around balconies.
    box(0x8b7160, 0, -0.22, 0, w + 0.42, 0.42, d + 0.5)
    for (let row = 0; row <= floors.length; row++) {
      const y = row * step
      const roof = row === floors.length
      const extra = roof ? 1.44 : 0.84
      box(bronze, 0, y - 0.046, 0, w + extra, 0.18, d + extra)
      box(wood, 0, y + 0.039, 0, w + extra + 0.035, 0.092, d + extra + 0.035)
      box(roof && snow ? 0xf9fcff : cream, 0, y + 0.114, 0, w + extra + 0.06, 0.088, d + extra + 0.06)
      if (roof) break
      box(0x7f6a5b, 0, y + 1.7, -0.96, w - 0.16, 3.34, d - 2)
      for (const side of [-1, 1]) {
        box(trim, side * (x - 0.04), y + 1.72, 0, 0.16, 3.22, d)
        for (let i = 0; i < 5; i++) {
          const along = ((i - 2) * d) / 5
          box(i % 2 ? 0x71989a : 0x5b7c80, side * (x + 0.05), y + 1.66, along, 0.055, 2.83, d / 5 - 0.06)
          box(0xacc3b5, side * (x + 0.08), y + 2.72, along, 0.05, 0.44, d / 5 - 0.1)
          for (let j = 0; j < (i % 2 ? 5 : 1); j++)
            box(
              j % 2 ? 0xc1885d : 0x955632,
              side * (x + 0.15),
              y + 1.78,
              along - d / 10 + (j * d) / 25,
              0.26,
              3.26,
              0.083,
            )
        }
        box(bronze, side * (x + 0.26), y + 0.85, 0, 0.07, 0.06, d)
        for (let k = 0; k <= 12; k++)
          box(trim, side * (x + 0.26), y + 0.48, d * (k / 12 - 0.5), 0.026, 0.71, 0.032)
        for (let i = 0; i < 3; i++)
          box(0x39545b, side * (x + 0.085), y + 1.5, ((i - 1) * 2 * d) / 5, 0.06, 3.14, 0.048)
        box(wood, side * (x - 0.17), y + 1.76, z - 0.9, 0.34, 3.25, 1.99)
        trough(side * (x - 0.86), y + 0.17, z + 0.15, 1.24)
      }
    }
    windows = bays.map(({ x: a, y, span, level, index, seat }) => {
      const person = floors[level].people[index]
      const edge = a - span / 2
      const back = new T.Mesh(plane.clone(), new T.MeshBasicMaterial({ map: bounce }))
      back.position.set(a, y + 1.75, z - 1.81)
      back.scale.set(span, 3.32, 1)
      model.add(back)
      box(0xa27352, a, y + 0.23, z - 0.9, span, 0.14, 1.89)
      box(0xb17b53, edge, y + 1.78, z - 0.91, 0.084, 3.3, 1.86)
      box(bronze, edge, y + 1.74, z + 0.034, 0.134, 3.29, 0.19)
      box(wood, edge, y + 1.74, z + 0.14, 0.092, 3.29, 0.065)
      box(0xffd59b, edge - 0.039, y + 1.74, z + 0.18, 0.018, 3.29, 0.024)
      box(0x835b44, a, y + 3.23, z + 0.11, span, 0.17, 0.55)
      const gate = -1.59
      // Leave the front balustrade open at the top of the hillside steps.
      const rail = (lo, hi) => {
        if (hi > lo) box(0x31464a, (lo + hi) / 2, y + 0.72, z + 0.27, hi - lo, 0.048, 0.055)
      }
      if (level === 0) {
        rail(edge, Math.min(edge + span, gate - 0.74))
        rail(Math.max(edge, gate + 0.74), edge + span)
      } else rail(edge, edge + span)
      for (const dir of [-1, 1]) {
        if (level || Math.abs(a + dir * span * 0.42 - gate) > 0.74)
          box(trim, a + dir * span * 0.42, y + 0.46, z + 0.27, 0.027, 0.57, 0.04)
        box(0xd8a26b, a + dir * (span / 2 - 0.15), y + 1.74, z - 0.18, 0.075, 3.29, 0.223)
      }
      if (span > 4) {
        trough(a - span * 0.3, y + 0.27, z - 0.49, 0.8)
        box(wood, a + span * 0.31, y + 0.91, z - 1.5, 1.14, 1.2, 0.45)
        box(cream, a + span * 0.31, y + 1.53, z - 1.5, 1.18, 0.09, 0.51)
        trough(a + span * 0.31, y + 1.58, z - 1.5, 1)
      }
      box(trim, a, y + 2.83, z, span, 0.075, 0.11)
      box(0x638186, a, y + 3.04, z - 0.08, span, 0.35, 0.06)
      box(bronze, a, y + 0.4, z, span, 0.15, 0.14)
      // Pendant and a shelf of books in the recess.
      box(bronze, a + 0.23 * span, y + 2.92, z - 0.89, 0.027, 0.96, 0.027)
      box(sand, a + 0.23 * span, y + 2.48, z - 0.89, 0.47, 0.135, 0.4)
      box(0xfff9d3, a + 0.23 * span, y + 2.396, z - 0.89, 0.34, 0.05, 0.32)
      box(wood, a - 0.25 * span, y + 1.63, z - 1.52, 0.92, 0.07, 0.34)
      for (let j = 0; j < 5; j++)
        box(
          [trim, cream, 0xb25643, leaf, wood][j],
          a - 0.25 * span - 0.33 + j * 0.119,
          y + 1.8,
          z - 1.53,
          0.104,
          0.32 + 0.12 * Math.sin(j),
          0.185,
        )
      if (person) {
        const actor = new T.Mesh(
          plane.clone(),
          new T.MeshBasicMaterial({
            map: portraits[floors[level].plan.looks?.[index] ?? (seat - 1) % 6],
            transparent: true,
            alphaTest: 0.06,
            toneMapped: false,
          }),
        )
        const size = Math.min(span - 0.12, 2.62)
        actor.scale.set(size, size * 0.8, 1)
        actor.position.set(a, y + 0.29 + size * 0.4, z - 0.48)
        part(plants, 0x694339, a, y + 0.319, z - 0.65, size * 0.48, 0.016, 0.55)
        model.add(actor)
      }
      const hit = new T.Mesh(plane, hitMaterial)
      hit.scale.set(span, 3.26, 1)
      hit.position.set(a, y + 1.75, z + 0.15)
      hit.userData = { level, index }
      hit.updateMatrixWorld()
      return { back, hit, anchor: V(a, y + 2.65, z + 0.12), level, index, span }
    })
    for (const side of [-1, 1]) {
      const X = -1.59 + side * 0.75
      box(trim, X, 0.5, z + 0.31, 0.082, 0.74, 0.082)
      box(0xffe4b2, X, 0.916, z + 0.31, 0.14, 0.185, 0.14)
      box(bronze, X, 1.024, z + 0.31, 0.176, 0.042, 0.176)
    }
    box(wood, -1.59, 0.06, z + 0.53, 1.54, 0.18, 0.36)
    box(sand, -1.59, 0.152, z + 0.53, 1.55, 0.027, 0.38)
    // Green roof with a glazed lantern, copper ribs and a trellis.
    box(snow ? 0xe0ecf4 : dormant ? winterGarden.moss : 0x96a879, 0, h + 0.18, 0, w - 0.32, 0.09, d - 0.34)
    for (let i = 0; i < 3; i++) trough((i - 1) * w * 0.32, h + 0.25, z - 0.16, w * 0.29)
    const rw = w * 0.5,
      rd = d * 0.42
    box(trim, -w * 0.11, h + 0.46, -0.33, rw, 0.55, rd)
    for (const side of [-1, 1]) {
      const slope = Math.atan(1.36 / rd)
      const length = Math.hypot(rd / 2, 0.68)
      box(0x73999b, -w * 0.11, h + 1.055, -0.33 + side * rd * 0.25, rw, 0.115, length, side * slope)
      for (let j = 0; j <= 8; j++)
        box(
          snow ? cream : trim,
          -w * 0.11 + rw * (j / 8 - 0.5),
          h + 1.11,
          -0.33 + side * rd * 0.25,
          0.087,
          0.12,
          length + 0.14,
          side * slope,
        )
    }
    box(wood, -w * 0.11, h + 1.45, -0.33, rw + 0.25, 0.1, 0.17)

    // A paved pergola and two multi-stem trees on the terrace.
    const deck = w * 0.29
    box(0x835d48, deck, h + 0.263, -d * 0.17, w * 0.25, 0.105, d * 0.4)
    for (let i = 0; i < 15; i++)
      box(0xcd9666, deck, h + 0.327, d * (i / 40 - 0.35), w * 0.25, 0.05, d * 0.023)
    for (let i = 0; i < 8; i++) box(wood, deck, h + 2.21, d * (i * 0.043 - 0.33), w * 0.252, 0.116, 0.103)
    for (const side of [-1, 1]) {
      box(0x995c40, deck + side * w * 0.098, h + 2.09, -d * 0.18, 0.11, 0.16, d * 0.37)
      for (const j of [-1, 1])
        box(bronze, deck + side * w * 0.098, h + 1.21, d * (-0.18 + j * 0.129), 0.095, 1.8, 0.095)
    }
    box(wood, deck, h + 0.71, -d * 0.2, 1.44, 0.09, 0.58)
    for (const i of [-1, 1]) box(bronze, deck + i * 0.54, h + 0.49, -d * 0.2, 0.075, 0.46, 0.36)
    for (const j of [-1, 1]) {
      const a = j * w * 0.366,
        f = d * (j < 0 ? 0.28 : 0.19)
      box(0x9c694d, a, h + 0.48, f, 0.9, 0.54, 0.9)
      box(0xd7966a, a, h + 0.75, f, 0.97, 0.105, 0.97)
      part(plants, 0x674936, a, h + 1.36, f, 0.106, 1, 0.088, 0.112)
      for (let k = 0; k < 12; k++) {
        const angle = k * 2.4
        const r = Math.sqrt(k / 12) * 0.75
        const v = h + 2.8 - r * 1.37 + 0.23 * Math.sin(5 * k)
        const X = a + r * Math.cos(angle),
          Z = f + r * Math.sin(angle)
        const tint =
          season === 'Spring'
            ? [0xffbfb6, 0xffd9d1, 0xe49486][k % 3]
            : season === 'Autumn'
              ? [0xca6444, 0xffad50, 0xe58937][k % 3]
              : k % 2
                ? leaf
                : dormant
                  ? accent
                  : 0x749362
        part(plants, tint, X, v, Z, 0.42, 0.38, 0.38, angle)
        if (snow) part(plants, 0xfafcfe, X, v + 0.213, Z, 0.42, 0.24, 0.38)
      }
    }
    for (let k = 0; k < 21; k++) {
      const X = deck - w * 0.097 + k * 0.095
      part(plants, k % 3 ? leaf : accent, X, h + 2.265, -d * 0.045, 0.22, 0.132, 0.285, k)
    }
    for (let i = 0; i < 3; i++) trough(w * (i * 0.125 - 0.24), h + 0.245, d * 0.27, w * 0.115)

    // Two draws for all solid details, independent of floor count.
    for (const [parts, geometry] of [
      [boxes, new T.BoxGeometry()],
      [plants, new T.IcosahedronGeometry(1, 0)],
    ]) {
      const batch = new T.InstancedMesh(geometry, new T.MeshLambertMaterial(), parts.length)
      const item = new T.Object3D()
      parts.forEach(([c, a, b, f, u, v, r, angle], i) => {
        item.position.set(a, b, f)
        item.rotation.x = angle
        item.scale.set(u, v, r)
        item.updateMatrix()
        batch.setMatrixAt(i, item.matrix)
        batch.setColorAt(i, new T.Color(c))
      })
      batch.castShadow = batch.receiveShadow = true
      model.add(batch)
    }
  }

  function render({
    office,
    season,
    exterior,
    dusk,
    minutes,
    time,
    weather,
    quiet,
    flight,
    disconnected,
    highlight,
    lights,
    air,
  }) {
    const { floors } = office
    const signature = JSON.stringify([
      season,
      ...floors.map(({ plan, people }) => [plan.width, plan.depth, plan.looks, people.map(Boolean)]),
    ])
    if (key !== signature) {
      const previous = layout
      build(floors, season)
      key = signature
      // New activity and seasonal changes shouldn't interrupt an ongoing visit.
      if (!previous || ['width', 'height', 'depth'].some((k) => previous[k] !== layout[k])) reset()
    }
    const { width: w, depth: d, height: h } = layout
    const { clientWidth: W, clientHeight: H } = renderer.domElement
    const aspect = W / H
    const target = V(offsetX, h * 0.5 + 0.28 + offsetY, 0)
    const focus = flight && windows.find((b) => floors[b.level].people[b.index]?.id === flight.id)
    const f = focus ? T.MathUtils.smoothstep(flight.progress, 0, 1) : 0
    const angle = az * (1 - 0.8 * f),
      tilt = el * (1 - 0.77 * f)
    const u = Math.cos(angle)
    const lens = fitLens(aspect, angle, tilt, w + 1.5, d + 1.5, h + 1.7, h * 0.5 + 1.13)
    const fullHalf = lens.distance * lens.tangent
    halfSpan = T.MathUtils.lerp(fullHalf / zoom, 2.075, f)
    if (focus) target.lerp(focus.hit.position, f)
    aimLens(camera, lens, target, fullHalf / halfSpan)
    sky.intensity = 1.85 - dusk * 0.89
    sun.intensity = (2.6 - dusk * 1.96) * (air?.direct ?? 1) * (1 - 0.82 * (air?.shade ?? 0))
    sky.color.set(0xfff9f5).lerp(new T.Color(0xb1c9f4), 0.57 * (air?.shade ?? 0))
    if (sunMinute !== minutes) {
      sunMinute = minutes
      sun.position
        .set((minutes - 750) / 32, 7, 5)
        .setLength(sun.shadow.camera.right + 2)
        .add(sun.target.position)
      sun.shadow.needsUpdate = true
    }
    for (const { level, index, back } of windows) {
      const p = floors[level].people[index]
      const waiting = !disconnected && p?.type === 'waiting'
      back.material.color.set(
        !p || disconnected
          ? 0x54747d
          : waiting
            ? 0xffa310
            : p.type === 'idle'
              ? 0xafaaa3
              : [0xffe1af, 0xffccb0, 0xffeacb][(level + index) % 3],
      )
      if (waiting) back.material.color.multiplyScalar(1.72 + (quiet ? 0 : 0.49 * Math.sin(3 * time)))
      else if (p && !disconnected) {
        if (p.id === highlight?.id) back.material.color.set(0xc5ffe1).multiplyScalar(1.9)
        else if (highlight?.peers.has(p.id) || lights?.has(p.id))
          back.material.color.set(0xe5ffc4).multiplyScalar(1.45)
        else if (lights) back.material.color.set(0x99a4b2).multiplyScalar(0.78)
      }
    }
    exterior.update(
      time,
      dusk,
      weather,
      minutes,
      angle,
      tilt,
      quiet,
      {
        camera,
        renderer,
        level: 0,
      },
      air,
    )
    renderer.clear()
    renderer.render(exterior.scene, camera)
    renderer.clearDepth()
    renderer.render(scene, camera)
    const labels = windows.map(({ anchor, span }) => {
      const point = anchor.clone().project(camera)
      return {
        left: ((1 + point.x) * W) / 2,
        top: ((1 - point.y) * H) / 2,
        wide:
          tilt > 1.26
            ? 0
            : (span * u * H * camera.zoom) /
              (-2 * lens.tangent * anchor.clone().applyMatrix4(camera.matrixWorldInverse).z),
      }
    })
    return { labels, zoom }
  }
  return {
    render,
    reset,
    pick(x, y) {
      if (el > 1.26) return
      const { clientWidth: w, clientHeight: h } = renderer.domElement
      ray.setFromCamera(new T.Vector2((x * 2) / w - 1, 1 - (y * 2) / h), camera)
      return ray.intersectObjects(
        windows.map((b) => b.hit),
        false,
      )[0]?.object.userData
    },
    orbit(dx, dy) {
      az = clamp(az + 0.006 * dx, 0.025, 1.08)
      el = clamp(el + 0.005 * dy, 0, Math.PI / 2 - 0.001)
    },
    pan(dx, dy) {
      const scale = (2 * halfSpan) / renderer.domElement.clientHeight
      offsetX = clamp(offsetX - dx * scale, -layout.width / 2, layout.width / 2)
      offsetY = clamp(offsetY + dy * scale, -layout.height / 2, layout.height / 2)
    },
    zoomBy(factor) {
      zoom = clamp(zoom * factor, 0.75, Math.max(3, layout?.height / 9 || 1))
    },
  }
}
