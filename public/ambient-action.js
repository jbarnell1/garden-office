import { isOpaque } from './contracts-identity.js'
import { presenceFor } from './contracts-presence.js'
import { currentSignal } from './core.js'

// Only these categories travel from observed work to the artwork. Never
// summarize a tool name, command, file, prompt, answer or model reasoning.
const phrases = new Map([
  ['read', ['Reading…', 'Reading or searching for information']],
  ['write', ['Editing…', 'Editing files']],
  ['test', ['Testing…', 'Running tests']],
  ['plan', ['Planning…', 'Working on a plan']],
  ['github', ['GitHub…', 'Using a GitHub tool']],
  ['teams', ['Teams…', 'Using a Teams tool']],
  ['permission', ['Approval…', 'Waiting for your approval']],
  ['question', ['Question…', 'Waiting for your answer']],
  ['tool', ['Using a tool…', 'Using a tool in this conversation']],
  ['reply', ['Writing…', 'Writing a reply']],
  ['search', ['Searching…', 'Searching the web']],
  ['collab', ['Collaborating…', 'Working with another agent']],
  ['image', ['Drawing…', 'Creating an image']],
  ['compact', ['Summarizing…', 'Condensing the conversation']],
  ['command', ['Running…', 'Running a command']],
])

export function observedAction(person, row, now = Date.now()) {
  const kind = observedKind(person, row, now)
  if (!kind) return
  const [short, full] = phrases.get(kind)
  return { short, full, at: person.at }
}

export function observedKind(person, row, now = Date.now()) {
  if (!person || person.resident || person.retired || person.dependency) return
  const signal = currentSignal(person)
  const { type, at, presence } = person
  if (!signal || signal.type !== type || signal.at !== at || signal.branchChanged || signal.task) return
  if (!Number.isFinite(at) || at > now || now - at >= 300000) return
  let kind
  if (presence?.kind === 'conversation') {
    if (
      !isOpaque(row?.id) ||
      row.id !== presence.visit ||
      presence.person !== person.id ||
      !Number.isFinite(row.at) ||
      row.at > at ||
      presenceFor(person, row).visit !== presence.visit
    )
      return
    if (row.state === 'waiting' && type === 'waiting' && isOpaque(row.attentionId)) {
      if (row.attention === 'approval') kind = 'permission'
      if (row.attention === 'question') kind = 'question'
    } else if (
      row.state === 'working' &&
      type === 'working' &&
      phrases.has(row.action) &&
      !['permission', 'question'].includes(row.action)
    ) {
      kind = row.action
    } else if (row.state !== 'working') return
  }
  if (
    !kind &&
    presence?.kind !== 'conversation' &&
    type === 'waiting' &&
    ['permission', 'question'].includes(signal.request)
  )
    kind = signal.request
  if (!kind && ['read', 'write', 'test', 'plan', 'github', 'teams'].includes(type)) kind = type
  if (!kind || (type !== 'waiting' && now - at > 60000)) return
  return kind
}

// One short aside, then ample silence. Live evidence gets one appearance
// per person, category and timestamp. The fictional story can cycle.
export function ambientSchedule() {
  let room, current, next, until, last
  const shown = new Set()
  return (where, candidates, now, inspecting) => {
    if (room !== where) {
      room = where
      current = null
      next = Math.max(next ?? 0, now + 3000)
    }
    if (current) {
      const same = candidates.find(
        (c) => c.id === current.id && c.short === current.short && c.at === current.at,
      )
      if (same && (now < until || inspecting === current.id)) return same
      current = null
    }
    if (!where || inspecting || now < next) return
    const key = (c) => JSON.stringify([c.id, c.at, c.short])
    const available = candidates.filter((c) => c.at === undefined || !shown.has(key(c)))
    if (!available.length) return
    const index = available.findIndex((c) => c.id === last)
    current = available[(index + 1) % available.length]
    if (current.at !== undefined) {
      shown.add(key(current))
      if (shown.size > 48) shown.delete(shown.values().next().value)
    }
    last = current.id
    until = now + 5000
    next = now + 32000
    return current
  }
}
