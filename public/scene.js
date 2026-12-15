import { createBuilding } from './building.js'
import { createAmbience } from './ambience.js'
import { choreography } from './architect.js'
import { furnishZones } from './zones.js'
import { readingNook, maquette, draftingTable } from './nook.js'
import * as T from './three.js'
import { mergeGeometries, RoundedBoxGeometry } from './merge.js'
import { createPerson } from './characters.js'
import { buildAtelier } from './atelier.js'
import { makeDesk, makeChair, makeCafe } from './furniture.js'
import { growInside, outdoors } from './garden.js'
import { floorPlan, smooth, mix, dist } from './blocking.js'

function stamp(assembly) {
  // Batch furniture in object space. Chairs and desks always retain separate transforms.
  const bins = new Map()
  assembly.updateMatrixWorld(true)
  assembly.traverse((o) => {
    if (!o.isMesh) return
    const m = o.material
    if (!bins.has(m)) bins.set(m, [])
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    if (!geo.attributes.uv)
      geo.setAttribute(
        'uv',
        new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2),
      )
    geo.applyMatrix4(o.matrixWorld)
    bins.get(m).push(geo)
  })
  const group = new T.Group()
  group.name = assembly.name
  for (const [mat, parts] of bins) {
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.castShadow = mesh.receiveShadow = !mat.isMeshBasicMaterial && !mat.transparent
    group.add(mesh)
  }
  return group
}
function mesh(root, geo, color, x, y, z) {
  const obj = new T.Mesh(
    geo,
    color.isMaterial ? color : new T.MeshStandardMaterial({ color, roughness: 0.68 }),
  )
  obj.position.set(x, y, z)
  obj.castShadow = obj.receiveShadow = !obj.material.transparent
  root.add(obj)
  return obj
}
const box = (root, x, y, z, w, h, d, mat, r = 0) =>
  mesh(root, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), mat, x, y, z)
