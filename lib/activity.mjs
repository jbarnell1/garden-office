import { readEvents } from '../observer/index.mjs'
import { readUpdates } from '../observer/status.mjs'
import { readUsage } from '../observer/usage.mjs'
import { nextSignal } from '../public/core.js'

// Scope live facts to the current checkout. Earlier activity remains useful
// history, but must never inherit a newly checked-out ticket.
function annotate(item, tree) {
  if (!tree.row) return item
  const { id: worktree, label: worktreeLabel } = tree.row
  return {
    ...item,
    worktree,
    worktreeLabel,
    ...(!tree.row.current && { linked: true }),
    ...(item.at < tree.since ? { branchChanged: true } : tree.ticket && { ticket: tree.ticket }),
  }
}

// A busy checkout must not bury another session's request. Reserve the newest
// signal per worker, including its parent's latest state, then fill any space
// with recent history. Never keep a helper at the expense of a parent's end.
export function officeEvents(events, limit = 600) {
  if (events.length <= limit) return events
  const latest = new Map()
  for (const event of events) {
    const id = event.agent || event.session
    latest.set(id, nextSignal(latest.get(id), event))
  }
  const selected = new Set()
  for (let i = events.length - 1; i >= 0 && selected.size < limit; i--) {
    const event = events[i]
    if (latest.get(event.agent || event.session) !== event) continue
    const parent = event.agent && latest.get(event.session)
    if (parent) selected.add(parent)
    if (selected.size < limit) selected.add(event)
  }
  for (let i = events.length - 1; i >= 0 && selected.size < limit; i--) selected.add(events[i])
  return events.filter((event) => selected.has(event))
}

// Each hook already salts the session, child and tool IDs with its project.
// Keep the real IDs for review and terminal selection. Never combine by seat.
export async function readActivity(connections, { targets = false, usage = false } = {}) {
  const sources = (await connections.sources()).map((tree) => ({ ...tree }))
  const events = []
  const notes = []
  const metrics = {}
  let currentEvents,
    unavailable = false
  async function read(tree) {
    if (!tree.path) return
    try {
      const local = await readEvents(tree.path, { targets })
      if (tree === sources[0]) currentEvents = local
      const scoped = local.map((item) => annotate(item, tree))
      events.push(...scoped)
      if (usage && !targets) {
        const samples = await readUsage(tree.path, scoped, tree.since).catch(() => ({}))
        Object.assign(metrics, samples)
      }
    } catch (error) {
      if (tree === sources[0]) throw error
      tree.row = { ...tree.row, missing: true }
      return
    }
    if (targets) return
    try {
      const updates = await readUpdates(tree.path)
      notes.push(...updates.map((item) => annotate(item, tree)))
    } catch {
      unavailable = true
    }
  }
  for (let i = 0; i < sources.length; i += 4) await Promise.all(sources.slice(i, i + 4).map(read))
  // Keep same-timestamp hooks in their arrival order within a checkout.
  // Limit the combined snapshot to the same budget as an individual office.
  const order = (a, b) => a.at - b.at || (a.worktree ?? '').localeCompare(b.worktree ?? '')
  events.sort(order)
  // The private terminal lookup needs every retained transfer of ownership,
  // including transfers superseded by an event that revoked the binding.
  const visible = targets ? events : officeEvents(events)
  if (visible.length !== events.length) {
    const active = new Set(visible.filter((e) => !e.agent).map((e) => e.session))
    for (const id of Object.keys(metrics)) if (!active.has(id)) delete metrics[id]
  }
  return {
    currentEvents,
    events: visible,
    ...(Object.keys(metrics).length && { metrics }),
    notes: unavailable ? null : notes.sort(order).slice(-120),
    // An added folder is another project. Keep it out of the Git registry.
    ...(sources[0].row && { worktrees: sources.filter((s) => !s.row?.workspace).map((s) => s.row) }),
    ...(sources.some((s) => s.row?.workspace) && {
      folders: sources.filter((s) => s.row?.workspace).map(({ row }) => ({ id: row.id, label: row.label, missing: !!row.missing })),
    }),
  }
}
