import { nextSignal } from '../public/core.js'

// A busy checkout must not bury another session's request. Reserve the newest
// signal per worker, including its parent's latest state and anyone still
// waiting for an answer first of all, then fill any space
// with recent history. Never keep a helper at the expense of a parent's end.
export function officeEvents(events, limit = 600) {
  if (events.length <= limit) return events
  const latest = new Map()
  for (const event of events) {
    const id = event.agent || event.session
    latest.set(id, nextSignal(latest.get(id), event))
  }
  const selected = new Set()
  const reserve = (wanted) => {
    for (let i = events.length - 1; i >= 0 && selected.size < limit; i--) {
      const event = events[i]
      if (latest.get(event.agent || event.session) !== event || !wanted(event)) continue
      const parent = event.agent && latest.get(event.session)
      if (parent) selected.add(parent)
      if (selected.size < limit) selected.add(event)
    }
  }
  reserve((event) => event.type === 'waiting' && !event.handled)
  reserve(() => true)
  for (let i = events.length - 1; i >= 0 && selected.size < limit; i--) selected.add(events[i])
  return events.filter((event) => selected.has(event))
}
