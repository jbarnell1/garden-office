import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'

// Doors for someone riding in the glass car, and the number above them. From
// outside the car stays open, so they only exist during a ride.
const half = 0.71
export function liftDoors(cab) {
  const root = new T.Group()
  root.name = 'Lift doors'
  root.position.x = -0.635
  root.visible = false
  const solid = (color) => new T.MeshPhongMaterial({ color })
  const timber = solid(0xdfb582), brass = solid(0xbd905d), green = solid(0x4c776b)
  // Reeded glass lets the light in and keeps the passing floors a blur.
  const reeded = new T.MeshPhongMaterial({ color: 0xe9f3ea, emissive: 0x5c6f66, specular: 0xffffff, shininess: 40, transparent: true, opacity: 0.93 })
  const piece = (parent, material, y, z, h, w, thick = 0.034) => {
    const mesh = new T.Mesh(new RoundedBoxGeometry(thick, h, w, 2, Math.min(thick, h, w) * 0.24), material)
    mesh.position.set(0, y, z)
    parent.add(mesh)
  }
  const leaves = [-1, 1].map((side) => {
    const leaf = new T.Group()
    leaf.position.z = side * half
    const inward = (z) => -side * z
    piece(leaf, timber, 0.45, inward(half / 2), 0.86, half - 0.01)
    piece(leaf, green, 0.45, inward(half / 2), 0.62, half - 0.2, 0.046)
    piece(leaf, timber, 2.2, inward(half / 2), 0.12, half - 0.01)
    for (const z of [0.035, half - 0.04]) piece(leaf, timber, 1.5, inward(z), 1.36, 0.07)
    for (let i = 0; i < 9; i++) piece(leaf, reeded, 1.5, inward(0.095 + i * 0.065), 1.34, 0.062, 0.024)
    piece(leaf, brass, 1.06, inward(half - 0.04), 0.3, 0.024, 0.07)
    root.add(leaf)
    return leaf
  })
  let canvas, shown
  const plate = new T.Mesh(new T.PlaneGeometry(0.42, 0.21), new T.MeshBasicMaterial({ color: 0x2f4d45 }))
  plate.rotation.y = Math.PI / 2
  plate.position.set(0.05, 2.08, 0)
  root.add(plate)
  cab.add(root)
  function write(text) {
    if (shown === text) return
    shown = text
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 128
      const map = new T.CanvasTexture(canvas)
      map.colorSpace = T.SRGBColorSpace
      plate.material = new T.MeshBasicMaterial({ map })
    }
    const g = canvas.getContext('2d')
    g.fillStyle = '#2f4d45'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#ffe9b8'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '600 92px Fraunces, Georgia, serif'
    g.fillText(text, 128, 70)
    plate.material.map.needsUpdate = true
  }
  /** 0 is open and 1 is shut. Nothing at all puts them away. */
  return (shut, sign = '') => {
    root.visible = shut !== undefined
    if (!root.visible) return
    for (const leaf of leaves) leaf.scale.z = Math.max(0.03, shut)
    write(sign)
  }
}