function addTable(root, plan) {
  const [x, z] = plan.table
  const rug = mesh(
    root,
    new T.CylinderGeometry(1.32, 1.32, 0.008, 64),
    plan.floor ? 0x81aba2 : 0xd5aba0,
    x,
    0.005,
    z,
  )
  rug.scale.x = 1.17
  for (let i = 0; i < 4; i++) {
    const ring = mesh(root, new T.RingGeometry(1.17 + i * 0.032, 1.18 + i * 0.032, 70), 0xf8dcca, x, 0.01, z)
    ring.scale.x = 1.17
    ring.rotation.x = -Math.PI / 2
  }
  mesh(root, new T.CylinderGeometry(0.64, 0.64, 0.077, 64), 0xf3ce9f, x, 0.705, z)
  mesh(root, new T.CylinderGeometry(0.62, 0.59, 0.032, 64), 0xd3a274, x, 0.653, z)
  mesh(root, new T.CylinderGeometry(0.188, 0.23, 0.68, 32), 0xd6ab7a, x, 0.34, z)
  for (let i = 0; i < 26; i++) {
    const a = (i * 2 * Math.PI) / 26
    mesh(
      root,
      new T.CylinderGeometry(0.019, 0.03, 0.635, 7),
      0xe6b684,
      x + Math.cos(a) * 0.202,
      0.323,
      z + Math.sin(a) * 0.202,
    )
  }
  if (plan.floor) root.add(maquette(plan.table))
  // Project drawings at true paper dimensions
  for (const s of [-1, 1]) {
    const folder = new T.Group()
    root.add(folder)
    folder.position.set(x + 0.295 * s, 0.752, z + 0.054 * s)
    folder.rotation.y = 0.14 * s
    box(folder, 0, 0, 0, 0.279, 0.011, 0.34, s > 0 ? 0x728f8a : 0xc7885a, 0.004)
    box(folder, 0, 0.008, 0, 0.235, 0.006, 0.31, 0xfffbf0)
    for (let i = 0; i < 4; i++)
      box(folder, (i - 1.5) * 0.032, 0.012, 0, 0.016, 0.002, 0.18, s > 0 ? 0xbabaac : 0xc3c8b5)
  }
  for (let j = 0; j < 3; j++)
    box(
      root,
      x - 0.045,
      0.753 + j * 0.003,
      z + 0.22 + j * 0.073,
      0.09,
      0.002,
      0.062,
      [0xeac171, 0xf2a7a1, 0x84b59a][j],
    )
}
function study(root, plan) {
  const { x, z } = plan.study
  const glass = new T.MeshPhongMaterial({
    color: 0xadede4,
    specular: 0xe5fff9,
    shininess: 55,
    transparent: true,
    opacity: 0.117,
    depthWrite: false,
  })
  const edge = new T.MeshStandardMaterial({
    color: 0xaf9275,
    metalness: 0.27,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  })
  const wood = new T.MeshStandardMaterial({
    color: 0xe0b785,
    transparent: true,
    opacity: 0.91,
    depthWrite: false,
  })
  const wall = (g, len) => {
    box(g, 0, 1.31, 0, len, 2.58, 0.016, glass)
    for (const y of [0.038, 2.6]) box(g, 0, y, 0, len + 0.014, 0.065, 0.054, wood)
    for (const k of [-1, 1]) box(g, len * 0.5 * k, 1.31, 0, 0.028, 2.57, 0.034, edge)
    for (const y of [0.966, 1.017])
      box(
        g,
        0,
        y,
        0,
        len,
        0.018,
        0.017,
        new T.MeshBasicMaterial({ color: 0xf2f3e3, transparent: true, opacity: 0.59 }),
      )
  }
  function panel(x0, z0, len, side = false) {
    const frame = new T.Group()
    frame.position.set(x0, 0, z0)
    if (side) frame.rotation.y = Math.PI / 2
    wall(frame, len)
    root.add(frame)
    return frame
  }
  panel(x, z - 0.46, 0.92, true)
  panel(x, z - 2.9, 0.94, true)
  panel(x + 1.35, z, 2.7)
  for (const [a, b, c] of [
    [x, z - 1.68, true],
    [x + 2.03, z, false],
    [x + 3.38, z, false],
  ])
    box(root, a, 2.6, b, c ? 0.048 : 1.36, 0.05, c ? 1.6 : 0.048, wood)
  const doors = [-1, 1].map((s) => {
    const panelHalf = panel(x - 0.04, z - 1.68 + s * 0.38, 0.76, true)
    box(panelHalf, s * 0.32, 1.04, 0.033, 0.018, 0.31, 0.028, edge)
    return panelHalf
  })
  const second = panel(x + 3.37, z + 0.048, 1.32)
  box(second, -0.51, 1.02, 0.035, 0.023, 0.32, 0.035, edge)
  return {
    glass,
    animate(actors, cutaway) {
      edge.opacity = mix(0.4, 0.025, cutaway)
      wood.opacity = mix(0.94, 0.045, cutaway)
      glass.opacity = mix(0.105, 0.018, cutaway)
      const proximity = (pos) => Math.min(...actors.map((a) => dist(a.position, pos)))
      const opening = 0.74 * (1 - smooth(proximity([x, z - 1.68]), 0.89, 1.87))
      doors.forEach((door, i) => (door.position.z = z - 1.68 + (i ? 1 : -1) * (0.38 + opening)))
      second.position.x = x + 3.37 - 1.25 * (1 - smooth(proximity([x + 3.37, z]), 0.68, 1.66))
    },
  }
}
// A panoramic lift docks on the open side of the building during a trip.
function glassLift() {
  const cab = new T.Group()
  const brass = 0xbd905d,
    oak = 0xdfb582,
    green = 0x4c776b
  box(cab, 0.015, -0.1, 0, 1.46, 0.2, 1.62, green, 0.065)
  box(cab, 0.015, -0.026, 0, 1.45, 0.056, 1.61, oak, 0.027)
  box(cab, 0, 0.009, 0, 1.15, 0.014, 1.33, 0x93b3a8, 0.006)
  const pane = new T.MeshPhongMaterial({
    color: 0xaed9da,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  })
  for (const sign of [-1, 1]) {
    for (const x of [-0.61, 0.66]) {
      box(cab, x, 1.2, 0.74 * sign, 0.065, 2.4, 0.065, brass, 0.012)
      box(cab, x, 0.44, 0.74 * sign, 0.083, 0.88, 0.083, green, 0.012)
    }
    box(cab, 0.025, 1.19, 0.74 * sign, 1.25, 2.34, 0.025, pane)
    box(cab, 0.025, 1, 0.74 * sign, 1.31, 0.048, 0.066, oak, 0.016)
  }
  box(cab, 0.66, 1.15, 0, 0.02, 2.3, 1.49, pane)
  box(cab, 0.66, 1, 0, 0.065, 0.05, 1.52, oak, 0.018)
  box(cab, 0.01, 2.37, 0, 1.45, 0.13, 1.63, green, 0.05)
  box(cab, 0.01, 2.45, 0, 1.39, 0.045, 1.57, brass, 0.018)
  for (let i = 0; i < 9; i++) box(cab, -0.565 + i * 0.144, 2.48, 0, 0.124, 0.036, 1.39, oak, 0.012)
  box(cab, 0.01, 2.296, 0, 1.32, 0.024, 1.51, new T.MeshBasicMaterial({ color: 0xffefc2 }))
  box(cab, -0.6, 1.22, -0.72, 0.17, 0.42, 0.08, green, 0.022)
  for (let j = 0; j < 3; j++)
    mesh(cab, new T.SphereGeometry(0.034, 12, 8), j === 1 ? 0xffebb9 : brass, -0.6, 1.11 + j * 0.11, -0.67)
  return cab
}
function shadowMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [s, a] of [
    [0, 0.9],
    [0.35, 0.69],
    [0.7, 0.2],
    [1, 0],
  ])
    g.addColorStop(s, 'rgba(62,33,28,' + a + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
function dispose(root) {
  root?.traverse((obj) => {
    obj.geometry?.dispose()
    if (obj.material) {
      if (!obj.material.map?.userData.shared) obj.material.map?.dispose()
      obj.material.dispose()
    }
  })
}
export function createStudio(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    stencil: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.autoClear = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.09
  renderer.setPixelRatio(Math.min(Math.max(1.28, devicePixelRatio), 2))
  const shadowBand = { value: new T.Vector2() }
  // Three computes vViewPosition before shading. Recover each surface
  // position to sweep a soft cloud boundary over the solid room geometry.
  function catchCloud(root) {
    root.traverse(({ material: mat }) => {
      if (!mat?.isMeshStandardMaterial || mat.transparent || mat.userData.cloud) return
      mat.userData.cloud = true
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.cloudBand = shadowBand
        shader.fragmentShader =
          'uniform vec2 cloudBand;\n' +
          shader.fragmentShader.replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
          vec3 gardenPoint = cameraPosition - vViewPosition * mat3(viewMatrix);
          float gap = abs(gardenPoint.x*.009 + gardenPoint.z*.003 - cloudBand.x);
          float shadow = cloudBand.y * (1.-smoothstep(.056,.14,gap));
          reflectedLight.directDiffuse *= 1. - shadow*.78;
          reflectedLight.directSpecular *= 1. - shadow*.86;`,
          )
      }
    })
  }
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 4, -4, 0.1, 65)
  const hemi = new T.HemisphereLight(0xfff9f2, 0xf3cbb2, 2.25)
  const fill = new T.DirectionalLight(0xf8f5ff, 1.2)
  fill.position.set(4, 6, 6)
  const sun = new T.DirectionalLight(0xffeac7, 3.15)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, bottom: -11, top: 11, near: 0.1, far: 38 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.016
  sun.shadow.bias = -0.00014
  scene.add(sun, sun.target, fill, hemi)
  const indices = [0, 1, 2, 3, 4, 5]
  const cast = indices.map(createPerson)
  const workstations = indices.map((i) => stamp(makeDesk(i % 4)))
  const elevations = []
  const portraits = cast.map(({ root, pose }, index) => {
    const i = index % 2
    const view = new T.Scene()
    const eye = new T.OrthographicCamera(-0.33, 0.33, 0.33, -0.33, 0.01, 10)
    eye.position.set(i ? -1.35 : 1.15, 1.98, 3.5)
    eye.lookAt(0, i ? 1.525 : 1.57, 0)
    pose({ look: i ? -0.24 : 0.24, time: 0.14 })
    view.add(root, hemi.clone(), fill.clone())
    renderer.setSize(128, 128, false)
    renderer.setClearColor(i ? 0xdee8dc : 0xefe2e3, 1)
    renderer.clear()
    renderer.render(view, eye)
    const portrait = canvas.toDataURL()
    // Render the same rig and workstation once for distant windows.
    const desk = workstations[index].clone()
    desk.position.z = 0.69
    view.add(desk)
    pose({ sit: 1, time: 0.4 })
    const front = new T.OrthographicCamera(-1.2, 1.2, 0.96, -0.96, 0.1, 10)
    front.position.set(1.25, 1.58, 4)
    front.lookAt(0, 0.84, 0)
    renderer.setClearColor(0, 0)
    renderer.setSize(300, 240, false)
    renderer.clear()
    renderer.render(view, front)
    const image = document.createElement('canvas')
    image.width = 300
    image.height = 240
    image.getContext('2d').drawImage(canvas, 0, 0, 300, 240)
    const tex = new T.CanvasTexture(image)
    tex.colorSpace = T.SRGBColorSpace
    tex.userData.shared = true
    elevations.push(tex)
    return portrait
  })
  renderer.setClearColor(0x000000, 0)
  const seating = indices.map((i) => stamp(makeChair(i % 4)))
  const stools = [0, 1].map((i) => stamp(makeChair(1 - i)))
  const bar = stamp(makeCafe())
  bar.rotation.y = Math.PI / 2
  let actors = [],
    chairs = [],
    desks = [],
    nook,
    canopy
  const cab = glassLift()
  const guests = new Map()
  scene.add(bar, cab, ...stools)
  const lights = Array.from({ length: 7 }, () => new T.PointLight(0xffc07d, 0, 4.6, 1.6))
  scene.add(...lights)
  const shadow = shadowMap()
  shadow.userData.shared = true
  function shade(root, x, z, width, depth, opacity, y = 0.014) {
    const s = mesh(
      root,
      new T.PlaneGeometry(width, depth),
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: shadow, opacity }),
      x,
      y,
      z,
    )
    s.rotation.x = -Math.PI / 2
    s.renderOrder = -1
    return s
  }
  const footShade = [...indices, 6].map(() => shade(scene, 0, 0, 0.98, 0.75, 0.47))
  for (const obj of [...seating, ...stools]) shade(obj, 0, 0, 0.88, 0.88, 0.39)
  let plan, structure, inside, exterior, room, partition, sequenceData, minute, ambience, season
  let width, height
  let aim = [0, 0],
    zoom = 1,
    az = 0.495,
    el = 0.51
  let desiredZoom = 1,
    desiredAz = az,
    desiredEl = el
  const target = new T.Vector3(),
    offset = new T.Vector3()
  let arrival = false,
    follow = -1,
    first = true
  // Bound the cache to one room and one landscape per architectural style.
  // Repeated trips between floors reuse the geometry, including shadow receivers.
  const rooms = [],
    grounds = []
  function rebuild(options, climate, region) {
    if (room) {
      scene.remove(room)
    }
    const prev = plan
    plan = floorPlan(options)
    if (
      prev?.floor !== plan.floor ||
      prev?.guest !== plan.guest ||
      prev?.castStart !== plan.castStart ||
      actors.length !== plan.seats.length
    ) {
      for (const obj of [...actors.map((a) => a.root), ...chairs, ...desks]) scene.remove(obj)
      const start = plan.floor * 2
      actors = plan.seats.map((_, i) => cast[(plan.castStart + i) % 6])
      if (plan.guest !== undefined) {
        if (!guests.has(plan.guest)) guests.set(plan.guest, createPerson(plan.guest))
        actors.push(guests.get(plan.guest))
      }
      chairs = plan.seats.map((_, i) => seating[(start + i) % 4].clone())
      desks = plan.seats.map((_, i) => workstations[(start + i) % 4].clone())
      footShade.forEach((s) => (s.visible = false))
      scene.add(...actors.map((a) => a.root), ...desks, ...chairs)
    }
    const entry = rooms[plan.floor]
    const key = JSON.stringify([plan.width, plan.depth, plan.garden, plan.glass, plan.seats, plan.zones])
    if (entry?.key === key) {
      ;({ room, structure, canopy, partition, nook, ambience } = entry)
    } else {
      if (entry) dispose(entry.room)
      room = new T.Group()
      structure = buildAtelier(plan)
      room.add(structure.root)
      inside = growInside(plan)
      room.add(inside)
      if (plan.zones) furnishZones(room, plan)
      ambience = createAmbience(room, plan, inside)
      canopy = inside.getObjectByName('Citrus canopy')
      if (plan.floor && plan.garden) room.add(draftingTable(plan.bed))
      partition = plan.glass ? study(room, plan) : null
      addTable(room, plan)
      nook = readingNook(plan)
      room.add(nook.root)
      shade(room, ...plan.nook, 3.28, 1.73, 0.6)
      plan.desks.forEach(([x, z]) => {
        shade(room, x, z, 2.65, 1.61, 0.25)
        for (const k of [-1, 1])
          for (const h of [-1, 1]) shade(room, x + k * 0.75, z + h * 0.306, 0.34, 0.34, 0.46)
      })
      if (plan.garden) shade(room, ...plan.bed, 2.28, 2.3, 0.63)
      shade(room, ...plan.cafe, 1.37, 3.5, 0.36)
      shade(room, ...plan.table, 1.45, 1.55, 0.47)
      for (const [x, z] of [
        [-plan.width / 2 + 0.72, plan.depth / 2 - 0.66],
        [plan.width / 2 - 0.6, -plan.depth / 2 + 0.63],
      ])
        shade(room, x, z, 1.2, 1.26, 0.53)
      rooms[plan.floor] = { key, room, structure, canopy, partition, nook, ambience }
    }
    scene.add(room)
    const [bx, bz] = plan.cafe
    bar.position.set(bx, 0, bz)
    lights[0].position.set(-plan.width / 2 + 1, 1.84, bz)
    lights[1].position.set(-plan.width / 2 + 1.15, 1.7, -plan.depth / 2 + 1.1)
    lights[2].position.set(0, plan.floor ? 1.97 : 1.44, 0.8)
    lights[5].position.set(plan.table[0], 1.99, plan.table[1])
    lights[6].position.set(0, 2.36, -plan.depth / 2 + 1.22)
    plan.desks.forEach(([x, z], i) => {
      desks[i].position.set(x, 0, z)
      if (i < 2) lights[3 + i].position.set(x + 0.58, 1.16, z + 0.14)
    })
    changeSeason(climate, region)
    catchCloud(room)
    setStory('coffee')
    minute = undefined
  }
  function changeSeason(next, region) {
    season = next
    const entry = grounds[plan.floor]
    const key = [region, next, plan.width, plan.depth].join('/')
    if (entry?.key === key) exterior = entry.exterior
    else {
      if (entry) dispose(entry.exterior.scene)
      exterior = outdoors(plan, next, region)
      grounds[plan.floor] = { key, exterior }
    }
  }
  function setStory(kind, first = 0, second = 1) {
    sequenceData = choreography(plan, kind, first, second)
    return sequenceData
  }

  let dusk = 0,
    hillside = false
  function setTime(m, air) {
    shadowBand.value.set(air?.offset ?? 0, air?.amount ?? 0)
    const shade = air?.shade ?? 0
    const direct = air?.direct ?? 1
    if (m === minute && shade === sun.userData.shade && direct === sun.userData.direct) return
    Object.assign(sun.userData, { shade, direct })
    minute = m
    dusk = smooth(m, 980, 1020) + (1 - smooth(m, 420, 480))
    const gold = smooth(m, 827, 984),
      early = 1 - smooth(m, 480, 650)
    const phase = Math.max(0, Math.min(1, (m - 480) / 520))
    const bearing = -1.35 + phase * 2.62
    const alt = 0.17 + Math.sin(phase * Math.PI) * 0.89
    sun.position.set(
      Math.sin(bearing) * Math.cos(alt) * 15,
      Math.sin(alt) * 15,
      -Math.cos(bearing) * Math.cos(alt) * 15,
    )
    sun.color.set(0xfff0ce).lerp(new T.Color(0xffa249), gold + early * 0.36)
    sun.intensity = (3.35 + gold * 2.4) * (1 - dusk) * direct * (1 - 0.49 * shade)
    hemi.color.set(0xfffafe).lerp(new T.Color(0xafaaff), dusk)
    hemi.color.lerp(new T.Color(0xb3c6f3), (0.56 * shade + 0.48 * (1 - direct)) * (1 - dusk))
    hemi.intensity = mix(1.73, 0.85, dusk) * (1 + 0.1 * (1 - direct))
    fill.intensity = mix(0.92, 0.48, dusk)
    fill.color.set(0xfffafa).lerp(new T.Color(0xa7c7ff), dusk)
    structure.lighting(dusk + gold * 0.28 + (1 - dusk) * (1 - direct) * 0.38)
    lights.forEach((p, i) => {
      p.intensity = (i > 4 ? 2.34 : i > 2 ? 0.8 : 2.45) * (dusk + gold * 0.22)
    })
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    if (width !== w || height !== h) {
      renderer.setSize(w, h, false)
      width = w
      height = h
    }
    return { w, h }
  }
  const building = createBuilding(renderer, elevations, dispose)
  function adjustCamera(dt, poses, instant, framing) {
    const { w, h } = resize() ?? {}
    if (!w || !h) return
    if (arrival) {
      // Match the head-on window view first, then settle over the desk.
      az = 0.09
      el = 0.145
      zoom = 2.85
      const at = poses[follow]?.position
      if (at) target.set(at[0], 1, at[1])
      arrival = false
    }
    const f = instant || first ? 1 : 1 - Math.exp(-dt * 7)
    az = mix(az, desiredAz, f)
    el = mix(el, desiredEl, f)
    zoom = mix(zoom, framing?.zoom ?? desiredZoom, f)
    const v = Math.sin(az),
      u = Math.cos(az),
      sn = Math.sin(el),
      cs = Math.cos(el)
    const focus = follow >= 0 ? poses[follow] : null
    const extension = cab.visible ? 1.66 : 0
    const W = (plan.width + extension) * u + plan.depth * v
    const H = sn * ((plan.width + extension) * v + plan.depth * u) + 3.47 * cs
    // Keep the room clear of the floating toolbar without cropping close-ups.
    const available = Math.max(h * 0.65, h - (w < 500 ? 82 : 67))
    const margin = hillside ? (1 - smooth(zoom, 1, 1.8)) * (w < 540 ? 0.06 : 0.19) : 0
    const half = (Math.max((W * 1.065 * h) / w, (H * 1.07 * h) / available) * (1 + margin)) / (2 * zoom)
    const asp = w / h
    if (framing) offset.copy(framing.at)
    else if (focus) offset.set(focus.position[0], 1.05 - 0.16 * focus.sit, focus.position[1])
    else offset.set(extension / 2, hillside ? 1.97 : 1.44, 0)
    offset.addScaledVector(new T.Vector3(u, 0, -v), aim[0] * half)
    offset.addScaledVector(new T.Vector3(-v * sn, cs, -u * sn), aim[1] * half)
    target.lerp(offset, f)
    camera.position.set(v * cs * 24, sn * 24, u * cs * 24).add(target)
    camera.lookAt(target)
    Object.assign(camera, { left: -half * asp, right: half * asp, top: half, bottom: -half })
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    first = false
  }
  function render({
    t,
    dt,
    now,
    ambientTime = now,
    minutes,
    observed,
    weather = true,
    air,
    rain = false,
    setting = 'studio',
    level = 0,
    occupied,
    speaker = -1,
    trip = 0,
    instant = false,
    quiet = false,
    director = false,
  }) {
    hillside = setting === 'hillside'
    setTime(minutes, air)
    const frame = sequenceData.sample(t)
    if (observed)
      frame.actors = observed.map((state, i) => {
        const p = plan.seats[i]
        const beat = (now + i * 12) % 39
        return {
          position: p,
          chair: p,
          yaw: 0,
          swivel: 0,
          meetingSlide: 0,
          sit: 1,
          wave: state === 'waiting' ? 1 : 0,
          talk: i === speaker ? 1 : 0,
          stretch:
            !quiet && state === 'idle' && i !== speaker
              ? smooth(beat, 5, 6.2) * (1 - smooth(beat, 7.4, 8.65))
              : 0,
          look: state === 'waiting' ? 0.31 : 0,
          type: ['working', 'write', 'plan', 'github', 'test', 'teams'].includes(state) ? 1 : 0,
          listen: state === 'read' ? 0.37 : 0,
        }
      })
    cab.visible = trip !== 0
    const elevation = trip * (frame.height || 0) * 1.46
    cab.position.set(plan.lift[0], elevation, plan.lift[1])
    for (let i = 0; i < actors.length; i++) {
      const pose = frame.actors[i],
        actor = actors[i]
      actor.root.visible = occupied ? !!occupied[i] : !observed || !!observed[i]
      if (!observed && !sequenceData.ids.includes(i)) {
        for (const other of frame.actors) {
          if (!other.walk) continue
          const near = (1 - smooth(dist(pose.position, other.position), 0.8, 1.8)) * other.walk
          pose.look = (pose.look ?? 0) + 0.55 * Math.tanh((other.position[0] - pose.position[0]) * 3) * near
          pose.listen = Math.max(pose.listen ?? 0, 0.65 * near)
        }
      }
      footShade[i].visible = actor.root.visible
      const elevator = i === sequenceData.ids[0] ? elevation : 0
      actor.root.position.set(pose.position[0], elevator, pose.position[1])
      actor.root.rotation.y = pose.yaw
      actor.pose({ ...pose, time: now })
      footShade[i].position.set(pose.position[0], 0.021 + elevator, pose.position[1])
      if (!chairs[i]) continue
      chairs[i].position.set(pose.chair[0], 0, pose.chair[1])
      chairs[i].rotation.y = pose.swivel
    }
    for (let i = 0; i < 2; i++) {
      const pose = frame.actors[sequenceData.ids[i]] ?? { meetingSlide: 0 }
      const s = i ? 1 : -1
      stools[i].position.set(plan.stools[i][0] + s * 0.62 * pose.meetingSlide, 0, plan.stools[i][1])
      stools[i].rotation.y = (-s * Math.PI) / 2
    }
    if (partition) {
      const [x, z] = frame.actors[follow >= 0 ? follow : sequenceData.ids[0]].position
      const cut =
        smooth(x, plan.study.x - 1.05, plan.study.x - 0.14) *
        (1 - smooth(z, plan.study.z - 0.2, plan.study.z + 0.62))
      partition.animate(
        frame.actors.filter((_, i) => actors[i].root.visible),
        cut,
      )
    }
    // Pan in during the approach, then give the actors room to walk home.
    let framing
    if (director && !observed) {
      const [, , arrive, leave] = sequenceData.chapters
      const factor =
        smooth(t, Math.max(0.5, arrive - 4), arrive + 0.32) * (1 - smooth(t, leave, leave + 3.15))
      const isBreak = ['coffee', 'read', 'lift'].includes(sequenceData.kind)
      const [a, b] = sequenceData.ids.map((i) => frame.actors[i]?.position)
      const mid = isBreak ? [a[0] - 0.35, a[1]] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const at = new T.Vector3(0, 1.44, 0).lerp(
        new T.Vector3(mid[0], sequenceData.kind === 'review' ? 0.89 : 1.04, mid[1]),
        factor,
      )
      framing = { at, zoom: mix(1, Math.min(2.54, canvas.clientWidth / 325 + 1), factor) }
    }
    adjustCamera(dt, frame.actors, instant, framing)
    if (canopy) {
      // Project the line of sight onto the floor. Fade the crown only when
      // the trunk is closer to the camera and overlaps a visible character.
      let obscured = 0
      frame.actors.forEach((p, i) => {
        if (!actors[i].root.visible) return
        const dx = plan.bed[0] - p.position[0],
          dz = plan.bed[1] - p.position[1]
        const front = dx * Math.sin(az) + dz * Math.cos(az)
        const side = Math.abs(dx * Math.cos(az) - dz * Math.sin(az))
        const mask =
          smooth(front, 0.22, 0.75) *
          (1 - smooth(front * Math.tan(el), 1.4, 2.24)) *
          (1 - smooth(side, 0.36, 1.11))
        obscured = Math.max(obscured, mask)
      })
      for (const [i, part] of canopy.children.entries()) {
        part.material.opacity = mix(1, i ? 0.016 : 0.084, 1 - Math.pow(1 - obscured, 2))
      }
    }
    nook.update(now)
    ambience.shafts(sun, air, dusk)
    ambience.update({ time: ambientTime, dusk, season, weather, rain, quiet })
    exterior.update(
      ambientTime,
      dusk,
      weather && !quiet,
      minutes,
      az,
      el,
      quiet,
      hillside ? { camera, target, level } : null,
      air,
    )
    renderer.clear()
    renderer.render(exterior.scene, camera)
    renderer.clearDepth()
    renderer.render(scene, camera)
    const labels = frame.actors.map((p, i) => {
      const v = new T.Vector3(
        p.position[0],
        (i % 2 ? 1.86 : 1.99) -
          0.35 * p.sit +
          (i === sequenceData.ids[0]
            ? elevation + (trip && dist(p.position, plan.lift) < 0.8 ? 0.68 : 0)
            : 0),
        p.position[1],
      ).project(camera)
      return { left: ((1 + v.x) * width) / 2, top: ((1 - v.y) * height) / 2 }
    })
    return { ...frame, labels, zoom }
  }
  function followActor(i) {
    aim = [0, 0]
    follow = i
    desiredZoom = i < 0 ? 1 : 2.32
  }
  function reset() {
    followActor(-1)
    desiredAz = 0.495
    desiredEl = 0.51
  }
  return {
    building,
    loadView(region) {
      return new T.TextureLoader().loadAsync(region + '.webp')
    },
    arriveAtWindow() {
      arrival = true
    },
    renderBuilding(options) {
      if (!resize()) return
      setTime(options.minutes, options.air)
      return building.render({ ...options, exterior, dusk, season })
    },
    get portraits() {
      return actors.map((_, i) => portraits[i === plan.seats.length ? plan.guest : (plan.castStart + i) % 6])
    },
    rebuild,
    changeSeason,
    setStory,
    render,
    reset,
    followActor,
    get sequence() {
      return sequenceData
    },
    zoomBy(s) {
      desiredZoom = T.MathUtils.clamp(desiredZoom * s, 0.75, 4.25)
    },
    pan(x, y) {
      aim[0] = T.MathUtils.clamp(aim[0] - (2 * x) / height, -2.5, 2.5)
      aim[1] = T.MathUtils.clamp(aim[1] + (2 * y) / height, -2.5, 2.5)
    },
    orbit(x, y) {
      desiredAz = T.MathUtils.clamp(desiredAz + x * 0.008, 0.07, 1.49)
      desiredEl = T.MathUtils.clamp(desiredEl + y * 0.006, 0.038, Math.PI / 2 - 0.001)
    },
    pick(x, y) {
      const ray = new T.Raycaster()
      ray.setFromCamera(new T.Vector2((2 * x) / width - 1, 1 - (2 * y) / height), camera)
      const hit = ray.intersectObjects(
        actors.filter((a) => a.root.visible).map((a) => a.root),
        true,
      )[0]
      if (!hit) return -1
      let node = hit.object
      while (node.parent !== scene) node = node.parent
      return actors.findIndex((a) => a.root === node)
    },
  }
}
