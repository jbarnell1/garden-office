import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isOpaque, fromDisk } from './events.mjs'
import { RETAIN, maxSegment } from './record.mjs'
import { askers } from './reminders.mjs'

// The viewer reads recent activity. A request can be older than that and still
// have nobody's answer, so look for the last thing each worker said in the
// segments behind it. Those rarely change, so what they say is remembered.
const known = new Map()
const remembered = 64

const speaker = (event) => event.agent || event.session
const later = (map, key, at) => map.set(key, Math.max(at, map.get(key) ?? 0))

async function closing(path) {
  const info = await lstat(path).catch(() => undefined)
  if (!info?.isFile() || info.nlink !== 1 || info.size > maxSegment * 2) return
  const stamp = info.size + ':' + info.mtimeMs
  const prior = known.get(path)
  known.delete(path)
  if (prior?.stamp === stamp) {
    known.set(path, prior)
    return prior
  }
  const said = { stamp, last: new Map(), rests: new Map(), reminded: new Map(), cancelled: new Set(), handled: new Set(), turns: new WeakMap() }
  for (const line of (await readFile(path, 'utf8').catch(() => '')).split('\n')) {
    if (!line || line.length > 512) continue
    try {
      const record = JSON.parse(line)
      const event = fromDisk(record)
      const turn = event && isOpaque(record.turn) ? event.session + record.turn : undefined
      if (event?.type === 'interrupt' && turn) said.cancelled.add(turn)
      if (event?.type === 'handled') said.handled.add(event.settles)
      // A task change or a model switch answers nothing.
      if (!event || event.task || ['interrupt', 'model', 'handled'].includes(event.type)) continue
      if (!event.agent && ['idle', 'end'].includes(event.type)) later(said.rests, event.session, event.at)
      if (event.reminder) {
        later(said.reminded, event.session, event.at)
        if (askers(said.last, event.session).length) continue
      }
      if (said.last.get(speaker(event))?.at > event.at) continue
      if (turn) said.turns.set(event, turn)
      said.last.set(speaker(event), event)
    } catch {
      // A torn record says nothing.
    }
  }
  known.set(path, said)
  while (known.size > remembered) known.delete(known.keys().next().value)
  return said
}

/**
 * Requests from before the recent activity that nobody has followed up, with
 * whoever a helper belongs to. Each carries its private turn, if it had one.
 * Requests somebody marked as settled are added to `handled` and stay behind.
 */
export async function openRequests(dir, files, recent, now, handled = new Set()) {
  const last = new Map(), rests = new Map(), reminded = new Map(), cancelled = new Set(), turns = new Map()
  for (const event of recent) {
    if (event.task || ['interrupt', 'model'].includes(event.type)) continue
    if (!event.agent && ['idle', 'end'].includes(event.type)) later(rests, event.session, event.at)
    if (event.reminder) later(reminded, event.session, event.at)
    last.set(speaker(event), event)
  }
  const open = []
  // Newest first, so the first word found from anybody is their latest.
  for (const file of files) {
    const said = await closing(join(dir, file))
    if (!said) continue
    for (const [session, at] of said.rests) later(rests, session, at)
    for (const [session, at] of said.reminded) later(reminded, session, at)
    for (const turn of said.cancelled) cancelled.add(turn)
    for (const id of said.handled) handled.add(id)
    for (const [id, event] of said.last) {
      if (last.has(id) || event.at > now || event.at < now - RETAIN) continue
      last.set(id, event)
      const turn = said.turns.get(event)
      if (turn) turns.set(event, turn)
      if (event.type === 'waiting') open.push(event)
    }
  }
  const found = new Set(), sure = new Set()
  for (const event of open) {
    if (handled.has(event.id) || cancelled.has(turns.get(event))) continue
    // Stopping a lead stops its helpers without a word from any of them, so a
    // turn that ended settles their requests unless the host repeated one.
    const confirmed = reminded.get(event.session) > event.at
    if (event.agent && !confirmed && rests.get(event.session) > event.at) continue
    if (event.agent && confirmed) sure.add(event)
    const lead = event.agent && last.get(event.session)
    if (lead) found.add(lead)
    found.add(event)
  }
  // Nobody downstream may change what is remembered here.
  return [...found].map((event) => ({
    event: { ...event, ...(sure.has(event) && { confirmed: true }) },
    turn: turns.get(event),
  }))
}
