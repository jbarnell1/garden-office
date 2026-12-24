import { terraceWalk } from './terrace-walk.js'

const window = 10 * 60000,
  between = 10 * 60000,
  sustained = 4

// Receipts show that two people are in touch. They carry no message text.
// A quick reply stays a glance at the desk. A review, or a conversation that
// goes back and forth, can be worth a walk outside.
export function terraceTalks() {
  const pairs = new Map()
  let last = -Infinity
  const key = (a, b) => [a, b].sort().join('/')
  function note(event, now) {
    if (!event?.from || !event.to) return false
    const id = key(event.from, event.to)
    const message = event.id ?? event.noteId ?? event.at
    const recent = (pairs.get(id) ?? []).filter((e) => now - e.now < window && e.id !== message)
    recent.push({ id: message, from: event.from, now })
    pairs.set(id, recent)
    for (const [other, list] of pairs) if (now - list.at(-1).now >= window) pairs.delete(other)
    return recent.length >= sustained && new Set(recent.map((e) => e.from)).size === 2
  }
  // Choose where an observed exchange is drawn. The exchange has already
  // been delivered, so staying indoors never costs anyone anything.
  function place(scene, { plan, region, ids, open, now, invited = false }) {
    const indoors = scene.kind === 'patio' ? 'visit' : scene.kind
    if (!open || !['review', 'patio'].includes(scene.kind) || ids.some((i) => i < 0)) return indoors
    if (!invited && now - last < between) return indoors
    if (!terraceWalk(plan, region, ids, scene.kind === 'review' ? 'review' : 'chat')) return indoors
    last = now
    if (scene.from && scene.to) pairs.delete(key(scene.from, scene.to))
    return scene.kind === 'review' ? 'porch' : 'patio'
  }
  return { note, place }
}

export const onTerrace = (kind) => ['terrace', 'porch', 'patio'].includes(kind)

// End the picture once either person has left or stopped working on it.
export function finished(scene, people) {
  return [scene.from, scene.to].some((id) => {
    const p = id && people.find((q) => q.id === id)
    return id && (!p || ['end', 'stale', 'waiting'].includes(p.type))
  })
}
