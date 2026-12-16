import { isOpaque } from '../observer/events.mjs'
import { token, checkedText } from './conversation-state.mjs'
import { validSeat, validName } from './conversation-history.mjs'
import { teamInstruction } from './team-messages.mjs'
import { assignment } from './team-run.mjs'

const actions = {
  preview: ['goal', 'context', 'members', 'turns', 'minutes'],
  start: ['confirm', 'trusted'],
  status: [],
  pause: ['id'],
  resume: ['id'],
  stop: ['id'],
  dismiss: ['id'],
}
const changed = { status: 'changed' }
const busy = { status: 'busy' }
const exact = (object, keys) =>
  object &&
  typeof object === 'object' &&
  !Array.isArray(object) &&
  Object.keys(object).every((k) => keys.includes(k))

export function teamPlan({ goal, context = '', members, turns, minutes }) {
  if (
    !Array.isArray(members) ||
    members.length < 1 ||
    members.length > 12 ||
    !Number.isInteger(turns) ||
    turns < (members.length === 1 ? 1 : members.length + 1) ||
    turns > 100 ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 480
  )
    throw RangeError()
  checkedText(goal, 3000)
  if (context !== '') checkedText(context, 3000)
  const names = new Set(),
    seats = new Set()
  const people = members.map((item) => {
    if (!exact(item, ['name', 'role', 'tree', 'provider', 'seat'])) throw RangeError()
    const { name, role, tree, provider, seat } = item
    if (
      !validName(name) ||
      name.trim() !== name ||
      !validSeat(seat) ||
      names.has(name.toLowerCase()) ||
      seats.has(seat) ||
      !['codex', 'claude'].includes(provider) ||
      (tree !== null && !isOpaque(tree)) ||
      /[\p{Cc}\p{Cf}]/u.test(checkedText(role, 100))
    )
      throw RangeError()
    names.add(name.toLowerCase())
    seats.add(seat)
    return { name, role, tree, provider, seat }
  })
  teamInstruction({ goal, context, members: people, nonce: token(), worker: 0, inbox: [] })
  return { goal, context, members: people, turns, minutes }
}

// One private project, one reviewed assignment at a time. Drafts and
// executable identities are never persisted or accepted from the client.
export function teams(chats, clock) {
  let draft,
    active,
    generation = 0
  const summary = () => ({ status: 'ok', ...(active && { team: active.snapshot() }) })
  const invalidate = () => {
    generation++
    draft = undefined
  }
  async function preview(body, signal) {
    if (active) return busy
    invalidate()
    const ticket = generation
    const plan = teamPlan(body)
    if (chats.count() + plan.members.length > 24) return busy
    const grants = [],
      locations = []
    for (const person of plan.members) {
      const result = await chats.prepareMember(person, signal)
      if (signal.aborted || generation !== ticket) return changed
      if (!result.grant) return result
      grants.push(result.grant)
      locations.push(result.location)
    }
    draft = { confirm: token(), expires: Date.now() + 120000, plan, grants }
    return { status: 'ok', confirm: draft.confirm, locations }
  }
  async function request(body, signal = new AbortController().signal) {
    if (
      !body ||
      typeof body.action !== 'string' ||
      !Object.hasOwn(actions, body.action) ||
      !exact(body, ['action', ...actions[body.action]])
    )
      throw RangeError()
    if (signal.aborted) return changed
    const { action } = body
    if (action === 'preview') return preview(body, signal)
    if (action === 'status') return summary()
    if (action === 'start') {
      if (active) return busy
      const approved = draft
      invalidate()
      if (
        !approved ||
        approved.expires < Date.now() ||
        approved.confirm !== body.confirm ||
        body.trusted !== true
      )
        return { status: 'expired' }
      if (chats.count() + approved.plan.members.length > 24) return busy
      // Record ownership synchronously. A dropped response can be resolved
      // from status without resubmitting a launch or initial message.
      active = assignment(approved, chats, clock)
      return summary()
    }
    if (!active || body.id !== active.id) return changed
    if (action === 'dismiss') {
      if (!active.snapshot().finished) return busy
      active = undefined
    } else active[action]()
    return summary()
  }
  return {
    request,
    suspend() {
      invalidate()
      active?.pause()
    },
    close() {
      invalidate()
      active?.stop()
      active = undefined
    },
  }
}
