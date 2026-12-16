import { readEvents } from '../observer/index.mjs'
import { observe } from '../public/core.js'

// Manual, one-shot observation of an already visited root. Do not start a
// reader, run Git, request return targets, or prune another project's log.
export async function readOfficeCounts(path) {
  const events = await readEvents(path, { prune: false })
  const at = Date.now()
  const workers = observe(events, at)
  let working = 0,
    waiting = 0
  for (const person of workers) {
    if (person.type === 'waiting') waiting++
    else if (!['stale', 'end', 'idle', 'error'].includes(person.type)) working++
  }
  return { at, working, waiting }
}
