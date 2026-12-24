import { relative } from 'node:path'
import { threadId } from '../public/codex-link.js'
import { conversationLimits, conversationProblem, hosts } from '../public/contracts-conversation.js'
import { absolute } from './conversation-binary.mjs'
import { claimedElsewhere } from './conversation-writers.mjs'
import { conversationKey } from './conversation-history.mjs'
import { token } from './conversation-state.mjs'

// Only the explicit title is displayable. Never fall back to a prompt, path,
// model preview, native ID or transcript. Reject ambiguous native records.
export function nativeRows(provider, rows, source, owner) {
  if (!Array.isArray(rows)) throw Error('History unavailable')
  const codex = provider === 'codex'
  const unique = new Map()
  for (const row of rows) {
    const hostId = codex ? row?.id : row?.sessionId
    if (!threadId(hostId)) continue
    if (unique.has(hostId)) {
      unique.set(hostId, null)
      continue
    }
    unique.set(hostId, null)
    if (!absolute(row.cwd) || relative(source.cwd, row.cwd)) continue
    if (codex && (row.ephemeral !== false || !['cli', 'vscode'].includes(row.source))) continue
    const value = codex ? row.name : row.title
    const at = codex ? row.updatedAt * 1000 : Date.parse(row.updatedAt)
    const link = { provider, folder: source.folder, hostId }
    unique.set(hostId, {
      link,
      key: conversationKey(link),
      at: Number.isSafeInteger(at) && at > 0 && at <= 8640000000000000 ? at : 0,
      title:
        (typeof value === 'string' &&
          value
            .replace(/[\p{Cc}\p{Bidi_Control}]/gu, ' ')
            .trim()
            .slice(0, 100)) ||
        hosts[provider] + ' conversation',
      readOnly:
        (codex && !['idle', 'notLoaded'].includes(row.status?.type)) ||
        claimedElsewhere(provider, hostId, owner),
    })
  }
  return [...unique.values()].filter(Boolean).sort((a, b) => b.at - a.at)
}

// Review is short-lived, specific to this executable and physical checkout.
// Saving a link cannot launch a client. Opening it requires a new confirmation
// and a fresh list inside the actual adapter before session/load or resume.
// Each provider and folder has its own review, so one workspace can be checked
// together without a confirmation for one folder covering another.
const maxReviews = 66
export function nativeHistory({ history, resolveSource, find, open, binary }) {
  const reviews = new Map()
  const changed = { status: 'changed' }
  return async (body, signal) => {
    const { provider, tree } = body
    if (!['codex', 'copilot'].includes(provider)) throw RangeError()
    const source = await resolveSource(tree)
    if (!source || signal.aborted) return changed
    const { folder, cwd } = source
    const slot = provider + ':' + folder
    const plan = reviews.get(slot)
    if (body.action === 'previewHistory') {
      const exe = await find(provider, source.paths, binary)
      if (!exe) return { status: 'missing' }
      const confirm = token()
      for (const [key, row] of reviews) if (Date.now() >= row.expires) reviews.delete(key)
      if (!reviews.has(slot) && reviews.size >= maxReviews) reviews.delete(reviews.keys().next().value)
      reviews.set(slot, {
        folder,
        provider,
        confirm,
        stamp: exe.stamp,
        expires: Date.now() + conversationLimits.previewMs,
      })
      return { status: 'ok', confirm, binary: exe.file, cwd }
    }
    if (!plan || provider !== plan.provider || folder !== plan.folder || Date.now() >= plan.expires)
      return changed
    if (body.action === 'rememberNative') {
      const item = plan.items?.get(body.id)
      if (!item) return changed
      const { name, seat, topic = '' } = body
      const card = { ...item, name, seat, topic, model: '', imported: true, at: Date.now() }
      if (conversationProblem({ ...card, remember: true })) throw RangeError()
      plan.items.delete(body.id)
      if (!(await history.addLink(card))) return changed
      return { status: 'ok', id: conversationKey(card) }
    }
    if (!plan.confirm || body.confirm !== plan.confirm || body.trusted !== true) return changed
    delete plan.confirm
    const exe = await find(provider, source.paths, binary)
    if (!exe || exe.stamp !== plan.stamp || signal.aborted || reviews.get(slot) !== plan) return changed
    const records = await open(provider, {
      binary: exe.file,
      stamp: exe.stamp,
      cwd,
      signal,
      listOnly: true,
      emit: () => {},
    })
    const saved = new Set((await history.list()).map((c) => c.id))
    if (reviews.get(slot) !== plan || signal.aborted || (await resolveSource(tree))?.folder !== folder) return changed
    plan.items = new Map()
    plan.expires = Date.now() + conversationLimits.listMs
    const rows = []
    for (const { link, key, ...row } of nativeRows(provider, records, source).slice(0, 100)) {
      if (saved.has(key)) continue
      const id = token()
      plan.items.set(id, link)
      rows.push({ id, ...row })
    }
    return { status: 'ok', rows }
  }
}
