import { inFront } from './walk-rules.js'

// One thing at a time can be used: what the eye rests on, or the person
// standing nearest to that. Distances are generous for people, because they
// move, and short for objects.
export const reach = { person: 2.7, object: 2.3 }

/**
 * @param {{ x: number, y: number, z: number, yaw: number, pitch: number }} visitor
 * @param {{ index?: number, action?: string } | undefined} hit what the centre of the view rests on
 * @param {{ index: number, x: number, y: number, z: number }[]} people who is here and can be spoken to
 * @param {(hit: { index?: number, action?: string, seat?: string }) => { title: string, ask?: boolean } | undefined} describe
 * @param {{ id: string, x: number, y: number, z: number, action?: string }[]} seats places to sit, and the odd thing too low to look straight at
 */
export function facing(visitor, hit, people, describe, seats = []) {
  const offer = (target) => {
    const said = target && describe(target)
    return said && { ...target, ...said }
  }
  const direct = offer(hit)
  if (direct) return direct
  const person = inFront(visitor, people, reach.person)
  const found = person && offer({ index: person.index })
  if (found) return found
  const seat = inFront(visitor, seats, reach.object, 0.42)
  return seat && offer(seat.action ? { action: seat.action, outside: true } : { seat: seat.id })
}

/** Who the display should point to: nearest here, otherwise the way upstairs. */
export function nextCaller(visitor, waiting, level) {
  const here = waiting.filter((p) => p.level === level && p.x !== undefined)
  if (here.length)
    return here.reduce((a, b) =>
      Math.hypot(a.x - visitor.x, a.z - visitor.z) <= Math.hypot(b.x - visitor.x, b.z - visitor.z) ? a : b,
    )
  return [...waiting].sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level) || a.level - b.level)[0]
}

/** N goes round everyone in the same order, wherever it was pressed. */
export function afterCaller(ids, current) {
  return ids.length ? ids[(ids.indexOf(current) + 1) % ids.length] : undefined
}
