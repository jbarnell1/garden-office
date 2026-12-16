import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'

// A folded, sealed note for the illustrated delivery. Never contains
// prompt text, a result, an approval or an inferred destination.
export function deliveryCard() {
  const { add, bake } = atelierKit()
  add(new T.BoxGeometry(0.233, 0.009, 0.156), 0xd99b55, 0, 0, 0)
  add(new T.BoxGeometry(0.229, 0.004, 0.15), 0xffebb9, 0, 0.005, 0)
  const flap = new T.Shape([
    new T.Vector2(-0.112, 0.073),
    new T.Vector2(0, -0.021),
    new T.Vector2(0.112, 0.073),
  ])
  add(new T.ShapeGeometry(flap), 0xfffbde, 0, 0.008, 0, -Math.PI / 2)
  add(new T.CylinderGeometry(0.021, 0.025, 0.008, 14), 0xd56749, 0, 0.011, 0.021)
  const card = bake()
  card.name = 'Sealed note'
  card.visible = false
  return card
}
