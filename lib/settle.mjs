import { readEvents } from '../observer/index.mjs'
import { farewellMark, handledMark, isOpaque } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { append } from '../observer/record.mjs'
import { currentSignal, observe } from '../public/core.js'

const most = 50

/**
 * Take somebody's word that a request the office only watches is settled. The
 * mark goes in the log the request came from, so every office that reads that
 * log agrees. It answers nothing, and the session's next request is a new one.
 */
export async function settleRequests(connections, ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > most || !ids.every(isOpaque))
    throw new RangeError('Invalid requests')
  const wanted = new Set(ids)
  let settled = 0
  for (const { path } of await connections.sources()) {
    if (!path || !wanted.size) continue
    for (const person of observe(await readEvents(path, { prune: false }).catch(() => []))) {
      const event = currentSignal(person)
      // Something may have happened since the page was drawn.
      if (person.type !== 'waiting' || !wanted.delete(event.id)) continue
      await append(await projectKey(path), handledMark(event), Date.now())
      settled++
    }
  }
  return settled
}

/**
 * Free the desk of a quiet session the office only watches. The mark reads
 * like the end some terminals never report. It stops nothing, and the next
 * thing that session does brings its person back.
 */
export async function sendHome(connections, session) {
  if (!isOpaque(session)) throw new RangeError('Invalid session')
  for (const { path } of await connections.sources()) {
    if (!path) continue
    const people = observe(await readEvents(path, { prune: false }).catch(() => []))
    const person = people.find((p) => p.id === session && !p.parent)
    if (!person) continue
    if (!['idle', 'stale'].includes(person.type)) return false
    await append(await projectKey(path), farewellMark({ session, host: person.host }), Date.now())
    return true
  }
  return false
}
