import { threadId } from '../public/codex-link.js'
import { digest, sessionKey } from '../observer/events.mjs'
import { conversationKey } from './conversation-history.mjs'
import { conversationProblem } from '../public/contracts-conversation.js'

// Across office visits served by this process, keep a single writer until
// the native handle actually stops. Other apps still require a fresh check.
const writers = new Map()
export function claimClaude(chat, hostId) {
  if (chat.provider !== 'claude' || !hostId) return true
  if (writers.has(hostId) && writers.get(hostId) !== chat.id) return false
  writers.set(hostId, chat.id)
  return true
}
export function releaseClaude(chat) {
  if (writers.get(chat.hostId) === chat.id) writers.delete(chat.hostId)
}

const changed = { status: 'changed' }
export function claudeResume({ discover, history, resolveSource }) {
  async function lookup(source, signal, hostId, owner) {
    const rows = await discover(source.cwd, { hostId })
    if (signal.aborted || (await resolveSource(source.tree))?.folder !== source.folder) return
    return rows.map(({ hostId, at, title, stamp, readOnly }) => {
      const link = { provider: 'claude', folder: source.folder, hostId }
      const key = conversationKey(link)
      return {
        link,
        key,
        stamp,
        summary: {
          id: digest(key, stamp),
          at,
          title,
          readOnly: readOnly || (writers.has(hostId) && writers.get(hostId) !== owner?.id),
        },
      }
    })
  }
  async function check(source, card, signal, stamp, owner) {
    const row = (await lookup(source, signal, card.hostId, owner))?.find(
      (item) => item.key === conversationKey(card),
    )
    if (!row || (stamp !== undefined && row.stamp !== stamp)) return changed
    if (row.summary.readOnly) return { status: 'externalBusy' }
    return { status: 'ok', stamp: row.stamp }
  }
  async function request(body, signal) {
    const source = await resolveSource(body.tree)
    if (!source) return changed
    const rows = await lookup(source, signal)
    if (!rows || signal.aborted) return changed
    if (body.action === 'claudeHistory') {
      const saved = new Set((await history.list()).map((card) => card.id))
      return { status: 'ok', rows: rows.filter((r) => !saved.has(r.key)).map((r) => r.summary) }
    }
    const row = rows.find((r) => r.summary.id === body.id)
    if (!row) return changed
    const { name, seat, topic = '' } = body
    const card = { ...row.link, name, seat, topic, model: '', imported: true, at: Date.now() }
    if (conversationProblem({ ...card, remember: true })) throw RangeError()
    if (!(await history.addLink(card))) return changed
    return { status: 'ok', id: row.key }
  }
  async function observed(source, session, signal) {
    const rows = await lookup(source, signal)
    const matches = rows?.filter(
      ({ link }) => threadId(link.hostId) && sessionKey(source.project, 'claude', link.hostId) === session,
    )
    if (matches?.length !== 1) return { status: 'resumeFailed' }
    const [{ link, stamp, summary }] = matches
    if (summary.readOnly) return { status: 'externalBusy' }
    const result = await check(source, link, signal, stamp)
    return { ...result, hostId: link.hostId }
  }
  return { check, request, observed }
}
