import { hosts } from './contracts-conversation.js'

export const rooms = [
  'Reception',
  'GitHub workshop',
  'Review office',
  'Planning studio',
  'Teams lounge',
  'Design studio',
]
export const places = { front: 0, github: 1, review: 2, planning: 3, teams: 4, studio: 5 }
// Coordinates refer to authored seat centers on a 1706 x 922 architectural plate.
export const sockets = [
  [651, 665, 264],
  [340, 511, 246],
  [1085, 392, 240],
  [528, 343, 210],
  [993, 675, 251],
  [1357, 529, 229],
]
export const names = [
  'Ivy',
  'Theo',
  'Elias',
  'Maya',
  'June',
  'Finn',
  'Rory',
  'Wren',
  'Pip',
  'Jules',
  'Sol',
  'Linden',
  'Joy',
  'Eden',
  'Kit',
  'Noa',
  'Ren',
  'Cleo',
  'Jude',
  'Ellis',
  'Jasper',
  'Hazel',
  'Skye',
  'Briar',
]
export const activity = {
  start: 'Session started',
  read: 'Reading',
  write: 'Editing',
  test: 'Testing',
  github: 'On GitHub',
  teams: 'In Teams',
  plan: 'Planning',
  working: 'Working',
  waiting: 'Needs you',
  idle: 'At rest',
  dependency: 'Waiting for a teammate',
  end: 'Finished',
  error: 'Hit a problem',
  stale: 'Last seen',
  seat: 'Proposed seat',
}
export { hosts }
const sample = [
  [
    'Intake lead',
    'claude',
    'Sonnet',
    'read',
    'Reading the garden brief',
    'Sorted the new planting requests.',
  ],
  ['Developer', 'codex', 'GPT', 'write', 'Editing the calendar', 'Updated the sowing date picker.'],
  [
    'Reviewer',
    'claude',
    'Opus',
    'waiting',
    'Reviewing the release',
    'Should the new calendar start on Sunday or Monday?',
  ],
  ['Planner', 'codex', 'GPT', 'plan', 'Mapping dependencies', 'Mapped the garden zones to the release plan.'],
  ['Writer', 'claude', 'Sonnet', 'idle', 'Taking a break', 'Finished the first draft of the growing guide.'],
  [
    'Designer',
    'codex',
    'GPT',
    'write',
    'Refining the seed cards',
    'Prepared a compact seed card for small screens.',
  ],
]
export function example(step = 0, answer = '') {
  return sample.map(([role, host, model, type, action, note], i) => {
    if (i === 2 && answer) {
      type = 'write'
      action = 'Applying feedback'
      note = 'Calendar weeks now start on ' + answer + '.'
    }
    if (i === 1 && step % 3 === 1) {
      type = 'github'
      action = 'Checking a pull request'
    }
    if (i === 5 && step % 3 === 2) {
      type = 'read'
      action = 'Reading the design brief'
    }
    if (i === 0 && step % 3 === 2) {
      type = 'teams'
      action = 'Checking Teams'
    }
    return {
      id: 'sample' + i,
      role,
      host,
      model,
      type,
      action,
      note,
      name: names[i],
      sprite: i,
      slot: i,
      parent: i === 1 ? 'sample3' : undefined,
    }
  })
}

export function assign(entries) {
  const used = new Set()
  return entries.map((item) => {
    let slot = item.slot
    while (used.has(slot)) slot = Math.floor(slot / 6) * 6 + (((slot % 6) + 1) % 6) + (slot % 6 === 5 ? 6 : 0)
    // Fill earlier holes before opening another floor.
    if (slot >= 6 && used.size < Math.floor(slot / 6) * 6) {
      slot = 0
      while (used.has(slot)) slot++
    }
    used.add(slot)
    return { ...item, slot: slot % 6, floor: Math.floor(slot / 6) }
  })
}
// Task hooks describe an attempted change. They cannot answer a question,
// grant permission or restart a worker who has already finished.
export function nextSignal(previous, event) {
  return event.task && (previous?.type === 'waiting' || previous?.type === 'end') ? previous : event
}

/** Without a sign for this long, nobody can say somebody is still at work. */
export const quietAfter = 300_000
/**
 * Whether the room should hold still for this request. The office knows when
 * its own conversations are answered. One it only watches may have been settled
 * without a word, so scenes and breaks wait for that one a few minutes at most.
 */
export const pressing = (p, now = Date.now()) =>
  p?.type === 'waiting' && (!!p.invited || !(now - p.at > quietAfter))

export function currentSignal(person) {
  return person?.pendingSignal ?? person?.history?.at(-1)
}

