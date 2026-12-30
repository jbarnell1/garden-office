import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isOpaque, fromDisk } from './events.mjs'
import { projectKey, observerDirectory } from './project.mjs'
import { segments, RETAIN, maxSegment } from './record.mjs'
import { officeEvents } from './budget.mjs'
import { openRequests } from './open-requests.mjs'
import { foldReminders } from './reminders.mjs'
export { recordHook } from './record.mjs'
export { hookConfig } from './handlers.mjs'

const limit = 600
// A crowd of helpers can fill the limit in two minutes. Look back this far
// anyway, so that whoever asked before they started is still found.
const lookBack = 600_000

// Project the current session model onto the last ordinary signal without
// changing the model reported at the time of that action. A switch alone
// cannot create a worker, answer a question or advance an activity clock.
function projectSignals(records, turns) {
  const active = new Map()
  const last = new Map()
  const seen = new Set()
  const cancelled = new Set()
  const events = []
  for (const row of records) {
    if (row.type === 'model') {
      active.set(row.session, row.model)
      continue
    }
    if (row.host === 'claude' && !row.agent) {
      const turn = turns.get(row)
      // A new prompt may already be active while Interrupt is running.
      // Missing or ambiguous evidence cannot dismiss an existing request.
      // Late hooks for the cancelled prompt cannot raise it a second time.
      if (turn && cancelled.has(turn)) continue
      if (row.type === 'interrupt') {
        if (!turn || !seen.has(turn)) continue
        cancelled.add(turn)
        const previous = last.get(row.session)
        if (!previous || turns.get(previous) !== turn) continue
        row.type = 'idle'
        row.interrupted = true
      } else if (turn) seen.add(turn)
      if (row.model) active.delete(row.session)
      last.set(row.session, row)
    }
    events.push(row)
  }
  for (const [session, model] of active) {
    const row = last.get(session)
    if (row) row.sessionModel = model
  }
  return events
}

export async function readEvents(projectPath, { targets = false, prune = true } = {}) {
  const dir = await observerDirectory(await projectKey(projectPath), 'events')
  if (!dir) return []
  const now = Date.now()
  const files = await segments(dir, now, false, prune)
  const found = new Map()
  // Keep prompt fingerprints private, including for terminal, doctor and
  // campus reads. Neither the viewer nor callers need them after matching.
  const turns = new WeakMap()
  const metadata = (event) => event?.type === 'model' || event?.type === 'interrupt'
  const handled = new Set()
  let markers = 0
  let gap = false
  let oldest = now
  let read = 0
  for (const file of files.reverse()) {
    read++
    // Newest segment first, oldest line first within each segment. A torn
    // record could revoke any earlier binding here. Keep those claims for
    // conflict detection, but never authorize focus from them. Recompute
    // from scratch on each read so a concurrent append can finish normally.
    const newerGap = gap
    const bindings = []
    function damaged() {
      if (!targets) return
      gap = true
      for (const event of bindings) event.returnUncertain = true
      bindings.length = 0
    }
    const path = join(dir, file)
    const info = await lstat(path).catch(() => undefined)
    const safe = info?.isFile() && info.nlink === 1 && info.size <= maxSegment * 2
    const data = safe && (await readFile(path, 'utf8').catch(() => ''))
    if (!data) {
      damaged()
      continue
    }
    for (const line of data.split('\n')) {
      if (!line) continue
      if (line.length > 512) {
        damaged()
        continue
      }
      try {
        const record = JSON.parse(line)
        const event = fromDisk(record)
        if (!event || event.at > now) {
          damaged()
          continue
        }
        if (event.at < now - RETAIN) continue
        if (event.type === 'handled') {
          handled.add(event.settles)
          continue
        }
        oldest = Math.min(oldest, event.at)
        if (targets && !event.agent && event.type !== 'model' && (isOpaque(record.returnTarget) || isOpaque(record.pane))) {
          if (isOpaque(record.pane)) event.pane = record.pane
          if (isOpaque(record.returnTarget)) event.returnTarget = record.returnTarget
          if (record.windowReturn === true) event.windowReturn = true
          if (newerGap) event.returnUncertain = true
          else bindings.push(event)
        }
        const prior = found.get(event.id)
        if (prior && prior.at <= event.at) continue
        if (metadata(prior)) markers--
        if (metadata(event)) markers++
        if (
          event.host === 'claude' &&
          !event.agent &&
          !['start', 'idle', 'error', 'end', 'model'].includes(event.type) &&
          isOpaque(record.turn)
        )
          turns.set(event, event.session + record.turn)
        found.set(event.id, event)
      } catch {
        damaged()
      }
    }
    if (found.size - markers >= limit && (targets || oldest <= now - lookBack)) break
  }
  // Returning to a window has its own rules, and never needs an old request.
  if (!targets)
    for (const { event, turn } of await openRequests(dir, files.slice(read), found.values(), now, handled)) {
      if (found.has(event.id)) continue
      if (turn && event.host === 'claude' && !event.agent) turns.set(event, turn)
      found.set(event.id, event)
    }
  if (!targets)
    for (const event of found.values())
      if (event.type === 'waiting' && handled.has(event.id)) event.handled = true
  const records = [...found.values()].sort((a, b) => a.at - b.at)
  const events = markers ? projectSignals(records, turns) : records
  // Returning to a window depends on an unbroken run of the latest signals.
  return targets ? events.slice(-limit) : officeEvents(foldReminders(events), limit)
}

export async function clearEvents(projectPath) {
  const dir = await observerDirectory(await projectKey(projectPath), 'events')
  const { clearUsage } = await import('./usage.mjs')
  await Promise.all([dir && segments(dir, Date.now(), true), clearUsage(projectPath)])
}
