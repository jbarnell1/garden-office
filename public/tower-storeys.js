import { drift, tuft } from './greenery.js'
import { planks } from './planks.js'

// The rest of the building, seen from the garden or from inside the lift.
// Each storey is the same facade the terraces stand on, one draw apiece.
const most = 14

/**
 * @param {import('./three.js').Scene} scene
 * @param {import('./three.js').Mesh} facade one storey tall, hanging from its own top
 */
export function towerStoreys(scene, facade, { w, d, front = d, storey, finish, box, add, flush, winter = false }) {
  const { trim, highlight, shade, rail, post, walk } = finish
  // Rooms stop at their glass doors and the terrace carries on, as it does
  // on the floor that is really there.
  const deep = front + d,
    middle = (front - d) / 2
  // A flat roof with a deep edge finishes whichever storey is the last.
  box(0, 0.05, middle, 2 * w + 0.5, 0.16, deep + 0.5, trim)
  box(0, 0.16, middle, 2 * w + 0.62, 0.07, deep + 0.62, highlight)
  box(0, 0.24, middle, 2 * w - 0.3, 0.1, deep - 0.3, shade)
  const roof = flush('Tower roof')
  roof.material = facade.material
  let balcony
  const out = d - front
  if (out > 0.4) {
    const z = front + out / 2
    box(0, -0.1, z, 2 * w, 0.2, out, trim)
    // Whoever stands on the terrace below looks straight up at this side.
    box(0, -0.205, z, 2 * w - 0.12, 0.012, out - 0.08, shade)
    for (const { from, to, at, size, tone } of planks(2 * w - 0.16, out - 0.12, 0.19, 5))
      box((from + to) / 2 - w + 0.08, -0.216, front + 0.06 + at, to - from - 0.008, 0.016, size - 0.01, walk[tone % walk.length])
    const joists = Math.round(w / 0.8)
    for (let i = 0; i <= joists; i++)
      box((w - 0.12) * ((2 * i) / joists - 1), -0.27, z, 0.1, 0.1, out - 0.1, i % joists ? post : trim)
    for (const at of [front + 0.1, d - 0.1]) box(0, -0.275, at, 2 * w - 0.06, 0.13, 0.1, trim)
    box(0, 0.012, z, 2 * w - 0.08, 0.03, out - 0.06, highlight)
    box(0, 0.92, d - 0.07, 2 * w, 0.07, 0.1, highlight)
    box(0, 0.5, d - 0.07, 2 * w - 0.1, 0.035, 0.035, rail)
    for (const side of [-1, 1]) box(side * (w - 0.05), 0.92, z, 0.1, 0.07, out, highlight)
    const posts = Math.round((2 * w) / 1.3)
    for (let i = 0; i <= posts; i++) box((w - 0.05) * ((2 * i) / posts - 1), 0.45, d - 0.07, 0.07, 0.9, 0.07, post)
    // Planters along the rail, as on every terrace.
    for (const x of [-0.6, 0.12, 0.68]) {
      box(x * w, 0.2, d - 0.32, 1.5, 0.34, 0.34, shade)
      // Nobody gets closer to these than the ground, so a few clumps will do.
      for (let j = 0; j < 8; j++) {
        const px = x * w + (j - 3.5) * 0.185,
          tall = 0.17 + 0.035 * Math.sin(j * 2.3 + x * 9)
        add(tuft(11).scale(0.2, tall, 0.22).rotateY(j * 2.4).translate(px, 0.42, d - 0.32 + 0.03 * Math.cos(j * 3)), j % 3 ? 0x4f8061 : 0x7ba268)
        if (winter) add(drift(8, 5).scale(0.15, 0.07, 0.17).translate(px, 0.42 + tall * 0.7, d - 0.32), 0xfffaf4)
        else if (j % 3 === 0) add(tuft(7).scale(0.07, 0.055, 0.07).translate(px, 0.44 + tall, d - 0.27), 0xf3b7a2)
      }
    }
    balcony = flush('Storey terrace')
    balcony.material = facade.material
  }
  const storeys = []
  const at = (i) => {
    if (!storeys[i]) {
      const copy = facade.clone()
      copy.name = 'Storey ' + (i + 1)
      copy.scale.set(1, storey, deep / (2 * d))
      copy.position.z = middle
      const terrace = balcony?.clone()
      if (terrace) scene.add(terrace)
      scene.add(copy)
      storeys[i] = { room: copy, terrace }
    }
    return storeys[i]
  }
  return {
    /** Every storey except the room that is really there. */
    pose(tower, rise) {
      const count = tower ? Math.min(most, tower.floors) : 0
      for (let i = 0; i < Math.max(count, storeys.length); i++) {
        const wanted = i < count && i !== tower.room && (i < tower.room || tower.above)
        if (!wanted && !storeys[i]) continue
        const { room, terrace } = at(i)
        room.visible = wanted
        room.position.y = (i + 1) * storey - rise - 0.225
        if (!terrace) continue
        terrace.visible = wanted
        terrace.position.y = i * storey - rise - 0.02
      }
      roof.visible = !!tower?.above && count - 1 !== tower.room
      roof.position.y = count * storey - rise - 0.225
    },
  }
}
