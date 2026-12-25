import * as T from './three.js'
import { mergeGeometries } from './merge.js'
import { spring } from './spring.js'

// A paper lantern on a crook beside the office sign. It hangs there only while
// somebody is following a pull request, and says what GitHub last reported.
// It belongs to the office, so it never credits whoever sits at a desk. The
// painted mark carries the meaning. Color only repeats it.
/** @typedef {'clear'|'trouble'|'busy'|'quiet'} Tone */

const paper = {
  clear: ['#bfe8b4', '#6fbf83', '#1f5138'],
  trouble: ['#ffc58f', '#ee7f4c', '#6d2413'],
  busy: ['#fff0c4', '#f2c67c', '#6b4a21'],
  quiet: ['#e9e4d6', '#bdb8aa', '#6d6a60'],
}
const radius = 0.25
const tall = 0.44
const reach = 0.36
const marks = 4

/** @param {CanvasRenderingContext2D} g @param {Tone} tone */
function mark(g, tone, x, y) {
  g.save()
  g.translate(x, y)
  g.scale(2.1, 2.1)
  g.translate(-x, -y)
  g.lineWidth = tone === 'busy' ? 21 : 17
  g.beginPath()
  if (tone === 'clear') {
    g.moveTo(x - 37, y + 3)
    g.lineTo(x - 11, y + 31)
    g.lineTo(x + 40, y - 34)
  } else if (tone === 'trouble') {
    g.moveTo(x, y - 43)
    g.lineTo(x, y + 8)
    g.moveTo(x, y + 38)
    g.lineTo(x, y + 39)
  } else if (tone === 'busy') for (const u of [-33, 0, 33]) g.moveTo(x + u, y), g.lineTo(x + u, y + 1)
  else {
    g.moveTo(x - 27, y)
    g.lineTo(x + 27, y)
  }
  g.stroke()
  g.restore()
}

/** @param {HTMLCanvasElement} canvas @param {Tone} tone */
function paint(canvas, tone) {
  const g = canvas.getContext('2d')
  const { width, height } = canvas
  const [middle, edge, ink] = paper[tone]
  const light = g.createLinearGradient(0, 0, 0, height)
  light.addColorStop(0, edge)
  light.addColorStop(0.5, middle)
  light.addColorStop(1, edge)
  g.fillStyle = light
  g.fillRect(0, 0, width, height)
  // Bamboo hoops under the paper.
  g.fillStyle = ink
  g.globalAlpha = 0.17
  for (let i = 1; i < 9; i++) g.fillRect(0, (i * height) / 9 - 2, width, 4)
  g.globalAlpha = 1
  g.strokeStyle = ink
  g.lineCap = g.lineJoin = 'round'
  // Several around, so there is one to read from any side.
  for (let i = 0; i < marks; i++) mark(g, tone, ((i + 0.5) * width) / marks, height / 2)
}

function glowing() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')
  const fade = g.createRadialGradient(32, 32, 3, 32, 32, 32)
  fade.addColorStop(0, 'rgba(255,255,255,.75)')
  fade.addColorStop(0.45, 'rgba(255,255,255,.22)')
  fade.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(canvas)
}

function body() {
  const points = []
  for (let i = 0; i <= 16; i++) {
    const v = i / 16
    points.push(new T.Vector2(radius * (0.54 + 0.46 * Math.sin(Math.PI * v) ** 0.62), (v - 0.5) * tall))
  }
  return new T.LatheGeometry(points, 28)
}

/**
 * @param {{ scene: T.Scene, post: T.Vector3, turn: number }} place the top of the post it hangs from
 */
export function reviewLantern({ scene, post, turn }) {
  const group = new T.Group()
  group.name = 'Review lantern'
  group.visible = false
  const across = new T.Vector3(Math.cos(turn), 0, -Math.sin(turn))
  const hook = post.clone().addScaledVector(across, reach).setY(post.y + 0.5)
  const centre = hook.clone().setY(hook.y - 0.1 - tall / 2)
  const swing = spring({ duration: 1.5, bounce: 0.75 })
  let paperwork, wood, halo, hanging, shown, clock = 0, lit = 0, rise = 0

  function build() {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 288
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    paperwork = new T.MeshBasicMaterial({ map, fog: false })
    wood = new T.MeshBasicMaterial({ color: 0x5b3a26, fog: false })
    const curve = new T.CatmullRomCurve3(
      [
        [0, -0.12],
        [0, 0.3],
        [0.07, 0.5],
        [0.21, 0.58],
        [0.33, 0.55],
        [reach, 0.5],
      ].map(([u, y]) => post.clone().addScaledVector(across, u).setY(post.y + y)),
    )
    const crook = new T.Mesh(new T.TubeGeometry(curve, 26, 0.021, 7), wood)
    // Everything that swings turns about the hook.
    hanging = new T.Group()
    hanging.position.copy(hook)
    const drop = -0.1 - tall / 2
    const cap = (y) => new T.CylinderGeometry(radius * 0.57, radius * 0.57, 0.045, 18).translate(0, drop + y, 0)
    const fittings = new T.Mesh(
      mergeGeometries([
        cap(tall / 2 + 0.012),
        cap(-tall / 2 - 0.012),
        new T.CylinderGeometry(0.008, 0.008, 0.11, 5).translate(0, -0.045, 0),
        new T.CylinderGeometry(0.02, 0.034, 0.13, 7).translate(0, drop - tall / 2 - 0.1, 0),
      ]),
      wood,
    )
    // One mark faces the way the sign does.
    const paperBody = new T.Mesh(body().rotateY(turn - Math.PI / marks).translate(0, drop, 0), paperwork)
    halo = new T.Sprite(
      new T.SpriteMaterial({ map: glowing(), blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }),
    )
    halo.position.y = drop
    halo.scale.setScalar(1.5)
    // A light never answers a pointer. Its paper does.
    halo.raycast = () => {}
    hanging.add(paperBody, fittings, halo)
    group.add(crook, hanging)
    scene.add(group)
  }

  return {
    group,
    centre,
    nudge: () => swing.kick(1.6),
    /** @param {{ tone: Tone } | undefined} cue what to show, or nothing at all */
    pose(enabled, floorRise, dusk, moving, cue) {
      rise = floorRise
      group.visible = !!(enabled && cue)
      if (!cue) return (shown = undefined)
      if (typeof document === 'undefined') return
      if (!hanging) build()
      if (shown !== cue.tone) {
        paint(paperwork.map.image, cue.tone)
        paperwork.map.needsUpdate = true
        halo.material.color.set(paper[cue.tone][1])
        // It turns up gently, then swings when the news changes.
        if (shown) swing.kick(2.4)
        else lit = 0
        shown = cue.tone
      }
      const goal = cue.tone === 'quiet' ? 0 : 1
      lit = moving ? lit + (goal - lit) * 0.04 : goal
      clock += moving ? 1 / 60 : 0
      swing.step(0, 1 / 60, !!moving)
      hanging.rotation.z = swing.value + (moving ? 0.022 * Math.sin(clock * 0.9) : 0)
      group.position.y = -rise
      // Unlit paper takes the evening like everything around it.
      const day = 1 - 0.5 * dusk
      paperwork.color.setScalar(day + (1 - day) * lit)
      wood.color.set(0x5b3a26).multiplyScalar(day)
      halo.material.opacity = lit * (0.12 + 0.62 * dusk)
    },
    /** Something to point at, only while it hangs there. */
    get spot() {
      if (!group.visible) return
      return new T.Box3().setFromCenterAndSize(centre, new T.Vector3(0.64, 0.82, 0.64))
    },
  }
}
