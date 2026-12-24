import * as T from './three.js'
import { painted } from './sloop.js'

// A small light on its own rock. It is lit while a check of the other
// offices is fresh, and dark when nobody has asked.
export function harborLight() {
  const pieces = []
  const add = (shape, tone) => pieces.push([shape, tone])
  const ring = (top, bottom, h, y, tone, sides = 14) =>
    add(new T.CylinderGeometry(top, bottom, h, sides).translate(0, y, 0), tone)
  for (const [x, z, r, tone] of [
    [0, 0, 2.05, 0x7e8d8b],
    [1.5, 0.7, 1.05, 0x94a19c],
    [-1.35, 0.85, 1.15, 0x6f807f],
    [-0.5, -1.35, 1.1, 0x94a19c],
  ])
    add(new T.DodecahedronGeometry(r).scale(1, 0.52, 0.9).rotateY(x + r).translate(x, -1.62, z), tone)
  ring(1.02, 1.16, 0.3, -0.62, 0xf6ead1)
  ring(0.8, 0.96, 1.25, 0.12, 0xfff7e4)
  ring(0.72, 0.8, 0.85, 1.17, 0xd0634b)
  ring(0.6, 0.72, 1.2, 2.19, 0xfff7e4)
  ring(0.98, 0.86, 0.15, 2.86, 0x35635c)
  ring(0.09, 0.62, 0.55, 4.02, 0xd0634b)
  ring(0.52, 0.52, 0.1, 3.72, 0x35635c)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    add(new T.BoxGeometry(0.07, 0.8, 0.07).translate(0.48 * Math.cos(a), 3.32, 0.48 * Math.sin(a)), 0x35635c)
  }
  add(new T.BoxGeometry(0.46, 0.72, 0.12).translate(0, -0.13, 0.88), 0x35635c)
  add(new T.SphereGeometry(0.11, 8, 6).translate(0, 4.36, 0), 0xe7a84f)
  const root = new T.Group()
  root.name = 'Harbor light'
  const tower = painted(pieces)
  tower.castShadow = true
  const lamp = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.68, 12), new T.MeshBasicMaterial())
  lamp.position.y = 3.32
  const beams = new T.Mesh(
    beamShape(),
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
  )
  beams.position.y = 3.32
  beams.renderOrder = 3
  root.add(tower, lamp, beams)
  root.scale.setScalar(1.28)
  return {
    root,
    pose(time, lit) {
      beams.visible = lit
      beams.rotation.y = 0.55 + time * 0.42
      lamp.material.color.set(lit ? 0xfff0b8 : 0x9fb6ae)
    },
  }
}

// Two fans that fade to nothing, so the light never ends in a hard edge.
function beamShape() {
  const position = [],
    color = []
  // Brightness falls away along the beam and to nothing at either edge.
  const steps = 7
  const reach = 17
  const point = (side, tilt, t, across) => {
    const spread = across * (0.1 + 2.1 * t)
    return [side * (0.3 + reach * t), spread * Math.sin(tilt) - 0.9 * t, spread * Math.cos(tilt)]
  }
  const glow = (t, across) => {
    const strength = across ? 0 : 0.34 * (1 - t) ** 2.4
    return [strength, strength * 0.86, strength * 0.5]
  }
  for (const side of [-1, 1])
    for (const tilt of [0, Math.PI / 2])
      for (const half of [-1, 1])
        for (let i = 0; i < steps; i++) {
          const [a, b] = [i / steps, (i + 1) / steps]
          for (const [t, across] of [[a, 0], [b, 0], [b, half], [a, 0], [b, half], [a, half]]) {
            position.push(...point(side, tilt, t, across))
            color.push(...glow(t, across))
          }
        }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  shape.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  return shape
}
