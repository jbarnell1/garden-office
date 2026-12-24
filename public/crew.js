import { isActive } from './architect.js'

// A subagent works for its lead, so it never takes a desk. The lead carries a
// count and speaks for anyone who needs a person. A teammate can be messaged
// directly and keeps a desk. Only a host's explicit parent makes this link.

/** @typedef {{ id: string, type: string, at: number, parent?: string, teammate?: boolean, host?: string, history?: any[], crew?: Crew, own?: { type: string, at: number } }} Person */
/** @typedef {{ count: number, asking?: { count: number, request?: string }, doing: Array<[string, number]> }} Crew */

/** @param {Person | undefined} p */
export const isSubagent = (p) => !!p?.parent && !p.teammate

/** What the lead itself last reported, whatever its helpers are doing. */
export const ownSignal = (p) => p?.own ?? p

// The host log is bounded. A busy group can push out the last signal of the
// lead it belongs to. A helper still at work proves that session is there.
export function withLeads(events) {
  const heard = new Set()
  const latest = new Map()
  for (const e of events) {
    if (e.agent) latest.set(e.agent, e)
    else heard.add(e.session)
  }
  const busy = new Set([...latest.values()].filter((e) => e.type !== 'end' && !e.teammate).map((e) => e.session))
  const leads = new Map()
  for (const e of events) {
    if (!e.agent || heard.has(e.session) || leads.has(e.session) || !busy.has(e.session)) continue
    const { id, session, host, at, seat, worktree, worktreeLabel, linked, ticket } = e
    leads.set(session, {
      id: id + ':lead',
      session,
      host,
      at,
      type: 'working',
      ...(seat && { seat }),
      ...(worktree && { worktree, worktreeLabel }),
      ...(linked && { linked }),
      ...(ticket && { ticket }),
    })
  }
  return leads.size ? [...leads.values(), ...events].sort((a, b) => a.at - b.at) : events
}

/** @param {Person[]} rows */
export function gatherCrews(rows, now = Date.now()) {
  const crews = new Map()
  for (const p of rows) {
    if (!isSubagent(p) || !isActive(p, now)) continue
    if (!crews.has(p.parent)) crews.set(p.parent, [])
    crews.get(p.parent).push(p)
  }
  for (const lead of rows) {
    const crew = crews.get(lead.id)?.filter((p) => !p.host || p.host === lead.host)
    if (!crew?.length || isSubagent(lead) || lead.type === 'end') continue
    const newest = (list) => list.reduce((a, b) => (b.at > a.at ? b : a))
    const asking = crew.filter((p) => p.type === 'waiting')
    const tally = new Map()
    for (const p of crew) if (p.type !== 'waiting') tally.set(p.type, (tally.get(p.type) ?? 0) + 1)
    lead.crew = {
      count: crew.length,
      ...(asking.length && {
        asking: { count: asking.length, request: newest(asking).history?.at(-1)?.request },
      }),
      doing: [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    }
    // A lead waiting on its helpers can be silent for a long time.
    const type = asking.length ? 'waiting' : lead.type === 'stale' ? 'working' : lead.type
    if (type === lead.type) continue
    lead.own = { type: lead.type, at: lead.at }
    lead.type = type
    lead.at = newest(asking.length ? asking : crew).at
  }
  return rows
}

/** @param {Crew | undefined} crew */
export const crewCount = (crew) => (crew ? crew.count + (crew.count === 1 ? ' helper' : ' helpers') : '')

/** Why the lead is asking, when it is asking for a helper. */
export function crewRequest(p) {
  if (!p?.crew?.asking || !p.own) return ''
  return p.crew.asking.request === 'permission' ? 'Helper needs approval' : 'Helper has a question'
}

/** @param {Crew | undefined} crew @param {Record<string, string>} words */
export function crewDetail(crew, words) {
  if (!crew) return ''
  const { asking, doing } = crew
  const parts = doing.slice(0, 3).map(([type, n]) => n + ' ' + (words[type] ?? 'working').toLowerCase())
  if (asking) parts.unshift(asking.count + (asking.count === 1 ? ' needs you' : ' need you'))
  return parts.join(' · ')
}
