import { validName, validProvider, validSeat } from './contracts-conversation.js'

export const teamLimits = Object.freeze({
  members: 12,
  launches: 24,
  minutes: 480,
  turns: 100,
  brief: 3000, // Per field, for the goal and optional context.
  role: 100,
  request: 2000,
})

/** @param {number} size */
export const minimumTurns = (size) => (size === 1 ? 1 : size + 1)

/** @param {unknown} value @param {number} max @param {number} [min] */
function within(value, max, min = 1) {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

/** @param {unknown} size */
export const validTeamSize = (size) => within(size, teamLimits.members)

// Routing is independent of provider state. A direct turn or a permission
// request takes precedence until that desk is idle again.
/** @param {{state?: string, waitingFor?: unknown}} row */
export function dependencyLabel({ state, waitingFor }) {
  if (
    state !== 'idle' ||
    !Array.isArray(waitingFor) ||
    !validTeamSize(waitingFor.length) ||
    !waitingFor.every(validName)
  )
    return
  return 'Waiting for ' + waitingFor[0] + (waitingFor.length > 1 ? ' + ' + (waitingFor.length - 1) : '')
}

const unsafe = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Bidi_Control}\p{Cs}]/u

/** @param {unknown} value @returns {value is string} */
export function validTeamText(value) {
  return typeof value === 'string' && !!value.trim() && !unsafe.test(value)
}

/** @param {unknown} goal @param {unknown} [context] */
export function briefProblem(goal, context = '') {
  if (
    typeof goal !== 'string' ||
    !goal.trim() ||
    goal.length > teamLimits.brief ||
    typeof context !== 'string' ||
    (context !== '' && !context.trim()) ||
    context.length > teamLimits.brief
  )
    return 'brief'
  if (unsafe.test(goal) || unsafe.test(context)) return 'controls'
}

/** @param {unknown} value @returns {value is string} */
export function validRole(value) {
  return (
    typeof value === 'string' &&
    !!value.trim() &&
    value.length <= teamLimits.role &&
    !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value)
  )
}

/** @param {unknown} value @returns {value is string} */
export const validTeamName = (value) => validName(value) && value.trim() === value

// Only assignment content belongs here. Provider installation, occupied
// seats and checkout authority must be resolved against current local state.
/**
 * @param {{goal:unknown, context?:unknown, members:unknown, minutes:unknown, turns:unknown}} plan
 */
export function teamProblem({ goal, context, members, minutes, turns }) {
  const issue = briefProblem(goal, context)
  if (issue) return issue
  if (!Array.isArray(members) || !validTeamSize(members.length)) return 'size'
  if (!within(minutes, teamLimits.minutes)) return 'minutes'
  if (!within(turns, teamLimits.turns, minimumTurns(members.length))) return 'turns'
  const names = new Set()
  const seats = new Set()
  for (const member of members) {
    if (!validTeamName(member?.name)) return 'name'
    const name = member.name.toLowerCase()
    if (names.has(name)) return 'duplicate'
    if (!validRole(member.role)) return 'role'
    if (!validProvider(member.provider)) return 'provider'
    if (!validSeat(member.seat) || seats.has(member.seat)) return 'seat'
    names.add(name)
    seats.add(member.seat)
  }
}
