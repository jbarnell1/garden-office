import { isOpaque } from '../observer/events.mjs'
import { validProvider, validSeat } from '../public/contracts-conversation.js'
import { practiceRole } from '../public/contracts-practice.js'
import { validTeamSize } from '../public/contracts-team.js'
import { token } from './conversation-state.mjs'
import { conversationLocation } from './conversations.mjs'
import { residentFields as only, residentRecord, residentTime } from './resident-store.mjs'

const reviews = ['none', 'requested', 'returned', 'earlier', 'parallel', 'incomplete']

// Keep only typed observations. Even a desk name or custom role can contain
// private text. The saved revision is solely for replacing the record.
function valid(state, project) {
  if (
    !only(state, ['project', 'folder', 'version', 'summary']) ||
    state.project !== project ||
    !isOpaque(state.folder) ||
    !isOpaque(state.version)
  )
    return false
  const s = state.summary
  if (s === null) return true
  if (
    !only(s, ['at', 'members', 'review', 'leadReplied', 'incomplete']) ||
    !residentTime(s.at) ||
    !reviews.includes(s.review) ||
    typeof s.incomplete !== 'boolean' ||
    typeof s.leadReplied !== 'boolean' ||
    (!s.leadReplied && !s.incomplete) ||
    !Array.isArray(s.members) ||
    !validTeamSize(s.members.length)
  )
    return false
  const seats = new Set()
  for (const [index, m] of s.members.entries()) {
    if (
      !only(m, ['role', 'provider', 'seat', 'returned']) ||
      typeof m.role !== 'string' ||
      m.role !== practiceRole(m, index, s.members.length) ||
      !validProvider(m.provider) ||
      !validSeat(m.seat) ||
      seats.has(m.seat) ||
      typeof m.returned !== 'boolean'
    )
      return false
    seats.add(m.seat)
  }
  return (
    s.members[0].returned === s.leadReplied &&
    (s.members.length > 1 || s.review === 'none') &&
    (!['returned', 'earlier', 'parallel'].includes(s.review) || s.members.at(-1).returned)
  )
}

export function teamRecovery({ root, project, home }) {
  const { transaction } = residentRecord(project, home, 'team-summary.json', valid)
  const identity = async () => (await conversationLocation({ path: root }))?.folder
  const original = identity().catch(() => undefined)
  async function access(change) {
    return transaction(async (state, save) => {
      const folder = await original
      if (!folder || folder !== (await identity()) || (state && state.folder !== folder)) throw RangeError()
      if (!change) {
        const version = state?.version
        return { version, ...(state?.summary && { recovery: { ...state.summary, version } }) }
      }
      if (state?.version !== change.version) throw RangeError()
      const version = token()
      await save({ project, folder, version, summary: change.summary })
      return version
    })
  }
  const forget = (version) => access({ version, summary: null })
  async function begin(plan, expected) {
    const members = plan.members.map(({ provider, seat, role }, index) => ({
      provider,
      seat,
      role: practiceRole({ role }, index, plan.members.length),
      returned: false,
    }))
    const summary = { at: Date.now(), members, review: 'none', leadReplied: false, incomplete: true }
    let version = await access({ version: expected, summary })
    let pending = Promise.resolve()
    let failed = false
    let closed = false
    function finish() {
      closed = true
      return pending
    }
    return {
      // Never let a slow write reorder evidence or overwrite another run.
      // A missed observation leaves the last verified facts, not a retry.
      record({ returned, review, leadReplied, incomplete }) {
        if (closed || failed) return
        const next = {
          at: Date.now(),
          review,
          leadReplied,
          incomplete: incomplete || !leadReplied,
          members: members.map((m, index) => ({ ...m, returned: returned.has(index) })),
        }
        pending = pending
          .then(async () => {
            if (!failed) version = await access({ version, summary: next })
          })
          .catch(() => {
            failed = true
          })
      },
      get failed() {
        return failed
      },
      finish,
      async clear() {
        await finish()
        await forget(version)
      },
    }
  }
  return { read: () => access(), begin, forget }
}
