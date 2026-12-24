import { hasArcades, hasSashes } from './climate.js'
import { circulation } from './wing-plan.js'
import { fanlight, transom } from './regional-joinery.js'
import { galleryFacade } from './gallery-facade.js'
import { finish, facadeKit, brackets, arcade } from './architecture.js'
import { gardenBays } from './garden-bays.js'
import { roofline } from './roof.js'
import { windowShelf } from './window-shelf.js'
import { windowActors, windowDesk } from './window-actors.js'
import { bayCentre, bayRadius, planFrontage, verandaOutline } from './veranda-plan.js'
import { fitLens, aimLens } from './lens.js'
import { renderLandscape, renderVeil, terrainBlocks } from './exterior-depth.js'
import * as T from './three.js'

import { promenadeModel } from './promenade.js'
import { courtyard } from './courtyard.js'
const step = 3.48
const V = (x, y, z) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp

function veranda(model, kit, region, width, y, z) {
  const { post, trim, rail, floor } = finish(region)
  const x = bayCentre(width)
  const edge = verandaOutline(region)
  const shape = new T.Shape(edge.map(([u, v]) => new T.Vector2(u, -v)))
  const slab = new T.Mesh(
    new T.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false }).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ color: floor[2] }),
  )
  slab.name = 'Meeting terrace'
  slab.position.set(x, y - 0.03, z)
  slab.castShadow = slab.receiveShadow = true
  model.add(slab)
  for (const [i, [a, b]] of edge.entries()) {
    if (i) {
      const [c, d] = edge[i - 1]
      const length = Math.hypot(a - c, b - d)
      const beam = (color, rise, h, span) =>
        kit.box(
          color,
          x + (a + c) / 2,
          y + rise,
          z + (b + d) / 2,
          length + 0.03,
          h,
          span,
          0,
          Math.atan2(d - b, a - c),
        )
      beam(trim, 0.03, 0.13, 0.063)
      beam(post, 0.18, 0.09, 0.105)
      beam(rail, 0.785, 0.037, 0.057)
      beam(post, 0.835, 0.066, 0.089)
      if (region === 'socal') {
        beam(rail, 0.42, 0.02, 0.04)
        beam(rail, 0.6, 0.02, 0.04)
      } else {
        const count = Math.ceil(length / (region === 'atlantic' ? 0.21 : 0.86))
        for (let j = 1; j < count; j++)
          kit.box(
            region === 'atlantic' ? post : rail,
            x + c + ((a - c) * j) / count,
            y + 0.51,
            z + d + ((b - d) * j) / count,
            0.034,
            0.59,
            0.034,
          )
      }
    }
    if (region === 'socal' && i % 3) continue
    kit.box(rail, x + a, y + 0.5, z + b, 0.068, 0.69, 0.068)
    kit.box(0xe0ac68, x + a, y + 0.884, z + b, 0.094, 0.038, 0.095)
    if (!i || i === edge.length - 1) {
      kit.lamp(x + a, y + 1.014, z + b, 0.148, 0.198, 0.148)
      for (const h of [0.916, 1.123]) kit.box(trim, x + a, y + h, z + b, 0.202, 0.055, 0.202)
    }
  }
  kit.trough(x, y + 0.176, z + 1.324, 1.31)
}

// The front elevation is a directory. Each bay maps to a numbered desk,
// even when a workstation faces a different way in the room.
export function elevation(floors) {
  const width = Math.max(...floors.map((f) => f.plan.width))
  const depth = Math.max(...floors.map((f) => f.plan.depth))
  // The rooms stop short of the garden court. Balconies fill the difference.
  const court = Math.max(0, ...floors.map((f) => f.plan.frontage?.court ?? 0))
  const front = depth / 2 - court
  const interior = Math.max(...floors.map((f) => f.plan.interior ?? f.plan.depth))
  const passage = circulation({ width, depth, interior, form: floors[0].plan.form })
  const bays = floors.flatMap((f, level) =>
    f.people.map((p, index) => {
      const east = (i) => !!passage && f.plan.stations[i][0] > f.plan.width / 2
      const wing = east(index)
      const slab = wing ? passage.wing : { width, x: 0 }
      const row = f.people.map((_, i) => i).filter((i) => east(i) === wing)
      const span = (slab.width - 0.64) / row.length
      return {
        level,
        index,
        seat: f.base + index + 1,
        span,
        x: slab.x + (row.indexOf(index) + 0.5) * span - (slab.width - 0.64) / 2,
        y: level * step,
        z: wing ? slab.front : front,
      }
    }),
  )
  return { width, depth, court, front, height: step * floors.length, bays, passage, extension: passage?.extension ?? 0 }
}

