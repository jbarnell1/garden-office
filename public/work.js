import { officeSeats } from './board.js'
import { decisionCaption, openDecisions, ownerNote } from './decisions.js'
import { nameFloors } from './floor-names.js'
import { stageLabel } from './review-stages.js'
import { allocate, generate, capacityOf, dimensions, inferZone, sampleRoles } from './architect.js'
import { activity, hosts, names } from './core.js'
import { isSubagent } from './crew.js'
import { isHelper } from './helpers.js'
import { exampleLooks } from './example-cast.js'

const cast = [
  'Ada',
  'Theo',
  'Iris',
  'Ben',
  'Aya',
  'Finn',
  ...names.filter((v) => !['Maya', 'Ada', 'Theo', 'Iris', 'Ben', 'Aya', 'Finn'].includes(v)),
]
export function buildOffice(
  key,
  settings = {},
  sessions = null,
  now = Date.now(),
  linkedWorkspace = false,
  kept = [],
) {
  const example = sessions === null
  const {
    width,
    depth,
    roles = example ? sampleRoles : [],
    pins = {},
    assigned: prev = {},
    garden,
    glass,
    deskShift = 0,
  } = settings
  const capacity = width && depth ? capacityOf(width, depth) : 4
  const { assigned, occupied } = allocate(
    (sessions ?? []).filter((p) => !isSubagent(p)),
    prev,
    capacity,
    now,
    pins,
    settings.reviewSeat,
    settings.homes,
    new Set(kept),
  )
  const size = Math.max(1, roles.length, ...occupied.keys(), ...kept)
  const inferred = [...(settings.inferred ?? [])]
  const bays = [...(settings.bays ?? [])]
  const floors = []
  for (let base = 0; base < size; base += capacity) {
    const level = floors.length
    const config = dimensions(key, level, capacity)
    if (linkedWorkspace) config.linked = true
    if (width && depth) Object.assign(config, { width, depth })
    if (settings.veranda ?? (!width && example)) config.veranda = true
    Object.assign(config, { garden: garden ?? true, glass: glass ?? config.glass, deskShift })
    // Keep established desks on a remaining floor when a worker checks
    // out. Empty upper floors still close and a manual redesign resets bays.
    const furnished = example ? size : Math.max(size, bays.length)
    const people = Array.from({ length: Math.min(capacity, Math.max(2, furnished - base)) }, (_, i) => {
      const n = base + i + 1
      if (!example) {
        const p = occupied.get(n)
        return p && { ...p, desk: n }
      }
      if (n <= roles.length) return { name: cast[n - 1] ?? 'Agent ' + n, id: String(n), type: 'working' }
    })
    const zones = people.map((p, i) => {
      const k = base + i
      if (roles[k]) return roles[k]
      // An invitation uses the role shown at the empty desk. A generic
      // background status carries no evidence to reclassify that desk.
      if (p && !p.invited && (!inferred[k] || inferred[k] === 'studio')) inferred[k] = inferZone(p)
      return inferred[k] ?? (i === 0 ? 'intake' : i === 1 ? 'review' : 'studio')
    })
    const linked = people.map((p) => assigned[p?.parent] - base - 1)
    const plan = generate(
      key,
      level,
      zones,
      config,
      bays.slice(base, base + capacity),
      linked,
      people.map((p) => Boolean(p?.linked)),
    )
    plan.castStart = base % 6
    plan.looks = exampleLooks(base, people.length, example ? settings.costumes : undefined)
    plan.bays.forEach((v, i) => (bays[base + i] = v))
    floors.push({ base, plan, people })
  }
  nameFloors(floors, settings.floorNames)
  return {
    capacity,
    linkedWorkspace,
    floors,
    assigned,
    occupied,
    settings: { ...settings, roles, bays, inferred, assigned, pins },
  }
}

// Derive one illustration per transition, never infer a conversation from two busy desks.
export function transitions(before, after, updates, previous, now = Date.now()) {
  const scenes = []
  const prior = new Map(before.map((p) => [p.id, p]))
  const current = new Map(after.map((p) => [p.id, p]))
  for (const p of after) {
    const old = prior.get(p.id)
    // A confirmed office handoff supplies only opaque participants and
    // timing. Keep private message text out of the illustrated activity.
    for (const event of p.receipts ?? []) {
      if (!current.has(event.from) || now - event.at > 15000 || old?.receipts?.some((e) => e.id === event.id))
        continue
      const source = { visit: 'Team reply', review: 'Review requested', brief: 'Team assignment' }[event.kind]
      if (source) scenes.push({ ...event, to: p.id, source })
    }
    const parent = current.get(p.parent)
    // A subagent has no body to walk over. Its lead's count says enough.
    const linked =
      !isSubagent(p) &&
      isHelper(parent, p) &&
      parent.host &&
      parent.host === p.host &&
      !p.retired &&
      !['end', 'stale'].includes(parent.type) &&
      !parent.history?.at(-1)?.branchChanged &&
      !p.history?.at(-1)?.branchChanged
    if (linked && p.type === 'end' && old?.type !== 'end' && now - p.at < 30000)
      scenes.push({
        kind: 'deliver',
        from: p.id,
        to: p.parent,
        source: 'Teammate finished',
        at: p.at,
        ...(!old ? { finishedBetweenPolls: p.name } : {}),
      })
    else if (
      linked &&
      !old &&
      p.history.some((e) => e.type === 'start' && now - e.at < 30000 && !e.branchChanged) &&
      p.type !== 'end'
    )
      scenes.push({
        kind: 'brief',
        from: p.parent,
        to: p.id,
        source: 'Teammate started',
        at: p.at,
      })
    if (p.type === 'idle' && now - p.at >= 60000 && now - p.at < 95000) {
      scenes.push({
        kind: parseInt(p.id.slice(-1), 16) % 2 ? 'read' : 'coffee',
        from: p.id,
        source: 'Idle for one minute',
        at: p.at,
      })
    }
  }
  const seen = new Set(previous.map((u) => u.id))
  const kinds = { review: 'review', deliver: 'deliver', brief: 'brief', request: 'visit', reply: 'visit' }
  for (const u of updates) {
    if (!ownerNote(u) && !u.branchChanged && !seen.has(u.id) && u.to && kinds[u.kind] && now - u.at < 30000)
      scenes.push({
        kind: kinds[u.kind],
        noteId: u.id,
        seat: u.seat,
        target: u.to,
        at: u.at,
        source: 'Local ' + u.kind,
        worktree: u.worktree,
        ticket: u.ticket,
      })
  }
  return scenes
}

