import { smooth } from './blocking.js'
import { pressing } from './core.js'

// Someone has to be at rest for a while before a break reads as a choice.
// An idle session leaves the floor after two minutes, so the walk out, the
// pause and the walk home all have to fit inside that.
const rested = 20,
  between = 150,
  again = 480

export const free = (p) => p?.type === 'idle' && !p.dependency && !p.invited

// Decide who could step outside. This only chooses an illustration for a
// worker who is already idle. It never starts, delays or claims any work.
export function terraceBreaks() {
  const idleSince = new Map(),
    visited = new Map()
  let last = -Infinity
  function reset() {
    idleSince.clear()
  }
  function next(people, now) {
    const here = new Set()
    let choice
    for (const [i, p] of people.entries()) {
      if (!p) continue
      here.add(p.id)
      if (!free(p)) {
        idleSince.delete(p.id)
        continue
      }
      if (!idleSince.has(p.id)) idleSince.set(p.id, now)
      const since = idleSince.get(p.id)
      if (now - since < rested || now - (visited.get(p.id) ?? -Infinity) < again) continue
      if (!choice || since < choice.since) choice = { index: i, id: p.id, since }
    }
    for (const id of idleSince.keys()) if (!here.has(id)) idleSince.delete(id)
    // A person asking for a decision keeps the room to themselves.
    if (now - last < between || people.some((p) => pressing(p))) return
    return choice
  }
  function begin({ id }, now) {
    last = now
    visited.set(id, now)
    for (const [who, at] of visited) if (now - at > again) visited.delete(who)
    // Vary the pause a little from one visit to the next.
    return 8 + (Math.abs(Math.sin(now * 12.9898)) * 43758.5453 % 1) * 5
  }
  return { reset, next, begin }
}

// Set the mug down before the hand goes up. The request is already live.
export function callBack(pose, age) {
  const down = smooth(age, 0, 0.5)
  pose.wave *= down
  if (!pose.brew) return
  pose.brew.sip = 0
  pose.coffee *= 1 - down
  if (down === 1) pose.brew = undefined
}
