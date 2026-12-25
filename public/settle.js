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
