import * as T from './three.js'
import { finish } from './architecture.js'
import { walkPoint } from './garden-walk.js'
import { seaLevel } from './inlet.js'
import { spring } from './spring.js'
import { reviewLantern } from './review-lantern.js'
import { cloudKite } from './cloud-kite.js'

// Things by the front steps that answer a visitor: the office's name on a
// board, a letterbox whose flag goes up when somebody needs you, a lantern for
// the pull request you are following, a kite for work in the cloud, and the way
// down to the water. They sit on the ground, one or more storeys below the floor
// you may be standing on.
const board = { width: 1.72, height: 0.56, lift: 1.02, lean: -0.3, turn: 0.42 }
const letterbox = (d) => walkPoint(d, 1.51, 1.06)

function signPlace(d, height) {
  const x = 0.62,
    z = d + 2.5
  return new T.Vector3(x, height(x, z), z)
}
function boardFrame({ x, y, z }) {
  return new T.Matrix4().compose(
    new T.Vector3(x, y + board.lift, z),
    new T.Quaternion().setFromEuler(new T.Euler(board.lean, board.turn, 0, 'YXZ')),
    new T.Vector3(1, 1, 1),
  )
}

/** Plant the posts and board with the rest of the garden. */
export function plantSign({ add, region, d, height }) {
  const { trim, highlight } = finish(region)
  const timber = region === 'atlantic' ? 0xfff8e4 : region === 'socal' ? 0xaf5839 : 0x965d38
  const spot = signPlace(d, height)
  const frame = boardFrame(spot)
  const piece = (w, h, depth, x, y, z, tone) =>
    add(new T.BoxGeometry(w, h, depth).translate(x, y, z).applyMatrix4(frame), tone)
  for (const side of [-1, 1]) {
    piece(0.11, 1.95, 0.11, side * (board.width / 2 + 0.07), -0.5, -0.02, timber)
    piece(0.17, 0.07, 0.17, side * (board.width / 2 + 0.07), 0.5, -0.02, 0xe2aa5b)
  }
  // The frame stops short of the board on both faces, which would flicker if they met.
  piece(board.width + 0.06, board.height + 0.08, 0.05, 0, 0, 0, timber)
  piece(board.width, board.height, 0.07, 0, 0, 0, trim)
  piece(board.width - 0.13, 0.014, 0.075, 0, board.height / 2 - 0.05, 0, highlight)
  piece(board.width - 0.13, 0.014, 0.075, 0, -board.height / 2 + 0.05, 0, highlight)
}

// The flag turns on its own pin, so it is not part of the planted garden.
export function letterFlag(add) {
  add(new T.BoxGeometry(0.022, 0.31, 0.031).translate(0, 0.147, 0), 0xe2aa5b)
  add(new T.BoxGeometry(0.029, 0.1, 0.165).translate(0, 0.27, 0.066), 0xf76343)
}

/**
 * @param {{ scene: T.Scene, flag: T.Mesh, boat: T.Object3D, d: number, height: (x: number, z: number) => number }} garden
 */
