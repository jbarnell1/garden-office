import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'
import { buttons, panel } from './walk-lift.js'

// The brass plate in the lift car: the floor it's at, up, down and the list
// of floors. A button sinks when pressed and stays lit while it's on its way.
// An amber lamp beside an arrow means someone that way needs an answer.
export function liftControls(cab) {
  const root = new T.Group()
  root.name = 'Lift buttons'
  cab.add(root)
  const [x, , z] = panel
  const solid = (color) => new T.MeshPhongMaterial({ color, shininess: 45, specular: 0x554b38 })
  const add = (geometry, material, ...at) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(...at)
    root.add(mesh)
    return mesh
  }
  add(new RoundedBoxGeometry(0.3, 0.7, 0.04, 3, 0.018), solid(0xc99a5f), x, 1.33, z - 0.018)
  add(new RoundedBoxGeometry(0.262, 0.662, 0.03, 3, 0.014), solid(0x3f6a5e), x, 1.33, z - 0.004)
  const drawn = (w, h, wide, tall) => {
    const canvas = document.createElement('canvas')
    canvas.width = wide
    canvas.height = tall
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return { canvas, mesh: new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true })) }
  }
  const sign = drawn(0.224, 0.112, 320, 160)
  sign.mesh.position.set(x, 1.585, z + 0.0125)
  root.add(sign.mesh)
  let shown
  function write(text) {
    if (shown === text) return
    shown = text
    const g = sign.canvas.getContext('2d')
    g.fillStyle = '#25413a'
    g.beginPath()
    g.roundRect(0, 0, 320, 160, 26)
    g.fill()
    g.fillStyle = '#ffe4a3'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `600 ${text.length > 4 ? 82 : 104}px Fraunces, Georgia, serif`
    g.fillText(text, 160, 88)
    sign.mesh.material.map.needsUpdate = true
  }
  const marks = {
    up: (g) => (g.moveTo(64, 34), g.lineTo(98, 86), g.lineTo(30, 86)),
    down: (g) => (g.moveTo(64, 94), g.lineTo(98, 42), g.lineTo(30, 42)),
    list: (g) => [38, 60, 82].forEach((y) => g.roundRect(34, y, 60, 10, 5)),
  }
  const parts = buttons.map((b) => {
    const rim = add(new T.CylinderGeometry(0.057, 0.06, 0.016, 28).rotateX(Math.PI / 2), solid(0xe0b676), b.x, b.y, z + 0.015)
    const cap = new T.Group()
    cap.position.set(b.x, b.y, z + 0.03)
    const face = new T.Mesh(new T.CylinderGeometry(0.043, 0.047, 0.022, 28).rotateX(Math.PI / 2), new T.MeshPhongMaterial({ color: 0xfff4da, emissive: 0x000000, shininess: 30 }))
    const arrow = drawn(0.062, 0.062, 128, 128)
    const g = arrow.canvas.getContext('2d')
    g.fillStyle = '#2f5a4d'
    g.beginPath()
    marks[b.id](g)
    g.fill()
    arrow.mesh.position.z = 0.0125
    cap.add(face, arrow.mesh)
    root.add(cap)
    const lamp = b.id === 'list' ? undefined : add(new T.SphereGeometry(0.015, 14, 10), new T.MeshBasicMaterial({ color: 0x51685c }), b.x + 0.092, b.y, z + 0.016)
    return { id: b.id, rim, cap, face, lamp, rest: z + 0.03, sunk: 0 }
  })
  write('1')
  /**
   * @param {{ level: number, goal?: number, aim?: string, pressed?: string, up?: boolean, down?: boolean } | undefined} state
   * @returns {boolean} true while a button is still moving
   */
  return (state, dt = 0, moving = true) => {
    const { level = 0, goal, aim, pressed, up, down } = state ?? {}
    if (state) write(goal === undefined ? String(level + 1) : level + 1 + ' ▸ ' + (goal + 1))
    const heading = goal === undefined || goal === level ? undefined : goal > level ? 'up' : 'down'
    let busy = false
    for (const part of parts) {
      const to = pressed === part.id ? 1 : 0
      part.sunk = moving ? part.sunk + (to - part.sunk) * (1 - Math.exp(-dt * (to ? 38 : 13))) : to
      if (Math.abs(part.sunk - to) < 0.01) part.sunk = to
      else busy = true
      part.cap.position.z = part.rest - 0.013 * part.sunk
      part.face.material.emissive.setHex(heading === part.id ? 0xb06a12 : aim === part.id ? 0x3d3520 : 0)
      const calling = part.id === 'up' ? up : down
      part.lamp?.material.color.setHex(calling ? 0xffa62b : 0x51685c)
    }
    return busy
  }
}
