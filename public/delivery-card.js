import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'

// A folded, sealed note for the illustrated delivery. Never contains
// prompt text, a result, an approval or an inferred destination.
export function deliveryCard({ border = 0xd99b55, paper = 0xffebb9, fold = 0xfffbde, seal = 0xd56749 } = {}) {
  const { add, bake } = atelierKit()
  add(new T.BoxGeometry(0.233, 0.009, 0.156), border, 0, 0, 0)
  add(new T.BoxGeometry(0.229, 0.004, 0.15), paper, 0, 0.005, 0)
  const flap = new T.Shape([
    new T.Vector2(-0.112, 0.073),
    new T.Vector2(0, -0.021),
    new T.Vector2(0.112, 0.073),
  ])
  add(new T.ShapeGeometry(flap), fold, 0, 0.008, 0, -Math.PI / 2)
  add(new T.CylinderGeometry(0.021, 0.025, 0.008, 14), seal, 0, 0.011, 0.021)
  const card = bake()
  card.name = 'Sealed note'
  card.visible = false
  return card
}

// A card stand on the front edge of the round table. It carries no data.
// Both the note and the rest of the table start the same standup.
export function invitation([x, z]) {
  const holder = new T.Group()
  const { block, bake } = atelierKit()
  block(0.26, 0.05, 0.106, 0.016, 0x187168, 0, 0.025, 0)
  block(0.231, 0.008, 0.098, 0.003, 0xf2bb75, 0, 0.01, 0.007)
  const note = deliveryCard({ border: 0x344965, paper: 0x547fa5, fold: 0xb0dce0, seal: 0xffac57 })
  note.position.set(0, 0.162, -0.022)
  note.rotation.x = 1.24
  note.scale.setScalar(1.75)
  note.visible = true
  holder.add(bake(), note)
  holder.position.set(x - 0.02, 0.744, z + 0.466)
  holder.rotation.y = 0.28
  holder.visible = false
  return holder
}
