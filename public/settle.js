import { isSubagent, ownSignal } from './crew.js'
import { currentSignal, pressing } from './core.js'
import { request } from './api.js'

/**
 * Requests at this desk that may have been settled without a word. Only ones
 * in the log can be marked, and only once the room has stopped holding still
 * for them. A newer one, from the person or a helper, is still theirs to ask.
 */
export function unansweredAt(p, people, events, now = Date.now()) {
  if (p.invited) return []
  const logged = new Set(events.flatMap((e) => (e.type === 'waiting' && !e.handled ? [e.id] : [])))
  return [p, ...people.filter((q) => isSubagent(q) && q.parent === p.id)].flatMap((q) => {
    const own = ownSignal(q)
    const id = own.type === 'waiting' && !pressing(own, now) && currentSignal(q)?.id
    return logged.has(id) ? [id] : []
  })
}

/** Resolves to how many were still open. Throws if the office can't say. */
export async function markHandled(ids) {
  const response = await request('api/handled', {
    method: 'POST',
    headers: { 'X-Garden': 'handled', 'Content-Type': 'application/json' },
    body: JSON.stringify(ids),
  })
  if (!response.ok) throw new Error('Could not mark the request.')
  return (await response.json()).settled
}

/** Whether somebody the office only watches is quiet and could be sent home. */
export const goesHome = (p, events) =>
  !p.invited && !p.parent && !p.resident && ['idle', 'stale'].includes(p.type) && events.some((e) => e.session === p.id && !e.agent)

/** Resolves to whether the desk was freed. False if they're busy again. */
export async function sendHome(session) {
  const response = await request('api/farewell', {
    method: 'POST',
    headers: { 'X-Garden': 'farewell', 'Content-Type': 'application/json' },
    body: JSON.stringify(session),
  })
  if (!response.ok) throw new Error('Could not free the desk.')
  return (await response.json()).home
}