export function createBuilding(renderer, dispose) {
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 1200)
  const scene = new T.Scene()
  const occupants = windowActors(scene)
  const sky = new T.HemisphereLight(0xfff9f5, 0xe4bcad, 1.8)
  const sun = new T.DirectionalLight(0xffebbf, 2.3)
  scene.add(sky, sun, sun.target)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.016
  sun.shadow.bias = -0.00018
  sun.shadow.intensity = 0.62
  sun.shadow.autoUpdate = false
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    sun.shadow.needsUpdate = true
  })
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
  const glow = ctx.createRadialGradient(186, 106, 4, 186, 106, 92)
  glow.addColorStop(0, '#fffbe9')
  glow.addColorStop(1, '#fff9e600')
  const bounce = new T.CanvasTexture(light)
  bounce.colorSpace = T.SRGBColorSpace
  bounce.userData.shared = true
  const evening = new T.Color(0xffce98)
  let painted, lighting
  function panelling(region) {
    if (painted === region) return
    painted = region
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#45292920'
    if (region === 'socal') {
      ctx.beginPath()
      ctx.arc(128, 123, 102, Math.PI, 2 * Math.PI)
      ctx.lineTo(230, 256)
      ctx.lineTo(26, 256)
      ctx.fill()
      ctx.strokeStyle = '#ffe9cc75'
      ctx.lineWidth = 6
      ctx.stroke()
    } else if (region === 'atlantic') {
      for (let k = 3; k < 256; k += 12) ctx.fillRect(k, 0, 1.5, 256)
      ctx.fillRect(0, 152, 256, 104)
      ctx.fillStyle = '#ffffff88'
      ctx.fillRect(0, 149, 256, 5)
    } else {
      for (const start of [0, 204]) for (let k = 0; k < 52; k += 9) ctx.fillRect(start + k, 0, 5, 256)
    }
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 256, 256)
    bounce.needsUpdate = true
  }
  const hitMaterial = new T.MeshBasicMaterial({ visible: false })
  let halfSpan = 1
  let gardenPose
  let key, model, layout, windows, az, el, zoom, offsetX, offsetY
  let landscape
  function reset() {
    az = 0.335
    el = 0.224
    zoom = 1
    offsetX = offsetY = 0
  }
  reset()

  function build(floors, season, region) {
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
    const { width: w, height: h, bays, court, front } = layout
    // Walls and roof share a centre behind the court. Steps, balconies and
    // the garden keep the edge that the hillside is graded to.
    const d = layout.depth - court,
      edge = layout.depth / 2,
      z = d / 2,
      x = w / 2,
      set = -court / 2
    const radius = Math.hypot(x + layout.extension + 1, edge + 1, h / 2 + 3)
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
    const coastal = hasSashes(region)
    const patio = hasArcades(region)
    const cedar = !coastal && !patio
    const facade = finish(region)
    model.name = facade.name
    const { trim, post: wood, shade: bronze, highlight, wall, rail: iron } = facade
    const sand = 0xffda99,
      cream = 0xffedce
    const kit = facadeKit(region, season)
    const { box, part, trough, lamp } = kit
    const body = {
      ...kit,
      box: (c, a, b, u, ...rest) => box(c, a, b, u + set, ...rest),
      part: (kind, c, a, b, u, ...rest) => part(kind, c, a, b, u + set, ...rest),
      trough: (a, b, u, ...rest) => trough(a, b, u + set, ...rest),
      lamp: (a, b, u, ...rest) => lamp(a, b, u + set, ...rest),
    }
    lighting = kit.lighting
    panelling(region)
    function sideWall(side, y, terrace) {
      const at = (tint, inset, height, along, thickness, high, wide, glow = false) =>
        body.part(glow ? 'lamp' : 'box', tint, side * (x + inset), y + height, along, thickness, high, wide)
      // A few transoms catch warm light from the hall after closing.
      const hall = (i) => (i + Math.round(y / step)) % 3 === 1
      at(cedar ? trim : wall, -0.04, 1.72, 0, 0.16, 3.22, d)
      if (cedar) {
        for (let i = 0; i < 5; i++) {
          const along = ((i - 2) * d) / 5
          at(i % 2 ? 0x71989a : 0x5b7c80, 0.05, 1.66, along, 0.055, 2.83, d / 5 - 0.06)
          at(0xacc3b5, 0.08, 2.72, along, 0.05, 0.44, d / 5 - 0.1, hall(i))
          for (let j = 0; j < (i % 2 ? 5 : 1); j++)
            at(j % 2 ? 0xc1885d : 0x955632, 0.15, 1.78, along - d / 10 + (j * d) / 25, 0.26, 3.26, 0.083)
        }
        at(bronze, 0.26, 0.85, 0, 0.07, 0.06, d)
        for (let k = 0; k <= 12; k++) at(trim, 0.26, 0.48, d * (k / 12 - 0.5), 0.026, 0.71, 0.032)
        for (let i = 0; i < 3; i++) at(0x39545b, 0.085, 1.5, ((i - 1) * 2 * d) / 5, 0.06, 3.14, 0.048)
      } else {
        if (coastal && region !== 'cape') {
          for (let i = 0; i < 17; i++) at(0x7797aa, 0.051, 0.254 + i * 0.184, 0, 0.031, 0.032, d)
          for (const sign of [-1, 1]) at(wood, 0.093, 1.74, sign * (z - 0.084), 0.122, 3.216, 0.164)
        }
        const bays = Math.round(d / 2.46)
        const span = d / bays
        for (let i = 0; i < bays; i++) {
          const u = (i + 0.5 - bays / 2) * span
          const wide = span * (coastal ? 0.52 : 0.693)
          at(i % 2 ? 0x7499a3 : 0x7d9faa, 0.081, 1.765, u, 0.061, 2.11, wide)
          at(0xb7d2c6, 0.105, 2.373, u, 0.046, 0.758, wide, hall(i))
          at(wood, 0.139, 1.76, u, 0.062, 2.166, 0.046)
          at(wood, 0.132, 1.86, u, 0.078, 0.051, wide)
          for (const dir of [-1, 1]) at(wood, 0.135, 1.75, u + (dir * wide) / 2, 0.151, 2.16, 0.095)
          if (coastal) {
            at(wood, 0.143, 2.83, u, 0.159, 0.128, wide + 0.143)
            for (const dir of [-1, 1]) {
              const s = u + dir * (wide / 2 + 0.19)
              at(trim, 0.094, 1.73, s, 0.079, 2.088, 0.246)
              for (let j = 0; j < 10; j++)
                at(region === 'cape' ? 0x5b927c : 0x507691, 0.142, 0.821 + j * 0.196, s, 0.033, 0.114, 0.188)
            }
          } else {
            const pier = (kind, c, q, v, b, ...sizes) =>
              body.part(kind, c, side * (x + b), v, q, ...sizes, 0, (side * Math.PI) / 2)
            arcade(pier, u, y + 2.123, 0.155, wide + 0.156, 0.811, 0.129, region)
          }
          at(coastal ? wood : bronze, 0.16, 0.669, u, 0.302, 0.126, wide + 0.231)
        }
      }
      at(wood, -0.17, 1.76, z - 0.9, 0.34, 3.25, 1.99)
      if (side < 0 || !terrace) body.trough(side * (x - 0.86), y + 0.17, z + 0.15, 1.24)
    }

    // Foundation, shaded soffits and wrap-around balconies.
    body.box(0x8b7160, 0, -0.22, 0, w + 0.42, 0.42, d + 0.5)
    for (let row = 0; row <= floors.length; row++) {
      const y = row * step
      const roof = row === floors.length
      const extra = roof && cedar ? 1.44 : 0.84
      body.box(bronze, 0, y - 0.046, 0, w + extra, 0.18, d + extra)
      body.box(wood, 0, y + 0.039, 0, w + extra + 0.035, 0.092, d + extra + 0.035)
      body.box(
        roof && snow ? 0xf9fcff : cedar ? cream : highlight,
        0,
        y + 0.114,
        0,
        w + extra + 0.06,
        0.088,
        d + extra + 0.06,
      )
      if (roof) break
      {
        // The widest floor sets the facade, so measure its walk again here.
        // Keep the windows on one plane and bring the balcony forward of it.
        const { plan } = floors[row]
        const facing = { ...plan, width: w, depth: layout.depth, storey: row }
        if (plan.frontage)
          facing.frontage = { ...planFrontage({ ...facing, court }, [], row), recess: court + 0.14 }
        const wing = courtyard(facing, region, true)
        wing.root.position.y += y + 0.158
        if (!row) gardenPose = wing.pose
        model.add(wing.root)
        if (plan.frontage) {
          const walk = promenadeModel(facing, region)
          walk.position.set(0, y + 0.164, court ? 0 : 0.27)
          model.add(walk)
        }
      }
      const terrace = floors[row].plan.veranda
      if (terrace) veranda(model, kit, region, w, y, edge)
      body.box(0x7f6a5b, 0, y + 1.7, -0.96, w - 0.16, 3.34, d - 2)
      for (const side of [-1, 1]) {
        sideWall(side, y, terrace)
        gardenBays(
          { region, depth: d, floor: row, snow },
          (kind, c, u, b, inset, width, height, depth, pitch = 0, turn = 0, roll = 0) =>
            part(
              kind,
              c,
              side * (x - inset),
              y + b,
              u - edge,
              width,
              height,
              depth,
              pitch,
              turn - (side * Math.PI) / 2,
              -side * roll,
            ),
        )
      }
    }
    if (layout.passage) galleryFacade(layout, floors.length, step, kit, facade, snow)
    windows = bays.map(({ x: a, z, y, span, level, index, seat }) => {
      const person = floors[level].people[index]
      const edge = a - span / 2
      const back = new T.Mesh(plane.clone(), new T.MeshBasicMaterial({ map: bounce }))
      back.position.set(a, y + 1.75, z - 1.81)
      back.scale.set(span, 3.32, 1)
      model.add(back)
      box(0xa27352, a, y + 0.23, z - 0.9, span, 0.14, 1.89)
      box(0xb17b53, edge, y + 1.78, z - 0.91, 0.084, 3.3, 1.86)
      box(cedar ? bronze : wood, edge, y + 1.74, z + 0.034, 0.134, 3.29, 0.19)
      box(wood, edge, y + 1.74, z + 0.14, patio ? 0.223 : 0.105, 3.29, 0.088)
      box(highlight, edge - 0.039, y + 1.74, z + 0.184, 0.018, 3.29, 0.024)
      box(cedar ? 0x835b44 : wood, a, y + 3.23, z + 0.11, span, 0.17, 0.55)
      if (patio) {
        arcade(part, a, y + 2.292, z + 0.043, span, 0.949, 0.308, region)
        for (const side of [-1, 1]) {
          const post = a + (side * span) / 2
          box(highlight, post, y + 2.286, z + 0.125, 0.298, 0.119, 0.263)
          box(trim, post, y + 0.392, z + 0.159, 0.247, 0.382, 0.159)
        }
      } else {
        box(cedar ? trim : wood, a, y + 2.83, z, span, 0.075, 0.11)
        box(coastal ? 0x91afbb : 0x638186, a, y + 3.04, z - 0.08, span, 0.35, 0.06)
        if (region === 'cape') {
          fanlight(part, a, y + 2.87, z + 0.075, span, 0.292, trim)
          box(trim, a, y + 2.812, z + 0.062, span, 0.06, 0.098)
        } else if (region === 'kyoto') {
          transom(part, a, y + 3.027, z + 0.066, span, 0.31, wood)
        } else if (coastal) {
          const panes = Math.round(span / 0.49)
          for (let j = 1; j < panes; j++) box(wood, edge + (span * j) / panes, y + 3, z, 0.046, 0.29, 0.084)
        } else brackets(part, a, y + 3.174, z + 0.131, span, wood)
      }
      const gate = -1.59
      const walk = floors[level].plan.frontage && z === front
      // Leave the front balustrade open at the top of the hillside steps.
      const rail = (lo, hi) => {
        if (hi > lo && !walk) box(iron, (lo + hi) / 2, y + 0.72, z + 0.27, hi - lo, 0.048, 0.055)
      }
      const end =
        a < x && floors[level].plan.veranda ? Math.min(edge + span, bayCentre(w) - bayRadius) : edge + span
      if (level === 0) {
        rail(edge, Math.min(end, gate - 0.74))
        rail(Math.max(edge, gate + 0.74), end)
      } else rail(edge, end)
      for (const dir of [-1, 1]) {
        if (!walk && a + dir * span * 0.42 <= end && (level || Math.abs(a + dir * span * 0.42 - gate) > 0.74))
          box(coastal ? wood : iron, a + dir * span * 0.42, y + 0.46, z + 0.27, 0.027, 0.57, 0.04)
        box(cedar ? 0xd8a26b : wood, a + dir * (span / 2 - 0.15), y + 1.74, z - 0.18, 0.075, 3.29, 0.223)
      }
      if (span > 4) {
        trough(a - span * 0.3, y + 0.27, z - 0.49, 0.8)
        box(wood, a + span * 0.31, y + 0.91, z - 1.5, 1.14, 1.2, 0.45)
        box(cream, a + span * 0.31, y + 1.53, z - 1.5, 1.18, 0.09, 0.51)
        trough(a + span * 0.31, y + 1.58, z - 1.5, 1)
      }
      box(bronze, a, y + 0.4, z, span, 0.15, 0.14)
      // A timber lantern, enamel shade or fired clay pendant. Keep the
      // practical above the actor and well below the brightness of alerts.
      const hook = a + 0.23 * span
      const inset = z - 0.89
      box(bronze, hook, y + 2.98, inset, 0.027, 0.82, 0.027)
      if (cedar) {
        lamp(hook, y + 2.531, inset, 0.331, 0.257, 0.331)
        for (const h of [2.383, 2.681]) box(trim, hook, y + h, inset, 0.375, 0.043, 0.375)
        for (const side of [-1, 1])
          box(wood, hook + side * 0.157, y + 2.531, inset + 0.17, 0.025, 0.263, 0.025)
      } else {
        box(bronze, hook, y + 2.636, inset, 0.137, 0.158, 0.135)
        if (coastal) {
          box(trim, hook, y + 2.562, inset, 0.296, 0.15, 0.257)
          box(trim, hook, y + 2.482, inset, 0.533, 0.044, 0.397)
        } else part('tile', bronze, hook, y + 2.544, inset, 0.492, 0.19, 0.355)
        lamp(hook, y + 2.417, inset, 0.248, 0.121, 0.25)
      }
      windowShelf(kit, region, floors[level].plan.zones[index], { x: a, y, z, span, seat })
      const station = person && windowDesk(kit, { x: a, y, z, span, seat })
      const hit = new T.Mesh(plane, hitMaterial)
      hit.scale.set(span, 3.26, 1)
      hit.position.set(a, y + 1.75, z + 0.15)
      hit.userData = { level, index }
      hit.updateMatrixWorld()
      return { back, hit, anchor: V(a, y + 2.65, z + 0.12), level, index, span, seat, station }
    })
    for (const side of [-1, 1]) {
      const X = -1.59 + side * 0.75
      box(trim, X, 0.5, edge + 0.31, 0.082, 0.74, 0.082)
      lamp(X, 0.916, edge + 0.31, 0.14, 0.185, 0.14)
      box(bronze, X, 1.024, edge + 0.31, 0.176, 0.042, 0.176)
    }
    box(wood, -1.59, 0.06, edge + 0.53, 1.54, 0.18, 0.36)
    box(sand, -1.59, 0.152, edge + 0.53, 1.55, 0.027, 0.38)
    roofline(region, { ...layout, depth: d }, season, body)
    kit.finish(model)
    occupants.sync(windows, floors)
  }

  function render({
    office,
    season,
    region = 'cascadia',
    exterior,
    dusk,
    minutes,
    time,
    weather,
    bowlLit,
    rippleAge,
    terraceTime = time,
    quiet,
    flight,
    disconnected,
    highlight,
    lights,
    air,
  }) {
    const { floors } = office
    const signature = JSON.stringify([
      region,
      season,
      ...floors.map(({ plan, people }) => [
        plan.width,
        plan.form,
        plan.bays,
        plan.depth,
        plan.veranda,
        plan.zones,
        plan.looks,
        people.map(Boolean),
      ]),
    ])
    if (key !== signature) {
      const previous = layout
      build(floors, season, region)
      key = signature
      // New activity and seasonal changes shouldn't interrupt an ongoing visit.
      if (!previous || ['width', 'height', 'depth'].some((k) => previous[k] !== layout[k])) reset()
    }
    const { width: w, depth: d, height: h } = layout
    const { clientWidth: W, clientHeight: H } = renderer.domElement
    const aspect = W / H
    const target = V(offsetX + layout.extension / 2, h * 0.5 + 0.28 + offsetY, 0)
    const focus = flight && windows.find((b) => floors[b.level].people[b.index]?.id === flight.id)
    const f = focus ? T.MathUtils.smoothstep(flight.progress, 0, 1) : 0
    const angle = az * (1 - 0.8 * f),
      tilt = el * (1 - 0.77 * f)
    const u = Math.cos(angle)
    const lens = fitLens(aspect, angle, tilt, w + layout.extension + 1.5, d + 1.5, h + 1.7, h * 0.5 + 1.13)
    const fullHalf = lens.distance * lens.tangent
    halfSpan = T.MathUtils.lerp(fullHalf / zoom, 2.075, f)
    if (focus) target.lerp(focus.hit.position, f)
    aimLens(camera, lens, target, fullHalf / halfSpan)
    occupants.draw(floors, camera, time, quiet, disconnected, highlight?.id)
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
    lighting(dusk)
    gardenPose(quiet ? 0 : terraceTime, dusk, { season, lit: bowlLit, rain: air?.rain }, quiet ? undefined : rippleAge)
    const { offices } = finish(region)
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
              : offices[(level + index) % offices.length],
      )
      if (waiting) back.material.color.multiplyScalar(1.72 + (quiet ? 0 : 0.49 * Math.sin(3 * time)))
      else if (p && !disconnected) {
        if (p.type !== 'idle') back.material.color.lerp(evening, dusk * 0.44)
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
    renderLandscape(renderer, camera, exterior, true)
    landscape = exterior
    renderer.render(scene, camera)
    renderVeil(renderer, camera, exterior)
    const probe = new T.Vector3()
    const labels = windows.map(({ anchor, span }) => {
      const point = anchor.clone().project(camera)
      // The floor spacing compresses faster than the span as the camera
      // tilts. A wide window alone is no guarantee of room for a label.
      probe.copy(anchor).y -= step
      const spacing = ((point.y - probe.project(camera).y) * H) / 2
      return {
        left: ((1 + point.x) * W) / 2,
        top: ((1 - point.y) * H) / 2 - Math.min(spacing * 0.14, clamp(14 - spacing * 0.1, 4, 10)),
        spacing,
        wide:
          tilt > 1.26
            ? 0
            : (span * u * H * camera.zoom) /
              (-2 * lens.tangent * probe.copy(anchor).applyMatrix4(camera.matrixWorldInverse).z),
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
      const hit = ray.intersectObjects(
        windows.map((b) => b.hit),
        false,
      )[0]
      if (hit && !terrainBlocks(landscape, ray.ray, hit.distance)) return hit.object.userData
    },
    orbit(dx, dy) {
      az = clamp(az + 0.006 * dx, 0.025, 1.08)
      el = clamp(el + 0.005 * dy, 0, Math.PI / 2 - 0.001)
    },
    pan(dx, dy) {
      const scale = (2 * halfSpan) / renderer.domElement.clientHeight
      const half = (layout.width + layout.extension) / 2
      offsetX = clamp(offsetX - dx * scale, -half, half)
      offsetY = clamp(offsetY + dy * scale, -layout.height / 2, layout.height / 2)
    },
    get zoomLevel() {
      return zoom
    },
    zoomBy(factor, point) {
      const next = clamp(zoom * factor, 0.75, Math.max(3, layout?.height / 9 || 1))
      if (point && layout && next !== zoom) {
        const { clientWidth: w, clientHeight: h } = renderer.domElement
        const scale = halfSpan * (1 - zoom / next)
        const dx = (((2 * point.x - w) / h) * scale) / Math.max(0.45, Math.cos(az))
        const dy =
          ((1 - (2 * point.y) / h) * scale + dx * Math.sin(az) * Math.sin(el)) / Math.max(0.55, Math.cos(el))
        const half = (layout.width + layout.extension) / 2
        offsetX = clamp(offsetX + dx, -half, half)
        offsetY = clamp(offsetY + dy, -layout.height / 2, layout.height / 2)
        halfSpan *= zoom / next
      }
      zoom = next
    },
  }
}
