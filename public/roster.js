import { faceOf, dressedLook } from './wardrobe.js'
import { names, observe } from './core.js'
import { isActive } from './architect.js'

// Current-project keys predate worktree support. Scope linked characters
// by opaque checkout ID, never their display order.
function checkout(p) {
  return p.linked && /^[0-9a-f]{24}$/.test(p.worktree) ? p.worktree : undefined
}

function workerPrefix(p, tree) {
  return (tree ? tree + ':' : '') + (p.seat ? 'seat' : p.host + (p.parent ? 'Child' : ''))
}

// CLI listings can reorder and old hook events roll out of the feed. Reserve
// the look of each continuing worker, without persisting any raw host IDs.
function continuing(previous, byId, now) {
  const reserved = new Set()
  const preferred = new Map()
  for (const old of previous) {
    const p = byId.get(old.id)
    if (
      !p ||
      p.seat ||
      old.seat ||
      p.host !== old.host ||
      p.parent !== old.parent ||
      p.worktree !== old.worktree ||
      !isActive(p, now) ||
      !isActive(old, now)
    )
      continue
    const worker = old.worker
    const prefix = workerPrefix(p, checkout(p))
    if (!worker?.startsWith(prefix) || reserved.has(worker)) continue
    const suffix = worker.slice(prefix.length)
    if (!/^[1-9]\d{0,2}$/.test(suffix)) continue
    reserved.add(worker)
    preferred.set(p.id, Number(suffix))
  }
  return { reserved, preferred }
}

// A character is a reusable visual role. It must never serve as a session,
// a return target, or a key for reading a different conversation's notes.
export function roster(events, prefs, now = Date.now(), previous = []) {
  const slots = new Map()
  const siblings = new Map()
  const rows = observe(events, now)
  const byId = new Map(rows.map((p) => [p.id, p]))
  const { reserved, preferred } = continuing(previous, byId, now)
  for (const event of events) {
    const p = byId.get(event.agent || event.session)
    if (!p) continue
    const tree = checkout(p)
    const prefix = workerPrefix(p, tree)
    let worker = p.worker
    if (!worker || (!p.parent && slots.get(worker)?.id !== p.id)) {
      let index = p.seat || preferred.get(p.id) || 1
      // Keep sibling runs distinct even when both finished between polls.
      if (p.parent && !siblings.has(p.parent)) siblings.set(p.parent, new Set())
      const family = siblings.get(p.parent)
      const protect = p.parent || isActive(p, now)
      while (
        !p.seat &&
        !preferred.has(p.id) &&
        (family?.has(index) ||
          (protect && reserved.has(prefix + index)) ||
          slots.get(prefix + index)?.until > event.at)
      )
        index++
      family?.add(index)
      worker = prefix + index
      p.worker = worker
    }
    slots.set(worker, { id: p.id, until: event.at + ({ end: 0, idle: 120000 }[event.type] ?? 300000) })
  }
  for (const p of rows) personalize(p, prefs)
  return rows.sort((a, b) => b.at - a.at)
}

// Apply the final role once. Replaying an expired slot must not leak its
// custom role or knitwear to the worker's current character.
function personalize(p, prefs) {
  const tree = checkout(p)
  const worker = p.worker
  const index = Number(worker.slice(workerPrefix(p, tree).length))
  const n = p.seat ? index - 1 : (index - 1) * 4 + (p.host === 'codex' ? 1 : 0) + (p.parent ? 2 : 0)
  const character =
    prefs.studio?.cast?.[worker] ??
    (!tree ? prefs.custom?.[p.seat ? 'seat' + (p.seat - 1) : p.id] : undefined)
  const offset = tree ? 1 + (parseInt(tree.slice(0, 6), 16) % (names.length - 1)) : 0
  const name = names[(n + offset) % names.length]
  // Leave existing saved characters in place when a new host joins.
  const copilot = !p.seat && p.host === 'copilot'
  const copilotName = p.parent ? 'Fern' : 'Piper'
  const look = copilot ? (p.parent ? 5 : 4) : (p.host === 'codex' ? 1 : 0) + (p.parent ? 2 : 0)
  p.name =
    character?.name ||
    (copilot
      ? index === 1
        ? copilotName
        : copilotName + ' ' + index
      : n < names.length
        ? name
        : name + ' ' + (Math.floor(n / names.length) + 1))
  if (character?.knit) p.knit = character.knit
  p.sprite = character?.sprite ?? (offset + (p.seat ? n : index - 1 + look)) % 6
  p.role = character?.role || p.role
}

// One rig of each look per floor. Resolve collisions in favor of people who
// stayed in the same room. Leave empty seats alone for the departure animation.
export function dress(office, previous) {
  for (const [level, { plan, people, base }] of office.floors.entries()) {
    const prior = previous?.floors[level]
    const used = new Set()
    const looks = Array(people.length).fill(null)
    function use(i, look) {
      if (look === undefined || used.has(faceOf(look)) || looks[i] !== null) return
      used.add(faceOf(look))
      looks[i] = people[i] ? dressedLook(look, people[i].knit) : look
    }
    people.forEach((p, i) => {
      if (!p) return
      const old = prior?.people.findIndex((q) => q?.id === p.id && q.sprite === p.sprite)
      if (old >= 0) use(i, prior.plan.looks?.[old])
    })
    people.forEach((p, i) => {
      if (p) use(i, p.sprite)
    })
    people.forEach((p, i) => {
      if (!p) use(i, prior?.plan.looks?.[i])
    })
    people.forEach((_, i) => {
      for (let j = 0; looks[i] === null; j++) use(i, (base + i + j) % 6)
    })
    plan.looks = looks
    people.forEach((p, i) => {
      if (
        p &&
        !p.parent &&
        office.settings.titles?.[base + i] &&
        (!p.role || /^(Session|Seat \d+)$/.test(p.role))
      )
        p.role = office.settings.titles[base + i]
    })
  }
  return office
}
