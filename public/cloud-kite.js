import * as T from './three.js'
import { spring } from './spring.js'

// A paper kite on a line from the front garden. It flies while this office has
// a session working in the cloud. It says nothing about how that work is going.
const high = 5.9
const size = { w: 1.45, h: 1.9 }

function paint() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 334
  const g = canvas.getContext('2d')
  // Four panels, the way a paper kite is cut around its spars.
  for (const [x, y, tone] of [
    [0, 0, '#f0795a'],
    [128, 0, '#fff0d2'],
    [0, 117, '#fff0d2'],
    [128, 117, '#5f9f86'],
  ]) {
    g.fillStyle = tone
    g.fillRect(x, y, 128, 217)
  }
  g.fillStyle = '#6d4630'
  g.fillRect(125, 0, 6, 334)
  g.fillRect(0, 114, 256, 6)
  // One small cloud, where the spars cross.
  g.fillStyle = '#fffdf6'
  g.strokeStyle = '#6d4630'
  g.lineWidth = 7
  g.beginPath()
  g.arc(103, 128, 21, Math.PI * 0.5, Math.PI * 1.45)
  g.arc(127, 105, 26, Math.PI * 1.1, Math.PI * 1.85)
  g.arc(155, 126, 23, Math.PI * 1.4, Math.PI * 0.5)
  g.closePath()
  g.fill()
  g.stroke()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function sail() {
  const { w, h } = size
  const top = h * 0.35
  // Slightly bowed, so the light side turns with it.
  const points = [0, top, 0.09, -w / 2, 0, 0, 0, top - h, 0.05, w / 2, 0, 0]
  const uv = [0.5, 1, 0, 0.65, 0.5, 0, 1, 0.65]
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.computeVertexNormals()
  return g
}

/** @param {{ scene: T.Scene, peg: T.Vector3 }} place where the line is tied down */
export function cloudKite({ scene, peg }) {
  const group = new T.Group()
  group.name = 'Cloud kite'
  group.visible = false
  const centre = peg.clone().add(new T.Vector3(-1.75, high, -0.4))
  const dip = spring({ duration: 1.7, bounce: 0.65 })
  const tail = 6
  let kite, line, bows, stake, tint, clock = 0, height = 0, rise = 0

  function build() {
    const paper = new T.MeshBasicMaterial({ map: paint(), side: T.DoubleSide, fog: false })
    const wood = new T.MeshBasicMaterial({ color: 0x7b5136, fog: false })
    const thread = new T.LineBasicMaterial({ color: 0xfff4dc, fog: false })
    const ribbon = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, fog: false })
    tint = { paper, wood, thread, ribbon }
    kite = new T.Mesh(sail(), paper)
    stake = new T.Mesh(new T.CylinderGeometry(0.035, 0.025, 0.34, 7), wood)
    stake.position.copy(peg).setY(peg.y + 0.13)
    stake.rotation.z = -0.24
    const strand = (n) => {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3))
      const row = new T.Line(g, thread)
      // Both move every frame. Their first bounds would hide them.
      row.frustumCulled = false
      return row
    }
    line = strand(14)
    const bow = new T.BufferGeometry()
    bow.setAttribute(
      'position',
      new T.Float32BufferAttribute([0, 0, 0, -0.17, 0.08, 0, -0.17, -0.08, 0, 0, 0, 0, 0.17, -0.08, 0, 0.17, 0.08, 0], 3),
    )
    bows = Array.from({ length: tail }, () => new T.Mesh(bow, ribbon))
    bows.push(strand(tail + 1))
    group.add(stake, kite, line, ...bows)
    scene.add(group)
  }

  // The line sags, the kite sways above it and the tail follows late.
  function hang(moving) {
    const t = moving ? clock : 0
    const sway = 0.16 * Math.sin(t * 0.62) + 0.06 * Math.sin(t * 1.37)
    kite.position.set(
      centre.x + sway,
      peg.y + 0.4 + (centre.y - peg.y - 0.4) * height + 0.1 * Math.sin(t * 0.81) - dip.value * 0.35,
      centre.z,
    )
    kite.rotation.set(-0.3, 0.42, 0.22 + sway * 0.7 + dip.value * 0.5)
    const at = line.geometry.attributes.position
    for (let i = 0; i < at.count; i++) {
      const u = i / (at.count - 1)
      const sag = Math.sin(Math.PI * u) * 0.5
      at.setXYZ(
        i,
        peg.x + (kite.position.x - peg.x) * u,
        peg.y + 0.26 + (kite.position.y - peg.y - 0.26) * u - sag,
        peg.z + (kite.position.z - peg.z) * u,
      )
    }
    at.needsUpdate = true
    const foot = new T.Vector3(0, size.h * 0.35 - size.h, 0.05).applyEuler(kite.rotation).add(kite.position)
    const strand = bows[tail].geometry.attributes.position
    strand.setXYZ(0, foot.x, foot.y, foot.z)
    for (let i = 0; i < tail; i++) {
      const n = i + 1
      const x = foot.x - n * 0.035 + 0.035 * n * Math.sin(t * 1.5 - n * 0.75) * 0.7
      const y = foot.y - n * 0.23
      strand.setXYZ(n, x, y, foot.z)
      bows[i].position.set(x, y, foot.z + 0.01)
      bows[i].rotation.set(0, 0.42, 0.35 * Math.sin(t * 1.5 - n * 0.75))
    }
    strand.needsUpdate = true
  }

  return {
    group,
    centre,
    nudge: () => dip.kick(1.8),
    /** @param {number} count how many cloud sessions this office keeps */
    pose(enabled, floorRise, dusk, moving, count) {
      rise = floorRise
      group.visible = !!(enabled && count > 0)
      if (!(count > 0)) return void (height = 0)
      if (typeof document === 'undefined') return
      if (!kite) build()
      height = moving ? height + (1 - height) * 0.035 : 1
      clock += moving ? 1 / 60 : 0
      dip.step(0, 1 / 60, !!moving)
      hang(moving)
      group.position.y = -rise
      const day = 1 - 0.46 * dusk
      tint.paper.color.setScalar(day)
      tint.wood.color.set(0x7b5136).multiplyScalar(day)
      tint.thread.color.set(0xfff4dc).multiplyScalar(day)
      tint.ribbon.color.set(0xf5b95f).multiplyScalar(day)
    },
    /** Something to point at, only while it flies. */
    get spot() {
      if (group.visible) return new T.Box3().setFromCenterAndSize(centre, new T.Vector3(1.7, 2.1, 1.1))
    },
  }
}
