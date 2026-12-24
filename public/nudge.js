import * as T from './three.js'
import { spring } from './spring.js'

// Furniture gives a little when it is pointed at, about the spot where it
// stands. It always comes back to exactly where it was placed.
export function nudges() {
  const moving = new Map()
  return {
    greet(object, strength = 0.5) {
      if (!object) return
      let item = moving.get(object)
      if (!item) {
        const bounds = new T.Box3().setFromObject(object)
        if (bounds.isEmpty()) return
        const foot = bounds.getCenter(new T.Vector3()).setY(bounds.min.y)
        item = {
          sway: spring({ duration: 0.5, bounce: 0.45 }),
          at: object.position.clone(),
          size: object.scale.clone(),
          foot: object.parent ? object.parent.worldToLocal(foot) : foot,
        }
        moving.set(object, item)
      }
      item.sway.kick(strength)
    },
    step(dt, motion) {
      for (const [object, { sway, at, size, foot }] of moving) {
        const active = sway.step(0, dt, motion)
        const tall = 1 + sway.value,
          wide = 1 - sway.value * 0.4
        object.scale.set(size.x * wide, size.y * tall, size.z * wide)
        object.position.set(
          foot.x + (at.x - foot.x) * wide,
          foot.y + (at.y - foot.y) * tall,
          foot.z + (at.z - foot.z) * wide,
        )
        if (!active) moving.delete(object)
      }
      return moving.size > 0
    },
  }
}
