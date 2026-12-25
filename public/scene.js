import { readingCircle } from './reading-circle.js'
import { refractor } from './refractor.js'
import { centerpiece } from './hq-collection.js'
import { guestPose, guestView, hostPose } from './hq-guest.js'
import { seatTable } from './shared-glance.js'
import { createStereo, updateStereo, stereoView } from './stereo.js'
import { recordSpots } from './stereo-picking.js'
import { roomPicker } from './room-picking.js'
import { aisleMove, catCamera, windowSeat } from './cat-camera.js'
import { liftLayers, ridePose } from './ride.js'
import { nudges } from './nudge.js'
import { deskSignals } from './desk-signals.js'
import { spring } from './spring.js'
import { renderLandscape, renderVeil, terrainBlocks } from './exterior-depth.js'
import { sunlight } from './climate.js'
import { daylight } from './core.js'
import { fitLens, aimLens } from './lens.js'
import { createBuilding } from './building.js'
import { floorRise, storeyHeight } from './hillside.js'
import { createCampus } from './campus-scene.js'
import { deskRhythm, passingGlance } from './desk-rhythm.js'
import { stationProps, arrangeDesk } from './desk-objects.js'
import { shawl } from './away-shawl.js'
import { courtyard } from './courtyard.js'
import { createAmbience, gust } from './ambience.js'
import { scatteredLight, sunlitAir } from './daylight.js'
import { cleanDecor } from './decor.js'
import { decorateRooms, decorSpots, decorView } from './decor-scene.js'
import { choreography } from './architect.js'
import { roomLight } from './room-light.js'
import { pictureFinish } from './picture-finish.js'
import { softenShadows, sunWidth } from './soft-shadow.js'
import { groundHeight } from './levels.js'
import { terracePlan } from './veranda-plan.js'
import { waterLevel } from './garden-water.js'
import { furnishZones } from './zones.js'
import { readingNook, maquette, draftingTable } from './nook.js'
import * as T from './three.js'
import { mergeGeometries, RoundedBoxGeometry } from './merge.js'
import { portraitStudio } from './portrait-studio.js'
import { faces } from './wardrobe.js'
import { castRigs } from './cast-rigs.js'
import { createPerson } from './characters.js'
import { zoomAim } from './zoom-navigation.js'
import { atelierSurfaces, buildAtelier } from './atelier.js'
import { cornerPots } from './architecture.js'
import { makeDesk, makeChair, makeCafe, studioFinishes } from './furniture.js'
import { tableGarden } from './table-gardens.js'
import { growInside, outdoors } from './garden.js'
import { keepPrograms } from './kept-programs.js'
import { readyPrograms } from './ready-programs.js'
import { floorPlan, smooth, mix, dist, tableArrival, lobbyBoard } from './blocking.js'
import { deskGreeting, greetingLength } from './gesture-beats.js'
import { backgroundDesks, liveMotion, seated } from './live-motion.js'
import { onTerrace } from './terrace-talks.js'
import { sofa } from './cat-sites.js'
import { freePlace, seatView, terracePlaces } from './terrace-seat.js'
import { deliveryCard, invitation } from './delivery-card.js'
import { takeEye, walkScene } from './walk-scene.js'
import { liftDoors } from './lift-doors.js'
import { liftLining } from './lift-lining.js'
import { liftControls } from './lift-controls.js'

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
function addTable(root, plan, map) {
  const [x, z] = plan.table
  const grained = (color) => new T.MeshStandardMaterial({ color, map, roughness: 0.6 })
  mesh(root, new T.CylinderGeometry(0.64, 0.64, 0.077, 64), grained(0xf3ce9f), x, 0.705, z)
  mesh(root, new T.CylinderGeometry(0.62, 0.59, 0.032, 64), grained(0xd3a274), x, 0.653, z)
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
    doors: [...doors, second],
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
function glassLift(map) {
  const cab = new T.Group()
  const brass = 0xbd905d,
    oak = 0xdfb582,
    green = 0x4c776b
  box(cab, 0.015, -0.1, 0, 1.46, 0.2, 1.62, green, 0.065)
  box(cab, 0.015, -0.026, 0, 1.45, 0.056, 1.61, oak, 0.027)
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
  liftLining(cab, map)
  cab.userData.doors = liftDoors(cab)
  cab.userData.buttons = liftControls(cab)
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
    obj.skeleton?.dispose()
    // Three keeps one buffer per instanced mesh, apart from its geometry.
    if (obj.isInstancedMesh) obj.dispose()
    obj.geometry?.dispose()
    if (obj.material) {
      if (!obj.material.map?.userData.shared) obj.material.map?.dispose()
      obj.material.dispose()
    }
  })
}
export function createStudio(canvas) {
  softenShadows()
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    stencil: true,
    powerPreference: 'high-performance',
  })
  keepPrograms(renderer)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.autoClear = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.09
  // Walking asks for smooth movement first. Slower computers give up detail.
  let detailLevel = 0,
    shadowTurn = 0
  const pixelRatio = () => Math.min(Math.max(1.28, devicePixelRatio), 2) * [1, 0.8, 0.66, 0.5][detailLevel]
  renderer.setPixelRatio(pixelRatio())
  const { catchLight, water: waterLight, cloudBand: shadowBand } = roomLight()
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(45, 1, 0.1, 1200)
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
  sunWidth(sun)
  scene.add(sun, sun.target, fill, hemi)
  const indices = [0, 1, 2, 3, 4, 5]
  const cast = indices.map(createPerson)
  const finishes = studioFinishes()
  const workstations = indices.map((i) => stationProps(makeDesk(i % 4, finishes), stamp))
  const photos = portraitStudio(renderer, cast, hemi, fill)
  const { portraits } = photos
  renderer.setClearColor(0x000000, 0)
  const seating = indices.map((i) => stamp(makeChair(i % 4)))
  // Someone with a saved conversation leaves a shawl on their chair.
  const wrap = shawl()
  for (const chair of seating) chair.add(wrap.clone())
  const stools = [0, 1].map((i) => stamp(makeChair(1 - i)))
  const bar = stamp(makeCafe(finishes))
  bar.rotation.y = Math.PI / 2
  let actors = [],
    chairs = [],
    desks = [],
    nook,
    canopy
  const surfaces = atelierSurfaces()
  const cab = glassLift(surfaces.ash)
  const roomCast = castRigs(createPerson, cast)
  const landingCast = castRigs(createPerson)
  let turns = []
  const liveDesk = liveMotion()
  const floorRoot = new T.Group()
  const card = deliveryCard()
  scene.add(floorRoot, cab)
  floorRoot.add(bar, ...stools, card)
  const lights = Array.from({ length: 7 }, () => new T.PointLight(0xffc07d, 0, 4.6, 1.6))
  scene.add(...lights)
  const shadow = shadowMap()
  shadow.userData.shared = true
  const inside = walkScene(floorRoot, dispose, scene, surfaces)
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
    // A shadow is painted on, not stood on.
    s.userData.unfelt = true
    return s
  }
  const footShade = [...indices, 6].map(() => shade(floorRoot, 0, 0, 0.98, 0.75, 0.47))
  for (const obj of [...seating, ...stools]) shade(obj, 0, 0, 0.88, 0.88, 0.39)
  let pickObject,
    plan,
    structure,
    exterior,
    room,
    stereo,
    invite,
    partition,
    sequenceData,
    minute,
    ambience,
    season
  let width, height
  // Keep both sides of the studio visible past the citrus crown.
  const homeAngle = { az: 0.39, el: 0.345 }
  let aim = [0, 0],
    zoom = 1,
    dolly = 0,
    aisle = 0,
    az = homeAngle.az,
    el = homeAngle.el
  let desiredZoom = 1,
    desiredAz = az,
    desiredEl = el
  const target = new T.Vector3(),
    offset = new T.Vector3()
  let arrival = false,
    follow = -1,
    occupants,
    first = true
  // The project keeps its active floor and one landing. The four fixed HQ rooms
  // live only for a visit. Keep the home room ready for the return journey.
  const preparing = new Map()
  const rooms = new Map()
  let catId
  function setCat(id) {
    catId = id
    for (const entry of rooms.values()) entry.nook.setCat(id, dispose)
  }
  const roomDecor = decorateRooms(catchLight, dispose)
  let decor = {},
    picture,
    decorDirty = false,
    decorFocus,
    decorScale = 1
  function setDecor(value) {
    decor = cleanDecor(value)
    decorDirty = true
  }
  function setPicture(image) {
    if (picture === image) return
    picture = image
    decorDirty = true
  }
  // A burst of selections, or preview immediately followed by cancellation,
  // needs only the final set of meshes on the next painted frame.
  function refreshDecor() {
    for (const entry of rooms.values()) {
      entry.dressing.apply(decor, entry.structure.region, picture)
      entry.dressing.lighting(interiorLight)
    }
    decorDirty = false
  }
  // Regional objects change without moving any furniture, actors or lift.
  function shell(entry, plan, region) {
    const previous = entry.structure
    if (previous && previous.region === region) return entry
    if (previous) {
      previous.root.removeFromParent()
      dispose(previous.root)
      entry.tableGarden.removeFromParent()
      dispose(entry.tableGarden)
    }
    const next = buildAtelier(plan, region, surfaces)
    const wing = courtyard(plan, next.region)
    next.root.add(wing.root)
    next.garden = wing.root
    next.gardenPose = wing.pose
    entry.tableGarden = tableGarden(plan, next.region)
    entry.table.add(entry.tableGarden)
    catchLight(entry.tableGarden)
    catchLight(next.root)
    entry.room.add(next.root)
    entry.structure = next
    entry.dressing.apply(decor, next.region, picture)
    entry.dressing.lighting(interiorLight)
    return entry
  }

  function roomFor(plan, region, warm = false) {
    const key = JSON.stringify([
      plan.floor,
      plan.storey,
      plan.frontage,
      plan.headquarters,
      plan.form,
      plan.bed,
      plan.table,
      plan.veranda,
      plan.draft,
      plan.telescope,
      plan.lounge,
      plan.width,
      plan.depth,
      plan.garden,
      plan.glass,
      plan.seats,
      plan.zones,
    ])
    if (rooms.has(key)) return shell(rooms.get(key), plan, region)
    if (!plan.headquarters) evictRooms()
    let job = preparing.get(key)
    if (!job) {
      // Only the latest plan is worth finishing.
      preparing.clear()
      job = buildRoom(plan, region)
      preparing.set(key, job)
    }
    let step = job.next()
    if (warm && !step.done) return
    while (!step.done) step = job.next()
    preparing.delete(key)
    const entry = step.value
    // A display choice can change while this floor is warming up.
    entry.nook.setCat(catId, dispose)
    rooms.set(key, entry)
    return entry
  }
  function evictRooms(visiting = false) {
    for (const [id, entry] of rooms) {
      if (visiting ? !entry.headquarters : entry.room === room) continue
      entry.room.removeFromParent()
      dispose(entry.room)
      rooms.delete(id)
    }
  }
  // Yield between independent batches. A click can finish the same build
  // immediately without constructing duplicate geometry or moving a rig.
  function* buildRoom(plan, region) {
    const roomGroup = new T.Group()
    const inside = growInside(plan)
    roomGroup.add(inside)
    yield
    if (plan.zones) furnishZones(roomGroup, plan, finishes.album)
    const ambience = createAmbience(roomGroup, plan, inside)
    yield
    const canopy = inside.getObjectByName('Citrus canopy')
    if (plan.headquarters) {
      const model = centerpiece(T, plan.floor)
      const rotor = model.getObjectByName('rotor')
      rotor?.removeFromParent()
      const exhibit = stamp(model)
      if (rotor) {
        const pivot = new T.Group()
        pivot.name = 'display axis'
        pivot.rotation.order = 'ZXY'
        pivot.position.copy(rotor.position)
        pivot.rotation.copy(rotor.rotation)
        rotor.position.set(0, 0, 0)
        rotor.rotation.set(0, 0, 0)
        pivot.add(stamp(rotor))
        exhibit.add(pivot)
      }
      exhibit.position.set(plan.bed[0], 0, plan.bed[1])
      const collection = new T.Group()
      collection.name = 'collection'
      collection.add(exhibit)
      if (plan.telescope) {
        const lens = stamp(refractor(T))
        lens.name = 'refractor'
        lens.position.set(plan.telescope[0], 0.11, plan.telescope[1])
        collection.add(lens)
        shade(roomGroup, ...plan.telescope, 3.9, 3.9, 0.48)
      }
      if (plan.lounge) {
        collection.add(readingCircle(plan.lounge))
        for (const dx of [-0.79, 0.79])
          shade(roomGroup, plan.lounge[0] + dx, plan.lounge[1], 1.25, 1.27, 0.47, 0.025)
      }
      if (plan.draft) {
        collection.add(draftingTable(plan.draft))
        shade(roomGroup, ...plan.draft, 1.94, 1.46, 0.46)
      }
      roomGroup.add(collection)
      yield
    } else if (plan.floor && plan.garden) roomGroup.add(draftingTable(plan.bed))
    const partition = plan.glass ? study(roomGroup, plan) : null
    const table = new T.Group()
    addTable(table, plan, surfaces.ash)
    // The meeting table stands on the lounge floor with everything on it.
    const low = groundHeight(plan, ...plan.table)
    table.position.y = low
    const invite = invitation(plan.table)
    table.add(invite)
    roomGroup.add(table)
    const stereo = createStereo(plan)
    roomGroup.add(stereo)
    yield
    const nook = readingNook(plan, catId)
    roomGroup.add(nook.root)
    shade(roomGroup, ...plan.nook, 3.28, 1.73, 0.6)
    nook.shadeWith(shade, catchLight)
    plan.desks.forEach(([x, z]) => {
      shade(roomGroup, x, z, 2.62, 1.59, 0.28)
      shade(roomGroup, x + 0.51, z + 0.04, 0.62, 0.95, 0.31)
      for (const k of [-1, 1])
        for (const h of [-1, 1]) shade(roomGroup, x + k * 0.75, z + h * 0.306, 0.34, 0.34, 0.46)
    })
    if (plan.garden) shade(roomGroup, ...plan.bed, 2.28, 2.3, 0.63)
    shade(roomGroup, ...plan.cafe, 1.37, 3.5, 0.36)
    shade(roomGroup, ...plan.table, 1.45, 1.55, 0.47, low + 0.014)
    for (const [x, z, , y] of cornerPots(plan.width, plan.depth, plan.frontage))
      shade(roomGroup, x, z, 1.2, 1.26, 0.53, y + 0.014)
    yield
    catchLight(roomGroup)
    const dressing = plan.headquarters ? { apply() {}, lighting() {} } : roomDecor(plan, roomGroup, nook)
    yield
    const built = shell(
      { room: roomGroup, table, stereo, invite, canopy, partition, nook, ambience, dressing },
      plan,
      region,
    )
    built.headquarters = plan.headquarters
    return built
  }

  const layers = liftLayers(renderer)
  let landing
  function prepareLift(destination) {
    if (landing?.destination === destination) return
    const next = floorPlan(destination.plan)
    const entry = roomFor(next, structure.region)
    const root = new T.Group()
    // Identical layouts can share the room during the two render passes.
    if (entry.room !== room) root.add(entry.room)
    const counter = bar.clone()
    counter.position.set(next.cafe[0], 0, next.cafe[1])
    root.add(counter)
    stools.forEach((stool, i) => {
      const seat = stool.clone()
      seat.position.set(next.stools[i][0], groundHeight(next, ...next.stools[i]), next.stools[i][1])
      seat.rotation.y = i ? -Math.PI / 2 : Math.PI / 2
      root.add(seat)
    })
    const seated = []
    const nearby = landingCast(next.looks.filter((_, i) => i !== destination.away && destination.people[i]))
    next.seats.forEach(([x, z], i) => {
      const model = (next.floor * 2 + i) % 4
      const desk = workstations[model].clone(),
        chair = seating[model].clone()
      desk.position.set(x, 0, z + 0.7)
      const empty = i === destination.away
      chair.position.set(x, 0, z - (empty ? 0.68 : 0))
      root.add(desk, chair)
      if (empty || !destination.people[i]) return
      const actor = nearby[seated.length]
      actor.root.position.set(x, 0, z)
      actor.root.visible = true
      actor.root.rotation.y = 0
      root.add(actor.root)
      seated.push(actor)
    })
    landing = { destination, root, next, entry, seated }
    layers.prepare()
    // Request shader compilation before the first frame of the ride. Nothing
    // waits for it. Polling would outlive a landing discarded before the trip.
    renderer.compile(root, camera, scene)
  }

  let grounds, groundPlan, projectPlan, guestWalk
  // Counts each time the walls, planting or furniture may have moved.
  let layoutVersion = 0
  function rebuild(options, climate, region, footprint) {
    layoutVersion++
    landing = null
    groundPlan = footprint ?? options
    if (room) {
      floorRoot.remove(room)
    }
    const prev = plan
    plan = floorPlan(options)
    guestWalk = plan.headquarters && plan.guest !== undefined ? tableArrival(plan) : null
    if (
      prev?.floor !== plan.floor ||
      prev?.guest !== plan.guest ||
      prev?.castStart !== plan.castStart ||
      plan.looks.some((look, i) => look !== prev?.looks[i]) ||
      actors.length !== plan.seats.length
    ) {
      for (const obj of [...actors.map((a) => a.root), ...chairs, ...desks]) floorRoot.remove(obj)
      const start = plan.floor * 2
      actors = roomCast(plan.guest === undefined ? plan.looks : [...plan.looks, plan.guest])
      chairs = plan.seats.map((_, i) => seating[(start + i) % 4].clone())
      desks = plan.seats.map((_, i) => workstations[(start + i) % 4].clone())
      turns = []
      footShade.forEach((s) => (s.visible = false))
      floorRoot.add(...actors.map((a) => a.root), ...desks, ...chairs)
    }
    const entry = roomFor(plan, region)
    ;({ room, table, stereo, invite, structure, canopy, partition, nook, ambience } = entry)
    floorRoot.add(room)
    const [bx, bz] = plan.cafe
    bar.position.set(bx, 0, bz)
    lights[0].position.set(-plan.width / 2 + 1, 1.84, bz)
    lights[1].position.set(-plan.width / 2 + 1.15, 1.7, -plan.depth / 2 + 1.1)
    lights[2].position.set(0, plan.floor ? 1.97 : 1.44, 0.8)
    if (plan.telescope) lights[4].position.set(plan.telescope[0] + 0.56, 2.22, plan.telescope[1] + 0.78)
    if (plan.lounge) lights[4].position.set(plan.lounge[0], 1.22, plan.lounge[1] - 0.61)
    // Keep the light count stable so a floor switch doesn't compile a new
    // family of lighting shaders on its first frame.
    lights[4].visible = plan.headquarters || plan.desks.length > 1 || !!plan.telescope || !!plan.lounge
    lights[4].userData.unlit = plan.headquarters && plan.desks.length < 2 && !plan.telescope && !plan.lounge
    lights[5].position.set(plan.table[0], 1.99 + groundHeight(plan, ...plan.table), plan.table[1])
    lights[6].position.set(0, 2.36, -plan.depth / 2 + 1.22)
    plan.desks.forEach(([x, z], i) => {
      desks[i].position.set(x, 0, z)
      chairs[i].position.set(plan.seats[i][0], 0, plan.seats[i][1])
      if (i < 2) lights[3 + i].position.set(x + 0.58, 1.16, z + 0.14)
    })
    pickObject = roomPicker({
      plan,
      exhibit: plan.headquarters && room.getObjectByName('collection'),
      table: entry.table,
      bar,
      nook,
      stereo,
      desks,
      chairs,
      actors,
      lift: cab,
      doors: partition?.doors,
    })
    signals.clear()
    changeSeason(climate, region)
    setStory('coffee')
    minute = undefined
  }
  const groundsKey = (plan, season, region) => [
    season,
    region,
    plan.width,
    plan.groundFloor?.width,
    plan.groundFloor?.depth,
    plan.groundFloor?.frontage?.recess,
    plan.groundFloor?.form,
    plan.groundFloor?.veranda,
    plan.form,
    plan.depth,
    plan.floor,
    plan.veranda,
    !!plan.headquarters,
  ].join('/')
  // The grounds a growing building will need, while somebody is walking about.
  let coming
  /** Do a little of the work for a changed building. True once the change itself is quick. */
  function prepare(options, climate, region, footprint) {
    const next = floorPlan(options)
    if (!roomFor(next, region, true)) return false
    const key = groundsKey(footprint, climate, region)
    if (key === grounds) return true
    if (coming?.key !== key) coming = { key, made: outdoors(footprint, climate, region) }
    if (!coming.made.prepare()) return false
    // Where feet can go out there is worked out on the first question.
    coming.made.ground?.height(0, 0)
    return true
  }
  function changeSeason(next, region, footprint = groundPlan) {
    layoutVersion++
    finishes.change(region)
    groundPlan = footprint
    season = next
    structure?.planting(season)
    if (!groundPlan) return
    const key = groundsKey(groundPlan, next, region)
    if (grounds === key) return
    if (structure && structure.region !== region) {
      structure = roomFor(plan, region).structure
      structure.planting(season)
      if (landing) shell(landing.entry, landing.next, region)
      minute = undefined
      // A different terrace has its own seats and its own way out to them.
      if (sequenceData?.region) setStory(sequenceData.kind, ...sequenceData.ids)
    }
    if (exterior) dispose(exterior.scene)
    exterior = coming?.key === key ? coming.made : outdoors(groundPlan, next, region)
    coming = undefined
    grounds = key
  }
  // Keep the same place for the whole visit, unless the room itself changes.
  let viewerSeat,
    present
  function seatFor(people) {
    const { region } = structure
    if (viewerSeat?.plan !== plan || viewerSeat.region !== region)
      viewerSeat = { plan, region, places: terracePlaces(plan, region) }
    const { places } = viewerSeat
    const index = freePlace(places, people, region, plan.storey ?? plan.floor, viewerSeat.index)
    if (index !== viewerSeat.index) {
      viewerSeat.index = index
      viewerSeat.view = places[index] && seatView(places[index])
      if (viewerSeat.view) viewerSeat.view.at = new T.Vector3(...viewerSeat.view.at)
    }
    return viewerSeat.view
  }
  function setStory(kind, first = 0, second = 1) {
    landing = null
    sequenceData = choreography(plan, kind, first, second, structure?.region)
    return sequenceData
  }

  // What answers when it is pointed at, and how far the lift has come.
  const greetings = nudges()
  const signals = deskSignals()
  floorRoot.add(signals.root)
  const arriving = spring({ duration: 0.7, bounce: 0.15 })
  let table,
    deployed = 0,
    parked = false
  // The garden answers only where nothing in the room is in front of it.
  let notice
  const outside = new T.Raycaster()
  const centre = new T.Vector2()
  // Only the ground floor opens onto the garden.
  const garden = () => (!(plan.storey ?? plan.floor) ? exterior?.ground : undefined)
  function waterside() {
    const spot = garden()?.shore()
    return spot ? [{ id: 'shore', title: 'Down by the water', x: spot[0], z: spot[1], yaw: -2.2 }] : []
  }
  /** How much of the building someone standing in it can see, and how far up they are. */
  function tower({ ride, blend = 1 }, level, floors) {
    const at = ride?.level ?? level
    return {
      rise: mix(floorRise(at), at * storeyHeight, blend),
      ...(blend === 1 && { tower: { floors, room: level, above: true } }),
    }
  }
  function pickOutside(x, y) {
    const places = hillside && !plan.headquarters && exterior?.scene.userData.places
    if (!places || !width || !height) return
    outside.setFromCamera(new T.Vector2((2 * x) / width - 1, 1 - (2 * y) / height), camera)
    const found = places.pick(outside.ray)
    if (!found || terrainBlocks(exterior, outside.ray, found.distance)) return
    outside.far = found.distance
    const covered = outside.intersectObject(floorRoot, true).some(({ object }) => {
      if (object.material?.visible === false || object.material?.opacity < 0.55) return false
      for (let node = object; node; node = node.parent) if (!node.visible) return false
      return true
    })
    outside.far = Infinity
    if (!covered) return { action: found.action }
  }

  let interiorLight = 0,
    dusk = 0,
    hillside = false
  function setTime(m, air) {
    const scattered = scatteredLight(air)
    shadowBand.value.set(air?.offset ?? 0, (air?.amount ?? 0) * (1 - scattered))
    const shade = (air?.shade ?? 0) * (1 - scattered)
    const direct = air?.direct ?? 1
    if (
      m === minute &&
      shade === sun.userData.shade &&
      direct === sun.userData.direct &&
      scattered === sun.userData.scattered
    )
      return
    Object.assign(sun.userData, { shade, direct, scattered })
    minute = m
    dusk = daylight(m).dusk
    const gold = smooth(m, 827, 984),
      early = 1 - smooth(m, 480, 650)
    const elevation = sunlight(sun.position, m).y
    sun.position.multiplyScalar(15)
    sun.color.set(0xfff0ce).lerp(new T.Color(0xffa249), gold + early * 0.36)
    const beam = (3.35 + gold * 2.4) * (1 - dusk) * direct * (1 - 0.49 * shade)
    sun.intensity = beam * (1 - scattered)
    hemi.color.set(0xfffafe).lerp(new T.Color(0xafaaff), dusk)
    hemi.color.lerp(new T.Color(0xb3c6f3), (0.56 * shade + 0.48 * (1 - direct)) * (1 - dusk))
    hemi.intensity = mix(1.73, 0.85, dusk) * (1 + 0.1 * (1 - direct))
    // Return part of the scattered beam to the room as diffuse skylight.
    hemi.intensity += beam * scattered * (0.1 + 0.3 * elevation)
    fill.intensity = mix(0.92, 0.48, dusk)
    fill.color.set(0xfffafa).lerp(new T.Color(0xa7c7ff), dusk)
    interiorLight = dusk + gold * 0.28 + (1 - dusk) * (1 - direct) * 0.38
    structure.lighting(interiorLight)
    for (const entry of rooms.values()) entry.dressing.lighting(interiorLight)
    lights.forEach((p, i) => {
      p.intensity = p.userData.unlit ? 0 : (i > 4 ? 2.34 : i > 2 ? 0.8 : 2.45) * (dusk + gold * 0.22)
    })
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    const ratio = pixelRatio()
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    if (width !== w || height !== h) {
      renderer.setSize(w, h, false)
      width = w
      height = h
    }
    return { w, h }
  }
  const develop = pictureFinish(renderer)
  const building = createBuilding(renderer, dispose, develop)
  function adjustCamera(dt, poses, instant, framing, ride, frameWidth) {
    const { w: fullWidth, h } = resize() ?? {}
    const w = frameWidth || fullWidth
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
    const near = framing?.closeUp ? 1 : 0
    const crossing = aisle !== near
    const move = crossing && aisleMove(aisle, near, dt, instant || first)
    if (move) aisle = move.position
    const f = move ? move.fraction : instant || first ? 1 : 1 - Math.exp(-dt * 7)
    // Sweep clear of the desk in front of the window seat, then ease back
    // to the user's original angle as the reader leaves.
    const reading = framing?.reading ?? 0
    // Land on the exact target once the remaining movement is subpixel.
    // A still view can then stop scheduling frames, even on slow displays.
    const approach = (from, to) => (Math.abs(from - to) < 0.0001 || f === 1 ? to : mix(from, to, f))
    const locked = framing?.locked
    const exchange = framing?.exchange ?? 0
    const goalAz = locked ? framing.detail.az : mix(mix(desiredAz, 0.16, exchange), 1.235, reading)
    const goalEl = locked ? framing.detail.el : mix(mix(desiredEl, 0.32, exchange), 0.49, reading)
    az = approach(az, goalAz)
    el = approach(el, goalEl)
    const v = Math.sin(az),
      u = Math.cos(az),
      tilt = move ? Math.min(Math.PI / 2 - 0.001, el + move.rise) : el,
      sn = Math.sin(tilt),
      cs = Math.cos(tilt)
    const focus = follow >= 0 ? poses[follow] : null
    const extension =
      1.66 * deployed + (ride ? mix(plan.extension, landing.next.extension, ride) : plan.extension)
    const centre = 1.52 - 0.93 * sn
    const apron = ride ? mix(+plan.veranda, +landing.next.veranda, ride) : +plan.veranda
    const lens = fitLens(
      w / h,
      az,
      tilt,
      (ride ? mix(plan.width, landing.next.width, ride) : plan.width) + extension,
      (ride ? mix(plan.depth, landing.next.depth, ride) : plan.depth) + apron * 1.28,
      3.36,
      centre,
      plan.headquarters ? 0.79 : hillside && w > 540 ? 0.82 : 0.91,
    )
    const span = lens.distance * lens.tangent
    const close = span / Math.max(1.36, 1.6 / lens.aspect)
    const detail = framing?.detail
    const goalZoom = detail
      ? (span * (locked ? 1 : decorScale)) / Math.max(detail.halfHeight, detail.halfWidth / lens.aspect)
      : reading
        ? close ** reading
        : exchange
          ? (span / Math.max(1.59, 2.04 / lens.aspect)) ** exchange
          : (framing?.zoom ?? desiredZoom)
    // For a tabletop detail ease the width of the view along with its
    // centre. Linear zoom would magnify a desk before the pan reached it.
    zoom = crossing || locked || zoom > 4.25 ? 1 / approach(1 / zoom, 1 / goalZoom) : approach(zoom, goalZoom)
    if (Math.abs(zoom - goalZoom) < 1e-7) zoom = goalZoom
    const half = span / zoom
    if (framing) offset.copy(framing.at)
    else if (focus)
      offset.set(focus.position[0], 1.05 - 0.16 * focus.sit + (focus.elevation ?? 0), focus.position[1])
    else {
      // Pull back to take in the whole tower without losing the ground floor.
      const reveal = plan.headquarters ? 1 - smooth(zoom, 0.57, 1) : 0
      offset.set(extension / 2 - (plan.headquarters ? 0.85 : 0), centre - reveal * plan.floor * 1.58, apron * 0.54)
    }
    if (!locked) {
      offset.addScaledVector(new T.Vector3(u, 0, -v), aim[0] * half)
      offset.addScaledVector(new T.Vector3(-v * sn, cs, -u * sn), aim[1] * half)
    }
    if (f === 1 || target.distanceToSquared(offset) < 1e-7) target.copy(offset)
    else target.lerp(offset, f)
    // Move the lens into the aisle for the cat's eye view. Preserve the
    // size of the focal plane instead of looking through a nearer chair.
    // Ease the change in lens distance itself. The moment the detail
    // goes away we no longer have its radius, even while easing out.
    const reach = detail?.distance ?? Math.max(0.94, half * 1.8)
    const closeUp = framing?.closeUp ? Math.max(0, 1 - reach / lens.distance) : 0
    dolly = approach(dolly, closeUp)
    const distance = lens.distance * (1 - dolly)
    // Extend the landscape underneath the floating desk panel. Fit the room
    // in the clear area and project picking and labels through the same lens.
    if (fullWidth > w) camera.setViewOffset(w, h, 0, 0, fullWidth, h)
    else if (camera.view?.enabled) camera.clearViewOffset()
    aimLens(camera, { ...lens, distance }, target, (zoom * distance) / lens.distance)
    first = false
    return (
      aisle !== near ||
      dolly !== closeUp ||
      az !== goalAz ||
      el !== goalEl ||
      zoom !== goalZoom ||
      !target.equals(offset)
    )
  }
  function render({
    t,
    dt,
    now,
    ambientTime = now,
    libraryLit = true,
    bowlLit = true,
    rippleAge,
    terraceTime = ambientTime,
    minutes,
    observed,
    evidence,
    voice,
    bystanders,
    visitAge,
    guestAge,
    live = false,
    connections = [],
    stargazing = false,
    frameWidth,
    weather = true,
    air,
    rain = air?.rain ?? false,
    setting = 'studio',
    level = 0,
    occupied,
    speaker = -1,
    tableVisit,
    tableAge,
    trip = 0,
    destination,
    instant = false,
    quiet = false,
    labels: projectLabels = true,
    director = false,
    byWindow = false,
    player,
    invited = false,
    away = [],
    beckon = -1,
    floors = 1,
    marks,
    eye,
  }) {
    if (plan.headquarters && plan.floor >= 2) {
      const axis = room.getObjectByName('display axis')
      axis.rotation.y = ambientTime * (plan.floor === 3 ? 0.12 : 0.032)
    }
    invite.visible = invited
    // Someone standing inside can turn round, so the grounds go all the way.
    hillside = setting === 'hillside' || !!eye
    inside.enclose(plan, structure.region, !!eye)
    inside.cover(plan, structure.region, !!eye && level < floors - 1)
    inside.show(eye?.blend === 1)
    const ride = eye?.ride
    cab.userData.doors(ride?.doors, ride?.sign)
    const pressing = cab.userData.buttons(eye?.car, dt, !quiet)
    floorRoot.position.y = ride ? (level - ride.level) * storeyHeight : 0
    occupants = occupied
    if (decorDirty) refreshDecor()
    setTime(minutes, air)
    const frame = sequenceData.sample(t)
    if (observed)
      frame.actors = observed.map((state, i) => seated(plan.seats[i], state, now, i, i === speaker, quiet))
    else backgroundDesks(frame, bystanders, bystanders ? ambientTime : t, quiet)
    const atTable = observed && seatTable(plan, frame.actors, tableVisit, tableAge, quiet)
    // The extra rig belongs to the meeting table, outside the desk array.
    // Preserve it when a break temporarily replaces the host's idle pose.
    const seatedAge = (guestAge ?? 0) - (guestWalk?.duration ?? 0)
    const guest =
      guestWalk &&
      (quiet || seatedAge >= 0 ? guestPose(plan, seatedAge, quiet) : guestWalk.sample(guestAge ?? 0))
    if (guest) {
      if (observed && seatedAge >= 0) frame.actors[0] = hostPose(frame.actors[0], seatedAge, quiet)
      frame.actors.push(guest)
    }
    let dock = plan.headquarters ? 1 : 0
    if (live && observed && !quiet)
      dock = liveDesk.animate(plan, level, occupied, frame.actors, now, connections, undefined, {
        region: structure.region,
        open: !rain && !air?.snow && !plan.headquarters,
      })
    else liveDesk.reset()
    const deploy = !trip
      ? dock
      : sequenceData.kind === 'lift'
        ? smooth(t, 0, 0.86)
        : sequenceData.kind === 'returnLift'
          ? 1 - smooth(t, sequenceData.duration - 0.88, sequenceData.duration)
          : 1
    // Between trips it waits at the edge of any building with somewhere to go.
    // Only a trip widens the view to follow it.
    deployed = deploy
    const waits = floors > 1 && !plan.headquarters
    // Its floor is somewhere to stand, so the ground is read again.
    if (eye && waits !== parked) layoutVersion++
    parked = waits
    cab.visible = parked || deploy > 0
    cab.scale.setScalar(parked ? 1 : deploy)
    if (!quiet && !trip && !guest && (observed ? live : true)) {
      deskRhythm(
        plan,
        frame.actors,
        observed ?? bystanders,
        observed ? ambientTime : t,
        evidence,
        occupied,
        follow,
        observed ? [] : frame.participants,
      )
      passingGlance(frame.actors, occupied)
    }
    const listener = voice && frame.actors[voice.seat]
    if (
      listener &&
      !quiet &&
      !listener.attention &&
      !listener.walk &&
      listener.sit === 1 &&
      !listener.departing
    ) {
      const speaking = voice.kind === 'speaking'
      Object.assign(listener, {
        talk: speaking ? 0.78 : 0,
        listen: speaking ? 0 : 0.85,
        habit: undefined,
        type: 0,
        mouse: 0,
        ponder: 0,
        stretch: 0,
      })
    }
    const progress = destination ? frame.ride : 0
    if (progress) prepareLift(destination)
    const motion = progress ? ridePose(progress, trip, Math.min(level, destination.level)) : null
    const dockX = progress ? mix(plan.lift[0], landing.next.lift[0], progress) : plan.lift[0]
    const settling = arriving.step(0, dt, !quiet && !progress)
    signals.root.visible = !progress
    const signalling = signals.step(dt, {
      desks,
      model: (i) => (plan.floor * 2 + i) % 4,
      marks,
      motion: !quiet,
      dusk,
    })
    const stirring = greetings.step(dt, !quiet) || settling || signalling || pressing
    cab.position.set(ride?.x ?? dockX, ride ? 0 : arriving.value, plan.lift[1])
    const greeting = !guest && follow >= 0 && visitAge >= 0 && visitAge < greetingLength
    if (progress) frame.actors[sequenceData.ids[0]].position = [dockX, plan.lift[1]]
    let turning = false
    for (let i = 0; i < actors.length; i++) {
      const pose = frame.actors[i],
        actor = actors[i]
      actor.root.visible = occupied ? !!occupied[i] || !!pose.departing : !observed || !!observed[i]
      if (desks[i]) arrangeDesk(desks[i], actor.root.visible ? pose : {}, (plan.floor * 2 + i) % 4)
      actor.root.userData.departing = !!pose.departing
      const watching = !observed && !frame.participants.includes(i)
      footShade[i].visible = actor.root.visible
      footShade[i].material.opacity = 0.47 * (pose.opacity ?? 1)
      // Only a walk reports its own height. Everyone else stands on the floor.
      const ground = (pose.elevation ??= groundHeight(plan, ...pose.position))
      actor.root.position.set(pose.position[0], ground, pose.position[1])
      actor.root.rotation.y = pose.yaw
      const visitor =
        greeting && follow === i
          ? eye
            ? deskGreeting(
                pose,
                visitAge,
                Math.atan2(eye.x - pose.position[0], eye.z - pose.position[1]),
                Math.atan2(eye.y - ground - 1.2, dist([eye.x, eye.z], pose.position)),
              )
            : deskGreeting(pose, visitAge, desiredAz, desiredEl)
          : undefined
      actor.pose({
        ...pose,
        draft: quiet ? 0 : gust(ambientTime) * Math.sin(1.38 * ambientTime + i * 0.32),
        visitor,
        still: quiet,
        time: trip || (watching && bystanders) ? ambientTime : now,
      })
      footShade[i].position.set(pose.position[0], ground + 0.021, pose.position[1])
      if (!chairs[i]) continue
      chairs[i].position.set(pose.chair[0], 0, pose.chair[1])
      // The chair at an empty desk turns a little towards whoever considers it.
      const goal = i === beckon && !quiet && !actor.root.visible ? 0.62 : 0
      const turn = turns[i] ?? 0
      turns[i] = quiet || Math.abs(goal - turn) < 0.004 ? goal : turn + (goal - turn) * Math.min(1, dt * 7)
      turning ||= turns[i] !== goal
      chairs[i].rotation.y = pose.swivel + turns[i]
      chairs[i].getObjectByName('Shawl').visible = !!away[i] && !actor.root.visible
    }
    card.visible = !!frame.card && !observed && sequenceData.ids.every((i) => actors[i]?.root.visible)
    if (card.visible) {
      const { x, y, z, scale } = frame.card
      card.position.set(x, y, z)
      card.scale.setScalar(scale)
    }
    for (let i = 0; i < 2; i++) {
      const pose = guest && i === 1 ? guest : frame.actors[sequenceData.ids[i]] ?? { meetingSlide: 0 }
      const s = i ? 1 : -1
      const seatX = plan.stools[i][0] + s * 0.62 * pose.meetingSlide
      stools[i].position.set(seatX, groundHeight(plan, ...plan.table), plan.stools[i][1])
      stools[i].rotation.y = guest && i === 1 ? -1.09 : (-s * Math.PI) / 2
    }
    if (partition) {
      const [x, z] = (frame.actors[follow] ?? frame.actors[sequenceData.ids[0] ?? 0]).position
      const cut =
        smooth(x, plan.study.x - 1.05, plan.study.x - 0.14) *
        (1 - smooth(z, plan.study.z - 0.2, plan.study.z + 0.62))
      partition.animate(
        [...frame.actors.filter((_, i) => actors[i].root.visible), ...(eye ? [{ position: [eye.x, eye.z] }] : [])],
        eye ? 0 : cut,
      )
    }
    // Pan in during the approach, then give the actors room to walk home.
    let framing
    present = frame.actors
    if (byWindow !== 'seat') viewerSeat = undefined
    const outing = !observed && sequenceData.kind === 'marmalade'
    if (byWindow || (director && outing)) {
      // With every place taken, stand back and look at the garden instead.
      const seat = byWindow === 'seat' && seatFor(frame.actors)
      const view =
        byWindow === 'garden' || (byWindow === 'seat' && !seat)
          ? {
              at: new T.Vector3(
                structure.garden.userData.bounds.x,
                structure.region === 'kyoto' ? 0.21 : structure.region === 'socal' ? 0.61 : 0.38,
                structure.garden.userData.bounds.z,
              ),
              az: 0.222,
              el: structure.region === 'kyoto' ? 0.784 : 0.467,
              halfWidth: 0.76 * structure.garden.userData.bounds.width,
              // A deeper court needs the lens a little further back.
              halfHeight: Math.max(1.42, 0.62 * structure.garden.userData.bounds.depth),
            }
          : seat ||
            (byWindow ? windowSeat(plan) : catCamera(plan, t, sequenceData.snack))
      framing = { at: view.at, detail: view, locked: true, reading: 1, closeUp: true }
    } else if (director && !observed) {
      const [, , arrive, leave] = sequenceData.chapters
      const factor =
        smooth(t, Math.max(0.5, arrive - 4), arrive + 0.32) * (1 - smooth(t, leave, leave + 3.15))
      const outside = onTerrace(sequenceData.kind)
      const isBreak = ['coffee', 'read', 'lift', 'terrace'].includes(sequenceData.kind)
      const [a, b] = sequenceData.ids.map((i) => frame.actors[i]?.position)
      const reading = sequenceData.kind === 'read'
      const mid = reading
        ? [a[0] + 0.33, a[1] - 0.49]
        : isBreak
          ? [a[0] - (outside ? 0 : 0.35), a[1]]
          : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const at = new T.Vector3(0, 1.44, 0).lerp(
        new T.Vector3(mid[0], sequenceData.kind === 'review' ? 0.89 : 1.04, mid[1]),
        factor,
      )
      if (outside || sequenceData.kind === 'review')
        at.y += factor * (frame.actors[sequenceData.ids[0]].elevation ?? 0)
      framing = {
        at,
        reading: reading ? factor : 0,
        exchange: !trip && ['visit', 'review', 'brief', 'deliver'].includes(sequenceData.kind) ? factor : 0,
        zoom: mix(1, Math.min(2.54, canvas.clientWidth / 325 + 1), factor),
      }
    }
    if (director && trip && framing) {
      const riding =
        progress || (plan.guest !== undefined && t < 1.8) || (sequenceData.kind === 'returnLift' && t < 1.8)
      if (riding) {
        const factor = progress ? 1 : 1 - smooth(t, 0, 1.8)
        framing.at.lerp(new T.Vector3(dockX - 0.35, 1.04, plan.lift[1]), factor)
        framing.zoom = mix(framing.zoom, Math.min(2.54, canvas.clientWidth / 325 + 1), factor)
      }
    }
    if (atTable && !quiet && follow === speaker) {
      const [x, z] = plan.table
      const y = 0.88 + groundHeight(plan, x, z)
      framing = { at: new T.Vector3(x - (tableVisit.indices.length === 1 ? 0.46 : 0), y, z), exchange: 1 }
    }
    if (guest && follow === 0) {
      const view = guestView(frame.actors[0].position, guest.position)
      framing = { at: new T.Vector3(...view.at), detail: view.detail, locked: true }
    }
    if (stargazing && plan.telescope) {
      const [x, z] = plan.telescope
      framing = { at: new T.Vector3(x - 0.47, 1.85, z) }
    }
    const detail = !trip && decorFocus && decorView(plan, decorFocus)
    if (detail) framing = { at: detail.at, detail }
    if (player?.focused) {
      const view = stereoView(plan)
      framing = { at: view.at, detail: view, locked: true }
    }
    const playerMoving = !!player && updateStereo(stereo, player)
    camera.near = 0.1
    const cameraMoving = adjustCamera(dt, frame.actors, instant, framing, progress, frameWidth)
    const viewed = eye && { az: eye.yaw + Math.PI, el: -eye.pitch }
    if (eye && width && height) takeEye(camera, eye, width / height)
    inside.hold(eye?.hands, camera, eye?.stride)
    if (trip) {
      // Keep the car higher in frame after ascending, through the visit.
      const offset = plan.guest !== undefined ? -trip * (1 - progress) : trip * progress
      camera.position.y -= 0.67 * offset
      camera.updateMatrixWorld()
    }
    if (canopy) {
      // Project the line of sight onto the floor. Fade the crown only when
      // the trunk is closer to the camera and overlaps a visible character.
      let obscured = 0
      frame.actors.forEach((p, i) => {
        if (eye || !actors[i].root.visible) return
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
    const reader = sequenceData.kind === 'read' ? frame.actors[sequenceData.ids[0]] : null
    const catMoving = nook.update(
      ambientTime,
      reader?.reading,
      quiet,
      reader?.glance,
      reader?.tail,
      player?.time,
      {
        clip: outing ? t : undefined,
        free: !reader && !trip && !decorFocus && !player?.focused,
        snack: sequenceData.snack,
        reply: reader?.catReply,
        plan,
        occupied,
        flock: !outing && weather && !rain && !air?.snow && dusk < 0.8 && hillside,
      },
    )
    const conditions = {
      time: ambientTime,
      dusk,
      season,
      weather,
      rain,
      quiet,
      seasonalPlanter: !decor.planter,
      snow: air?.snow,
    }
    const gardenTime = quiet ? 0 : terraceTime
    const pond = !plan.headquarters && terracePlan(plan, structure.region)
    waterLight(
      pond?.pond && pond,
      (pond?.y ?? 0) + waterLevel,
      gardenTime,
      rain || air?.snow ? 0 : 1.1 * (1 - dusk) * (air?.direct ?? 1) * (1 - 0.7 * (air?.shade ?? 0)),
    )
    structure.hearthPose?.(gardenTime, dusk, libraryLit)
    structure.gardenPose(gardenTime, dusk, { ...conditions, lit: bowlLit }, quiet ? undefined : rippleAge)
    ambience.update({ ...conditions, region: structure.region, actors: frame.actors })
    exterior.update(
      ambientTime,
      dusk,
      weather && !quiet,
      minutes,
      viewed?.az ?? az,
      viewed?.el ?? el,
      quiet,
      hillside
        ? { camera, renderer, level: progress ? mix(level, destination.level, progress) : level, motion, notice, ...(eye && tower(eye, level, floors)) }
        : null,
      air,
    )
    // Render the two rooms independently under one moving cab. The
    // passenger stays in the final pass and never dissolves with the floor.
    const rider = sequenceData.ids[0]
    if (motion) {
      layers.prepare()
      cab.visible = false
      actors[rider].root.visible = footShade[rider].visible = false
      floorRoot.position.y = motion.from
      if (motion.outgoing > 0) layers.capture(false, scene, camera, hillside && exterior)
      floorRoot.position.y = 0
      floorRoot.visible = false
      const { root, entry, seated } = landing
      if (motion.incoming > 0) {
        entry.invite.visible = false
        if (entry.room === room) root.add(room)
        for (const actor of seated) actor.pose({ sit: 1, type: 1, time: ambientTime })
        entry.structure.lighting(interiorLight)
        entry.structure.planting(season)
        entry.structure.hearthPose?.(gardenTime, dusk, libraryLit)
        entry.structure.gardenPose(gardenTime, dusk, { ...conditions, lit: bowlLit })
        entry.nook.update(ambientTime, 0, quiet)
        entry.ambience.update({ ...conditions, region: entry.structure.region })
        root.position.y = motion.to
        scene.add(root)
        layers.capture(true, scene, camera, hillside && exterior)
        scene.remove(root)
        if (entry.room === room) floorRoot.add(room)
      }
      cab.visible = actors[rider].root.visible = footShade[rider].visible = true
      scene.add(actors[rider].root, footShade[rider])
    }
    if (detailLevel) {
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = shadowTurn++ % 3 === 0
    }
    renderLandscape(renderer, camera, exterior, hillside)
    if (motion) layers.composite(motion)
    renderer.render(scene, camera)
    if (hillside) renderVeil(renderer, camera, exterior)
    if (detailLevel < 2) develop({ camera, dusk, sun, air: sunlitAir(plan, air, dusk) })
    if (motion) {
      floorRoot.add(actors[rider].root, footShade[rider])
      floorRoot.visible = true
    }
    if (!projectLabels) return { ...frame, zoom, cameraMoving, playerMoving, catMoving, greeting, turning, stirring }
    // Inside, a name fades with distance unless that person needs someone.
    const legible = (spot, [x, z], i) =>
      !eye ? 1 : spot.z >= 1 || eye.blend < 1 ? 0 : occupied?.[i]?.type === 'waiting' ? 1 : 1 - smooth(dist([eye.x, eye.z], [x, z]), 5, 7)
    const labels = frame.actors.map((p, i) => {
      if (occupied && !occupied[i] && !p.departing && chairs[i]) {
        const spot = new T.Vector3(p.chair[0], 1.24, p.chair[1]).project(camera)
        return { opacity: legible(spot, p.chair), left: ((1 + spot.x) * width) / 2, top: ((1 - spot.y) * height) / 2 }
      }
      const v = new T.Vector3(
        p.position[0],
        (i % 2 ? 1.86 : 1.99) -
          0.35 * p.sit +
          (p.elevation ?? 0) +
          (p.lift ? p.lift * 0.68 * (1 - smooth(dist(p.position, plan.lift), 0.45, 1.1)) : 0) +
          (i === sequenceData.ids[0]
            ? trip
              ? 0.68 * (1 - smooth(dist(p.position, plan.lift), 0.45, 1.1))
              : 0
            : (motion?.from ?? 0)),
        p.position[1],
      ).project(camera)
      const background = (byWindow || i !== sequenceData.ids[0]) && framing?.reading
      return {
        opacity: eye
          ? legible(v, p.position, i)
          : background
          ? 1 - smooth(background, 0.15, 0.78)
          : (p.opacity ??
            (i === rider
              ? 1
              : motion
                ? motion.outgoing
                : trip && sequenceData.kind !== 'lift'
                  ? smooth(t, 0, 0.45)
                  : 1)),
        left: ((1 + v.x) * width) / 2,
        top: ((1 - v.y) * height) / 2,
      }
    })
    const over = (x, y, z) => {
      const spot = new T.Vector3(x, y, z).project(camera)
      const left = ((1 + spot.x) * width) / 2,
        top = ((1 - spot.y) * height) / 2
      if (spot.z < 1 && left > 24 && left < width - 24 && top > 96 && top < height - 30) return { left, top, width }
    }
    const spots = {
      lift: parked && !trip ? over(plan.lift[0], 2.72 + arriving.value, plan.lift[1]) : undefined,
      table: over(plan.table[0], 1.34 + groundHeight(plan, ...plan.table), plan.table[1]),
      entrance: garden() && over(...garden().steps()),
    }
    return { ...frame, labels, spots, zoom, cameraMoving, playerMoving, catMoving, greeting, turning, stirring }
  }
  function followActor(i) {
    decorFocus = undefined
    aim = [0, 0]
    follow = i
    desiredZoom = i < 0 ? 1 : 2.32
  }
  function reset() {
    followActor(-1)
    desiredAz = homeAngle.az
    desiredEl = homeAngle.el
  }
  function focusDecor(id) {
    const view = decorView(plan, id)
    if (!view) return reset()
    follow = -1
    decorFocus = id
    decorScale = 1
    aim = [0, 0]
    desiredAz = view.az
    desiredEl = view.el
  }
  function pickAt(x, y, reach) {
    const hit = pickObject?.(floorRoot, structure, camera, width, height, x, y, exterior, reach)
    return typeof hit === 'string' ? { action: hit } : hit
  }
  return {
    building,
    castPortraits: portraits,
    wardrobePortraits() {
      photos.prepare([{plan:{looks:Array.from({length:faces},(_,i)=>i)}}])
      return portraits
    },
    preparePortraits: photos.prepare,
    previewOutfit: photos.preview,
    async portraitPng(look, options) {
      const { portraitPng } = await import('./portrait-print.js')
      return portraitPng(renderer, look, options)
    },
    loadView(region) {
      return new T.TextureLoader().loadAsync(region + '.webp')
    },
    arriveAtWindow() {
      arrival = true
    },
    createCampus: (offices) => createCampus(renderer, resize, offices),
    renderBuilding(options) {
      if (!resize()) return
      setTime(options.minutes, options.air)
      return building.render({ ...options, exterior, dusk, season, region: structure.region })
    },
    warmDepartment(options) {
      if (!plan.headquarters || !options.headquarters) return true
      return !!roomFor(floorPlan(options), structure.region, true)
    },
    // Preserve the running story and its chosen participants for the return trip.
    borrowRoom() {
      projectPlan = plan
      const home = { ...plan, stations: plan.seats }
      const story = sequenceData,
        ground = groundPlan,
        index = follow
      const restoreView = this.saveView()
      return () => {
        preparing.clear()
        rebuild(home, season, structure.region, ground)
        evictRooms(true)
        projectPlan = undefined
        sequenceData = story
        follow = index
        restoreView()
      }
    },
    paced: develop.ask,
    /** 0 is everything. Each step gives up some sharpness, then the finish. */
    setDetail(level) {
      detailLevel = Math.max(0, Math.min(3, level))
      if (!detailLevel) renderer.shadowMap.autoUpdate = true
    },
    /** Read where a visitor can stand, from what is drawn on this floor. */
    ground() {
      inside.enclose(plan, structure.region, true)
      const moving = [...actors.map((a) => a.root), ...chairs, ...footShade, ...(partition?.doors ?? [])]
      // The car as it stands open, wherever it is on its way in just now.
      const place = cab.position.clone(), size = cab.scale.x
      cab.position.set(plan.lift[0], 0, plan.lift[1])
      cab.scale.setScalar(1)
      const car = parked || plan.headquarters ? cab : undefined
      // A stool slides out for whoever is on it, and always comes back.
      const slid = stools.map((stool) => stool.position.clone())
      stools.forEach((stool, i) => stool.position.set(plan.stools[i][0], groundHeight(plan, ...plan.table), plan.stools[i][1]))
      const field = inside.survey(plan, [...moving, card, signals.root, nook.cat, canopy].filter(Boolean), garden(), car)
      stools.forEach((stool, i) => stool.position.copy(slid[i]))
      cab.position.copy(place)
      cab.scale.setScalar(size)
      return field
    },
    /** The direction through a point on the canvas, as plain numbers. */
    rayThrough(x, y) {
      const to = new T.Vector3((2 * x) / width - 1, 1 - (2 * y) / height, 0.5).unproject(camera)
      return to.sub(camera.position).normalize().toArray()
    },
    pickAt,
    pickAhead(reach) {
      const hit = pickObject?.near(structure, camera, reach)
      if (hit) return typeof hit === 'string' ? { action: hit } : hit
      const places = !plan.headquarters && exterior?.scene.userData.places
      if (!places) return
      outside.setFromCamera(centre, camera)
      const found = places.pick(outside.ray)
      // The steps are for walking on. From above they lead to the map.
      return found && found.action !== 'campus' && found.distance <= reach + 0.4 ? { action: found.action } : undefined
    },
    /** Named spots on this floor, with what to look at from each. */
    places() {
      const { nook, table, coffee, cafe, lift } = plan
      const back = -plan.depth / 2
      const [porch] = terracePlaces(plan, structure.region)
      return [
        { id: 'coffee', title: 'Coffee counter', x: coffee[0], z: coffee[1], look: cafe, high: 1 },
        { id: 'table', title: 'Meeting table', x: table[0], z: table[1] - 1.5, look: table, high: 0.75 },
        { id: 'sofa', title: 'Sofa and cat', x: nook[0], z: nook[1] + 1.15, look: [nook[0] + sofa.x, nook[1] + sofa.z], high: 0.6 },
        { id: 'records', title: 'Record player', x: -0.56, z: back + 1.1, look: [-0.56, back + 0.307], high: 0.56 },
        ...(structure.hearthPose
          ? [{ id: 'fire', title: 'Fireplace', x: -plan.width / 2 + 1.75, z: back + 1.35, look: [-plan.width / 2 + 0.48, back + 1.225], high: 0.85 }]
          : []),
        ...(plan.headquarters
          ? []
          : [{ id: 'library', title: 'Bookcase', x: -plan.width / 2 + 1.9, z: back + 1.5, look: [-plan.width / 2 + 0.3, back + 1.24], high: 2.05 }]),
        ...((plan.storey ?? plan.floor) > 1
          ? []
          : [{ id: 'board', title: 'Planning board', x: plan.floor ? 0 : lobbyBoard.x, z: back + 1.55, look: [plan.floor ? 0 : lobbyBoard.x, back + 0.24], high: plan.floor ? 1.635 : lobbyBoard.y }]),
        ...(porch ? [{ id: 'terrace', title: 'Terrace', x: porch.x, z: porch.z, yaw: porch.yaw }] : []),
        ...waterside(),
        ...(cab.visible ? [{ id: 'lift', title: 'Lift', x: lift[0] - 1.4, z: lift[1], look: lift }] : []),
      ]
    },
    get room() {
      return plan
    },
    /** A lift stands open on this floor. */
    get lifts() {
      return parked || !!plan.headquarters
    },
    get layoutVersion() {
      return layoutVersion
    },
    /** Where a visitor arrives from another building: the foot of the front steps. */
    gate() {
      const spot = garden()?.gate()
      return spot && { x: spot[0], z: spot[1], look: [-0.8, 0], high: 1.5 }
    },
    /** Where the sign, the letterbox, the lantern or the kite is. */
    outsideThing: (name) => exterior?.scene.userData.places?.where(name),
    /** Places to sit on this floor, with the eyes of someone sitting there. */
    seats() {
      const { nook, table, stools } = plan
      const low = groundHeight(plan, ...table)
      return [
        { id: 'sofa', x: nook[0] - 0.42, z: nook[1] + 0.13, eye: 1.17, yaw: 0, y: 0.5 },
        ...stools.map(([x, z], i) => ({ id: 'stool' + i, x: x + (i ? 0.06 : -0.06), z, eye: low + 1.2, yaw: i ? -Math.PI / 2 : Math.PI / 2, y: low + 0.6 })),
        ...terracePlaces(plan, structure.region).flatMap((p, i) =>
          p.eye < 1.4 ? [{ id: 'terrace' + i, x: p.x, z: p.z, eye: p.floor + p.eye, yaw: p.yaw, y: p.floor + 0.6, outside: true }] : [],
        ),
      ]
    },
    /** The middle of the fire bowl or the water, where a floor has one. */
    get hearthside() {
      const { garden, region } = structure
      if (!garden || plan.headquarters || (plan.storey ?? plan.floor)) return
      if (!['cascadia', 'kyoto', 'venice', 'cape'].includes(region)) return
      const at = garden.localToWorld(new T.Vector3(0, 0.3, region === 'cascadia' ? 0.14 : 0))
      return { x: at.x, y: at.y, z: at.z }
    },
    get portraits() {
      const source = projectPlan ?? plan
      const looks = source.guest === undefined ? source.looks : [...source.looks, source.guest]
      return looks.map((look) => portraits[look])
    },
    rebuild,
    prepareLift,
    prepare,
    visitBoard: liveDesk.visitBoard,
    outside: liveDesk.outside,
    layoutOf: floorPlan,
    canSit: () => freePlace(terracePlaces(plan, structure.region), present) >= 0,
    changeSeason,
    setStory,
    render,
    reset,
    followActor,
    lookAtSky() {
      if (!plan.telescope) return
      reset()
      desiredEl = 0.035
      desiredAz = 0.16
      desiredZoom = canvas.clientWidth > 760 ? 2.12 : 2.36
    },
    setDecor,
    setCat,
    setPicture,
    focusDecor,
    decorSpots: () => decorSpots(plan, camera, width, height),
    recordSpots: () => recordSpots(stereo, camera, width, height),
    pet: (time, quiet) => nook.pet?.(time, quiet),
    /** Points along the sleeping cat's back, shoulders to tail, as drawn now. */
    fur() {
      if (nook.away?.()) return []
      const cat = { x: plan.nook[0] + sofa.x, z: plan.nook[1] + sofa.z }
      nook.cat.updateWorldMatrix(true, true)
      const from = new T.Vector3(), ray = new T.Raycaster(from, new T.Vector3(0, -1, 0), 0, 1.2)
      return [-0.02, 0.02, 0.06, 0.1, 0.14].flatMap((dx) => {
        from.set(cat.x + dx, 1.4, cat.z + 0.01)
        const hit = ray.intersectObject(nook.cat, true).find((h) => h.object.visible && h.point.y > 0.5)
        return hit ? [{ x: hit.point.x, y: hit.point.y, z: hit.point.z }] : []
      })
    },
    /** Where the cat is curled up, unless they've gone for a walk. */
    get cat() {
      return nook.away?.() ? undefined : { x: plan.nook[0] + sofa.x, y: 0.56, z: plan.nook[1] + sofa.z }
    },
    inviteCat: (time, food) => nook.invite(time, food),
    // Snapshot targets rather than a transient easing frame.
    saveView({ keepFollow = false } = {}) {
      // Only an editor borrowing this exact room may resume a seat. Other
      // views restore their own session by ID after polling or floor changes.
      const seat = keepFollow && follow >= 0 ? { index: follow, plan, id: occupants?.[follow]?.id } : null
      const state = {
        az: desiredAz,
        el: desiredEl,
        zoom: desiredZoom,
        aim: [...aim],
        decorFocus,
        decorScale,
      }
      return () => {
        if (seat && (plan !== seat.plan || occupants?.[seat.index]?.id !== seat.id)) {
          if (follow < 0) reset()
          return
        }
        desiredAz = state.az
        desiredEl = state.el
        desiredZoom = state.zoom
        aim = [...state.aim]
        decorFocus = state.decorFocus
        decorScale = state.decorScale
        if (keepFollow) follow = seat?.index ?? -1
      }
    },
    get sequence() {
      return sequenceData
    },
    get zoomLevel() {
      return desiredZoom
    },
    zoomBy(s, point) {
      if (decorFocus) decorScale = T.MathUtils.clamp(decorScale * s, 0.55, 1.7)
      else {
        const next = T.MathUtils.clamp(desiredZoom * s, plan.headquarters ? 0.55 : 0.75, 4.25)
        aim = zoomAim(
          aim,
          next / desiredZoom,
          point,
          camera.view?.enabled ? camera.view.fullWidth : width,
          height,
        )
        desiredZoom = next
      }
    },
    pan(x, y) {
      aim[0] = T.MathUtils.clamp(aim[0] - (2 * x) / height, -2.5, 2.5)
      aim[1] = T.MathUtils.clamp(aim[1] + (2 * y) / height, -2.5, 2.5)
    },
    orbit(x, y) {
      desiredAz = T.MathUtils.clamp(desiredAz + x * 0.008, 0.07, 1.49)
      desiredEl = T.MathUtils.clamp(desiredEl + y * 0.006, 0, Math.PI / 2 - 0.001)
    },
    pick(x, y) {
      const hit = pickObject?.(floorRoot, structure, camera, width, height, x, y, hillside && exterior)
      if (hit) return typeof hit === 'string' ? { action: hit } : hit
      return pickOutside(x, y)
    },
    // A small answer to being pointed at. Nothing is chosen by it.
    greet(action) {
      if (action === 'letterbox') return exterior?.scene.userData.places?.wag()
      if (action === 'review' || action === 'cloud') return exterior?.scene.userData.places?.nudge(action)
      greetings.greet({ gather: table, records: stereo, coffee: bar, lift: cab }[action], action === 'lift' ? 0.3 : 0.6)
    },
    /** Prepare what one picture needs before anyone waits for it. */
    readyPicture: (frame) => readyPrograms(renderer, frame),
    // Good news at a desk that is in view.
    cheer: (i) => signals.cheer(desks[i]),
    // Step out on another floor as the lift comes to rest there.
    arriveByLift(direction) {
      if (parked) arriving.value = -direction * 1.7
    },
    // What the board by the steps says, whether the letterbox flag is up, what
    // the lantern shows and whether a kite is flying.
    setNotice(next) {
      notice = next
    },
  }
}