export function gardenPlaces({ scene, flag, boat, d, height }) {
  const post = letterbox(d)
  flag.position.set(post.x + 0.223, post.y + 0.98, post.z + 0.09)
  const frame = boardFrame(signPlace(d, height))
  const box = (centre, w, h, depth) =>
    new T.Box3().setFromCenterAndSize(new T.Vector3(...centre), new T.Vector3(w, h, depth))
  const sign = new T.Box3(
    new T.Vector3(-board.width / 2 - 0.16, -board.height / 2 - 0.1, -0.12),
    new T.Vector3(board.width / 2 + 0.16, board.height / 2 + 0.14, 0.12),
  ).applyMatrix4(frame)
  const spots = [
    ['sign', sign],
    ['letterbox', box([post.x, post.y + 0.66, post.z], 0.62, 1.34, 0.56)],
  ]
  // Two treads at a time. A single box around a curved stair would take in
  // the flower beds on either side.
  for (let i = 1; i < 8; i++) {
    const { x, y, z } = walkPoint(d, i * 0.64, 0)
    spots.push(['campus', box([x, y + 0.02, z], 1.3, 0.34, 0.72)])
  }
  const lantern = reviewLantern({
    scene,
    post: new T.Vector3(board.width / 2 + 0.07, 0.53, -0.02).applyMatrix4(frame),
    turn: board.turn,
  })
  const tied = walkPoint(d, 2.7, -1.25)
  const kite = cloudKite({ scene, peg: new T.Vector3(tied.x, tied.y, tied.z) })
  // A flick of the flag, whichever way it is standing.
  const wag = spring({ duration: 0.4, bounce: 0.6 })
  let lettering,
    written,
    raised = 0,
    rise = 0
  function write(text) {
    if (written === text || typeof document === 'undefined') return
    written = text
    const canvas = lettering?.material.map.image ?? document.createElement('canvas')
    if (!lettering) {
      canvas.width = 768
      canvas.height = 224
      const map = new T.CanvasTexture(canvas)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 4
      lettering = new T.Mesh(
        new T.PlaneGeometry(board.width - 0.12, ((board.width - 0.12) * 224) / 768).translate(0, 0, 0.045).applyMatrix4(frame),
        new T.MeshBasicMaterial({ map, transparent: true, fog: false }),
      )
      lettering.name = 'Office sign'
      lettering.renderOrder = 1
      scene.add(lettering)
    }
    paint(canvas, text)
    lettering.material.map.needsUpdate = true
    // The office's own typeface may still be on its way.
    document.fonts?.load('600 90px Fraunces').then(() => {
      if (written !== text || !lettering.parent) return
      paint(canvas, text)
      lettering.material.map.needsUpdate = true
    }, () => {})
  }
  const { x: signX, z: signZ } = signPlace(d, height)
  return {
    // Too solid to walk through: both posts of the sign, and the letterbox.
    solids: [
      ...[-0.95, -0.48, 0, 0.48, 0.95].map((u) => [signX + u * Math.cos(board.turn), signZ - u * Math.sin(board.turn), 0.2]),
      [post.x, post.z, 0.24],
    ],
    /** The middle of one of them, in the room's coordinates. */
    where(name) {
      const hung = { review: lantern, cloud: kite }[name]
      if (hung) return { x: hung.centre.x, y: hung.centre.y - rise, z: hung.centre.z }
      const area = spots.find(([action]) => action === name)[1]
      const { x, y, z } = area.getCenter(new T.Vector3())
      return { x, y: y - rise, z }
    },
    wag: () => wag.kick(5),
    nudge: (name) => (name === 'cloud' ? kite : lantern).nudge(),
    pose(enabled, floorRise, dusk, moving, { sign: name, mail, review, cloud } = {}) {
      rise = floorRise
      lantern.pose(enabled, rise, dusk, moving, review)
      kite.pose(enabled, rise, dusk, moving, cloud)
      if (name) write(name)
      if (lettering) {
        lettering.visible = enabled
        lettering.position.y = -rise
        lettering.material.color.setScalar(1 - 0.42 * dusk)
      }
      flag.visible = enabled
      const goal = mail ? 1 : 0
      raised = moving ? raised + (goal - raised) * 0.12 : goal
      wag.step(0, 1 / 60, !!moving)
      flag.rotation.x = (1 - raised) * -1.5 + wag.value
      flag.position.y = post.y + 0.98 - rise
    },
    /** @param {T.Ray} ray in the room's coordinates */
    pick(ray) {
      const local = ray.clone()
      local.origin.y += rise
      const point = new T.Vector3()
      let best
      // The lantern hangs close to the sign, whose box is loose. It goes first.
      for (const [action, { spot }] of [['review', lantern], ['cloud', kite]])
        if (spot && local.intersectBox(spot, point))
          return { action, distance: point.distanceTo(local.origin) }
      for (const [action, area] of spots)
        if (local.intersectBox(area, point)) {
          const distance = point.distanceTo(local.origin)
          if (!best || distance < best.distance) best = { action, distance }
        }
      // The moored boat swings on its line. It goes where the path goes.
      if (boat.visible) {
        const { x, y, z } = boat.position
        const hull = box([x, y + rise + seaLevel + 0.7, z], 1.7, 1.8, 1.1)
        if (local.intersectBox(hull, point)) {
          const distance = point.distanceTo(local.origin)
          if (!best || distance < best.distance) best = { action: 'campus', distance }
        }
      }
      return best
    },
  }
}

function paint(canvas, text) {
  const g = canvas.getContext('2d')
  const { width, height } = canvas
  g.clearRect(0, 0, width, height)
  g.fillStyle = '#fff3d6'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let size = 124
  const face = () => (g.font = '600 ' + size + 'px Fraunces, Georgia, serif')
  for (face(); size > 62 && g.measureText(text).width > width - 60; face()) size -= 4
  let shown = text
  const letters = Array.from(text)
  while (letters.length > 1 && g.measureText(shown).width > width - 40) {
    letters.pop()
    shown = letters.join('').trimEnd() + '…'
  }
  g.fillText(shown, width / 2, height / 2 + size * 0.04)
}