export function observe(events, now = Date.now()) {
  const sessions = new Map()
  const closed = new Map()
  const rested = new Map()
  for (const event of events) {
    const id = event.agent || event.session,
      prev = sessions.get(id)
    if (prev && prev.history.at(-1).at > event.at) continue
    const signal = nextSignal(currentSignal(prev), event)
    if (!event.agent && event.type === 'end') closed.set(id, event.at)
    if (!event.agent && event.type === 'idle') rested.set(id, event.at)
    const inactiveParent = event.agent && sessions.get(event.session)?.type === 'end'
    const teammate = event.teammate || prev?.teammate
    const seed = parseInt(id.slice(0, 6), 16) || 0
    const seat = event.seat ?? prev?.seat
    const identity = seat ? seat - 1 : seed
    const sprite = prev?.sprite ?? identity % 6
    const type = signal.type
    const age = now - signal.at
    // A request stands until something answers it, or somebody says it's
    // settled. Silence isn't an answer.
    const quiet = age > quietAfter && !['end', 'idle', 'waiting'].includes(type)
    const state = quiet || signal.handled ? 'stale' : type
    sessions.set(id, {
      id,
      name: names[identity % names.length],
      sprite,
      seat,
      slot: prev?.slot ?? { github: 1, plan: 3, teams: 4 }[type] ?? sprite,
      host: event.host,
      role: teammate ? 'Teammate' : event.agent ? 'Subagent' : seat ? 'Seat ' + seat : 'Session',
      ...(teammate && { teammate: true }),
      ...(inactiveParent && { retired: true }),
      ...(signal !== event && { pendingSignal: signal }),
      ...(signal.handled && { handled: true }),
      model: event.sessionModel === null ? undefined : event.sessionModel || event.model || prev?.model,
      // Decorations are snapshots from the observer. A branch switch must clear the old ticket.
      ...(event.worktree && { worktree: event.worktree, worktreeLabel: event.worktreeLabel }),
      ...(event.linked && event.worktree && { linked: true }),
      ...(event.ticket && state !== 'stale' && { ticket: event.ticket }),
      type: state,
      at: signal.at,
      action: activity[state],
      parent: event.parent,
      note: activity[type],
      history: [...(prev?.history || []).slice(-11), event],
    })
  }
  // A late child signal must not resurrect an amber request after the host
  // exits. Keep the actual history available without inventing a completion.
  for (const p of sessions.values()) {
    if (!p.parent || p.type === 'end') continue
    // Stopping a lead stops its helpers without a word from any of them. Once
    // that lead has finished a turn, an old request of theirs has had its day,
    // unless the host said again afterwards that somebody was still waiting.
    if (
      p.type === 'waiting' &&
      !currentSignal(p).confirmed &&
      now - p.at > quietAfter &&
      rested.get(p.parent) > p.at
    ) {
      p.type = 'stale'
      p.action = activity.stale
      delete p.ticket
    }
    const exit = closed.get(p.parent)
    if (!p.retired && (exit === undefined || exit < p.at)) continue
    p.retired = true
    p.type = 'stale'
    p.action = activity.stale
    delete p.ticket
  }
  return [...sessions.values()]
}
export function daylight(minutes) {
  // Blend distinct lighting passes. Fade from the previous evening before 8.
  const ramp = (a, b) => {
    const t = Math.max(0, Math.min(1, (minutes - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  return { gold: ramp(825, 980), dusk: 1 - ramp(420, 480) + ramp(980, 1020) }
}
export function currentSeason(month) {
  return ['Winter', 'Spring', 'Summer', 'Autumn'][Math.floor(((month + 1) % 12) / 3)]
}
export function timeLabel(m) {
  return (
    (Math.floor(m / 60) % 12 || 12) +
    ':' +
    String(Math.floor(m % 60)).padStart(2, '0') +
    (m < 720 ? ' AM' : ' PM')
  )
}

// Only expose display fields in the 3D handoff inspector. Project identifiers
// and the source event stay out of rendered markup.
export function signalRows(pair, limit = 12) {
  const rows = []
  for (const [index, p] of pair.entries()) {
    if (!p) continue
    for (const e of p.history) {
      const title =
        e.type === 'start' && p.parent
          ? 'Subagent started'
          : e.type === 'end' && p.parent
            ? 'Subagent finished'
            : activity[e.type]
      rows.push({ desk: index, name: p.name, title, at: e.at, host: hosts[p.host], model: e.model })
    }
  }
  return rows.sort((a, b) => b.at - a.at).slice(0, limit)
}
