import { conversationLook, isOpaque } from './contracts-identity.js'
import { presenceFor } from './contracts-presence.js'
import { faceOf, dressedLook, faces, namedLook, outfit } from './wardrobe.js'
import { hosts, names, observe } from './core.js'
import { deskHours, isActive } from './architect.js'
import { isSubagent, withLeads } from './crew.js'

// Current-project keys predate worktree support. Scope linked characters
// by opaque checkout ID, never their display order.
function checkout(p) {
  return p.linked && isOpaque(p.worktree) ? p.worktree : undefined
}

function workerPrefix(p, tree) {
  return (tree ? tree + ':' : '') + (p.seat ? 'seat' : p.host + (p.parent ? 'Child' : ''))
}

// A Recent card's opaque id includes the provider, thread and checkout.
// A live row has a different, temporary id. Only its verified character
// field can refer to the same saved outfit, even during a resume.
export function conversationWorker(row) {
  if (!row || row.state === 'closed' || !Object.hasOwn(hosts, row.provider)) return
  const key = row.state === undefined && row.session === undefined ? row.id : row.character
  if (isOpaque(key)) return 'chat:' + key
}

// An appearance may follow a reviewed pass. Routing and saved records
// always use the new provider's own confirmed key.
function lookKey(row, cast) {
  return conversationLook(conversationWorker(row), row?.previousCharacter, cast)
}

export function conversationName(row, cast) {
  const key = lookKey(row, cast)
  return (key && cast?.[key]?.name) || row?.name
}

function defaultAppearance(p) {
  const look = namedLook(p.name)
  if (look === undefined) return
  p.sprite = faceOf(look)
  if (look >= faces) p.knit = outfit(look).name
}

function conversationCharacter(p, row, cast) {
  if (p.presence.kind !== 'conversation') return false
  // Opening a conversation cannot consume a normal host slot, inherit
  // someone's seat preferences or save an outfit under a provisional id.
  p.name = conversationName(row, cast)
  const worker = conversationWorker(row)
  if (worker) p.worker = worker
  const look = lookKey(row, cast)
  const character = look && cast?.[look]
  if (character) {
    if (look !== worker) p.inheritedLook = look
    p.role = character.role || p.role
    p.sprite = character.sprite
    if (character.knit) p.knit = character.knit
  } else defaultAppearance(p)
  return true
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

// Worker keys are only for drawing the cast. Observed hosts use reusable
// slots, while office conversations keep a separate, verified identity.
// Neither is a session, a return target or a key for reading desk notes.
export function roster(signals, prefs, now = Date.now(), previous = [], conversationFor) {
  const events = withLeads(signals)
  const slots = new Map()
  const siblings = new Map()
  const helpers = new Map()
  const rows = observe(events, now)
  const byId = new Map()
  for (const p of rows) {
    const row = !p.parent && conversationFor ? conversationFor(p.id) : undefined
    p.presence = presenceFor(p, row)
    if (isSubagent(p)) {
      // Someone without a desk doesn't take a name, a face or an outfit.
      const n = (helpers.get(p.parent) ?? 0) + 1
      helpers.set(p.parent, n)
      p.name = 'Helper ' + n
      continue
    }
    if (conversationCharacter(p, row, prefs.studio?.cast)) continue
    byId.set(p.id, p)
  }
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
    // Whoever is waiting for an answer keeps their name until they get one.
    const held = event.type === 'waiting' && !event.handled && !p.retired ? Infinity : event.type === 'end' ? 0 : !p.parent && event.presence ? Infinity : !p.parent ? deskHours : event.type === 'idle' ? 120000 : 300000
    const kept = event.task && slots.get(worker)?.until === Infinity
    slots.set(worker, { id: p.id, until: kept ? Infinity : event.at + held })
  }
  for (const p of byId.values()) personalize(p, prefs)
  share(rows, byId, previous)
  return rows.sort((a, b) => b.at - a.at)
}

// Somebody opened from the office may already have the name a watched session
// would get. The newcomer takes the next free one and keeps it for the visit.
function share(rows, byId, previous) {
  const taken = new Set(rows.filter((p) => !byId.has(p.id) || p.named).map((p) => p.name))
  const renamed = new Map(previous.map((p) => [p.id, p.renamed]))
  const give = (p, name) => {
    p.name = p.renamed = name
    taken.add(name)
    defaultAppearance(p)
  }
  const dealt = [...byId.values()].filter((p) => !p.named && names.includes(p.name))
  for (const p of dealt) if (renamed.get(p.id) && !taken.has(renamed.get(p.id))) give(p, renamed.get(p.id))
  const settled = dealt.filter((p) => !p.renamed && !taken.has(p.name))
  for (const p of settled) taken.add(p.name)
  for (const p of dealt) {
    if (p.renamed || settled.includes(p)) continue
    const from = names.indexOf(p.name)
    const next = names.map((_, i) => names[(from + i) % names.length]).find((name) => !taken.has(name))
    if (next) give(p, next)
  }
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
  if (character?.name) p.named = true
  if (character?.knit) p.knit = character.knit
  p.sprite = character?.sprite ?? (offset + (p.seat ? n : index - 1 + look)) % faces
  if (!character) defaultAppearance(p)
  p.role = character?.role || p.role
}

// A look is not a seat reservation. Workers keep the same face and knit
// when they move or meet somebody with the same face on the same floor.
export function dress(office, previous) {
  for (const [level, { plan, people, base }] of office.floors.entries()) {
    const prior = previous?.floors[level]
    plan.looks = people.map((p, i) => {
      if (!p) return prior?.plan.looks?.[i] ?? (base + i) % faces
      const look = p.sprite ?? namedLook(p.name) ?? (base + i) % faces
      return p.knit ? dressedLook(look, p.knit) : look
    })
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
