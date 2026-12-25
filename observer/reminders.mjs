// Claude Code says twice that somebody needs approval: once when they ask, for
// whoever asked, and again a few seconds later for the session as a whole. The
// second is a reminder, not another request. It does prove the first is still
// open, which matters for a helper: its lead can finish a turn, or several,
// while the helper goes on waiting.

const permission = (event) => event?.type === 'waiting' && event.request === 'permission'

/** Whoever in this session has asked for approval and not been heard from since. */
export const askers = (last, session) =>
  [...last.values()].filter((event) => event.session === session && permission(event))

/**
 * Fold each reminder into the requests it repeats, oldest signal first. One
 * with nothing to repeat stands as the lead's own request.
 */
export function foldReminders(events) {
  const sessions = new Map()
  return events.filter((event) => {
    if (event.task) return true
    let last = sessions.get(event.session)
    if (!last) sessions.set(event.session, (last = new Map()))
    if (event.reminder) {
      const open = askers(last, event.session)
      for (const request of open) request.confirmed = true
      if (open.length) return false
    }
    if (!event.agent && event.type === 'end') last.clear()
    last.set(event.agent || event.session, event)
    return true
  })
}