export function recap(office, updates, example, board = officeSeats(office)) {
  const latest = new Map()
  const decisions = new Map()
  if (!example) {
    for (const question of openDecisions(updates)) {
      const { person } = board.resolve(question)
      if (person && !decisions.has(person.id)) decisions.set(person.id, question)
    }
    for (const note of updates) {
      if (ownerNote(note) || stageLabel(note)) continue
      const { person } = board.resolve(note)
      if (person) latest.set(person.id, note)
    }
  }
  const rows = office.floors.flatMap(({ base, people, plan }, level) =>
    people.flatMap((p, index) => {
      if (!p) return []
      const seat = base + index + 1
      if (p.resident) {
        const { tag, source, at } = p.resident
        if (!tag || example) return []
        return [
          {
            level,
            index,
            seat,
            personId: p.id,
            name: p.name,
            at,
            source: p.role === 'Research watcher' ? 'Research watch' : 'Release watch',
            release: tag,
            text: `I found ${source} ${tag}. The source is at my desk.`,
          },
        ]
      }
      const question = decisions.get(p.id)
      if (question) return [{ ...decisionCaption(question, p), level, index, seat }]
      const note = latest.get(p.id)
      return [
        {
          level,
          index,
          seat,
          personId: p.id,
          name: p.name,
          at: note?.at ?? p.at,
          ...(p.linked && p.worktreeLabel && { worktreeLabel: p.worktreeLabel }),
          ...(p.type === 'idle' && !note && !example && { idle: true }),
          source: example ? 'Example' : note ? 'Local ' + note.kind : hosts[p.host] + ' activity',
          text: example
            ? {
                intake: 'Collecting requests for the next release.',
                review: 'Reviewing changes with the team.',
                github: 'Checking the build.',
                studio: 'Working on the interface.',
                planning: 'Preparing the next milestone.',
                teams: 'Coordinating the handoff.',
              }[plan.zones[index]]
            : (note?.text ?? activity[p.type]),
        },
      ]
    }),
  )
  // One visit per desk. Questions precede routine activity, retaining floor
  // order within each group rather than sending the camera back and forth.
  return decisions.size
    ? rows.sort((a, b) => Number(b.kind === 'decision') - Number(a.kind === 'decision'))
    : rows
}
// A short-lived receipt is independent of the longer optional playback.
// Pin the participant IDs now so a recycled desk cannot inherit a handoff.
export function exchange(office, event, now = Date.now(), board = officeSeats(office)) {
  if (event.finishedBetweenPolls) {
    // The child never occupied a desk. Only its parent needs a receipt.
    return { ...event, a: { name: event.finishedBetweenPolls }, received: now, expires: now + 9500 }
  }
  // Host links already carry session IDs. Only the authored example uses
  // physical desk numbers directly.
  const resolve = (number, id) => {
    if (!number) return office.assigned[id]
    if (event.example) return number
    const { person } = board.resolve(event, number)
    return person && office.assigned[person.id]
  }
  const seat = resolve(event.seat, event.from),
    target = resolve(event.target, event.to)
  if (!seat || !target) return
  const locate = (n) => {
    const level = Math.floor((n - 1) / office.capacity)
    const index = (n - 1) % office.capacity
    const person = office.floors[level]?.people[index]
    if (person) return { level, index, name: person.name, id: person.id, seat: n }
  }
  const a = locate(seat),
    b = locate(target)
  if (!a || !b || a.id === b.id) return
  return {
    ...event,
    from: a.id,
    to: b.id,
    a,
    b,
    across: a.level !== b.level,
    received: now,
    expires: now + 9500,
  }
}
// A queued illustration may outlive its evidence, or a new observation may
// reveal a seat collision. Keep host-only events separate from the board.
export function validLink(link, notes, board) {
  if (!link.noteId) return true
  const note = notes.find((u) => u.id === link.noteId)
  return (
    !!note &&
    board.resolve(note).person?.id === link.from &&
    board.resolve(note, note.to).person?.id === link.to
  )
}

export function combine(queue, event, now = Date.now()) {
  const relevant = queue.filter((e) => now - e.queued < 18000)
  const same = (e) =>
    (e.from === event.from && e.to === event.to) || (e.from === event.to && e.to === event.from)
  // Quick requests and replies stay on the name tags. A reply does not cancel a review.
  if (event.kind === 'visit' || event.across || event.finishedBetweenPolls) return relevant
  const next = relevant.filter((e) => !same(e))
  if (event.kind === 'deliver' && relevant.some((e) => same(e) && e.kind === 'brief')) return next
  return [...next, { ...event, queued: now, ready: now + (event.kind === 'brief' ? 3200 : 0) }].slice(-3)
}
