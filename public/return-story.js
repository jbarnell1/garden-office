import { boardSeats, seatKey } from './board.js'
import { isSubagent, ownSignal } from './crew.js'
import { decisionCaption, openDecisions, ownerNote } from './decisions.js'
import { minimumAbsence } from './arrival.js'
import { hosts, nextSignal } from './core.js'
import { stageLabel } from './review-stages.js'
import { resultTable, reviewPair } from './return-table.js'

export { stageLabel }

const hour = 3_600_000
const retention = 12 * hour
const newest = (a, b) => b.at - a.at
const speaker = (event) => event.agent || event.session

// Extract a snapshot, never a reference to a mutable roster, board or journal.
// The evidence ID, session ID and physical desk are three different things.
function rowFor(item, person, office) {
  const seat = person && office?.assigned[person.id]
  const visible = seat && office.occupied.get(seat)?.id === person.id
  return {
    id: item.id,
    ids: [item.id],
    at: item.at,
    worktree: item.worktree,
    worktreeLabel: item.worktreeLabel,
    ticket: item.branchChanged || person?.type === 'stale' ? undefined : item.ticket,
    personId: person?.id,
    parentId: person?.parent,
    seat: seat ?? item.seat,
    level: visible ? Math.floor((seat - 1) / office.capacity) : undefined,
    index: visible ? (seat - 1) % office.capacity : undefined,
    name: person?.name || (item.seat ? 'Desk ' + item.seat : 'Session'),
  }
}

// The viewer can receive records with identical clocks, or a retry of one
// record. Respect the host's order for ties. Retain an ID's first occurrence.
function retained(list, now) {
  const seen = new Set()
  return list
    .filter((row) => row.at > now - retention && row.at <= now)
    .sort((a, b) => a.at - b.at)
    .filter((row) => {
      if (seen.has(row.id)) return false
      seen.add(row.id)
      return true
    })
}

const requestLabels = { permission: 'Needs approval', question: 'Has a question', waiting: 'Needs you' }

function attention({ latest, people, office, offline }) {
  const needs = []
  const check = []
  const asked = new Map()
  for (const event of latest.values()) {
    if (event.type !== 'waiting' || event.handled) continue
    const p = people.get(speaker(event))
    // An explicit parent close also ends its helper's lifetime.
    if (event.agent && (p?.retired || latest.get(event.session)?.type === 'end')) continue
    const stale = !!offline || ownSignal(p)?.type !== 'waiting'
    // A helper has no desk, so its lead asks. One lead asks once.
    const lead = isSubagent(p) ? people.get(p.parent) : undefined
    const kind = event.request || 'waiting'
    const text =
      { permission: 'Permission requested', question: 'Question received' }[kind] || 'Input requested'
    const row = {
      ...rowFor(event, lead ?? p, office),
      source: hosts[event.host],
      label: stale ? 'Check in host' : requestLabels[kind],
      text: lead ? 'For a helper · ' + text : text,
      kind,
      stale,
    }
    const key = lead && lead.id + stale
    const prior = asked.get(key)
    if (prior) {
      const permission = [prior, row].find((r) => r.kind === 'permission') ?? row
      const { id, at } = prior.at > row.at ? prior : row
      const ids = [...prior.ids, ...row.ids]
      Object.assign(prior, permission, { id, at, ids, text: ids.length + ' helpers are asking' })
      continue
    }
    if (key) asked.set(key, row)
    if (stale) check.push(row)
    else needs.push(row)
  }
  const priority = (row) => Number(row.kind === 'permission')
  needs.sort((a, b) => priority(b) - priority(a) || newest(a, b))
  return { needs, check: check.sort(newest) }
}

function stageReports(ctx, owner) {
  const latest = new Map()
  const decisions = new Map()
  for (const note of ctx.notes) {
    if (!stageLabel(note) || note.branchChanged) continue
    latest.set(seatKey(note), note)
    // A reviewer can send a change back from another desk. Link reports only
    // on the same board with a verified ticket, never by parsing note text.
    if (note.ticket && note.kind !== 'checks') decisions.set(seatKey(note, note.ticket), note)
  }
  const stages = new Map()
  const ready = []
  const blocked = []
  const changes = []
  for (const note of latest.values()) {
    if (note.ticket && note.kind !== 'checks' && decisions.get(seatKey(note, note.ticket)) !== note) continue
    const { person, superseded } = owner(note)
    if (superseded) continue
    const label = stageLabel(note)
    const row = {
      ...rowFor(note, person, ctx.office),
      name: 'Desk ' + note.seat,
      source: 'Desk report',
      kind: note.kind,
      label,
      text: note.text && note.text !== label ? label + ' · ' + note.text : label,
    }
    if (note.kind === 'checks' && note.result === 'pass') row.table = resultTable(row)
    if (person && !ctx.offline) stages.set(person.id, row)
    // Reports remain distinct from approvals and from the standup. A visit to
    // the office should never repeat the exact same list as a tour.
    if (note.kind === 'ready') ready.push(row)
    else if (note.kind === 'blocked') blocked.push(row)
    else if (ctx.fresh(note)) changes.push(row)
  }
  return { stages, ready: ready.sort(newest), blocked: blocked.sort(newest), changes }
}

const noteLabels = {
  request: 'Request',
  reply: 'Reply',
  review: 'Review',
  brief: 'Brief',
  deliver: 'Handoff',
  status: 'Update',
}

// Pair only the two directions of an explicit exchange on the same board.
// Keep each pair together when selecting a maximum of three captions.
function conversations(ctx, owner) {
  const threads = new Map()
  for (const note of ctx.notes) {
    if (ownerNote(note) || !Object.hasOwn(noteLabels, note.kind) || note.branchChanged) continue
    const pair = note.to ? [note.seat, note.to].sort((a, b) => a - b).join('/') : note.seat
    const key = seatKey(note, pair)
    const thread = threads.get(key)
    const previous = thread?.rows.at(-1)
    const reply = note.kind === 'reply' || note.kind === 'deliver'
    const rows = []
    if (
      reply &&
      previous?.to === note.seat &&
      previous.ticket === note.ticket &&
      ['request', 'review', 'brief'].includes(previous.kind)
    )
      rows.push(previous)
    if (ctx.fresh(note)) {
      const label = noteLabels[note.kind]
      rows.push({
        ...rowFor(note, owner(note).person, ctx.office),
        name: 'Desk ' + note.seat,
        kind: note.kind,
        source: 'Desk ' + label.toLowerCase(),
        label: label + (note.to ? ' to desk ' + note.to : ''),
        to: note.to,
        text: note.text,
      })
    }
    const newest = rows.at(-1)
    if (newest?.kind === 'deliver') newest.table = resultTable(newest)
    if (rows.length === 2) {
      const table = reviewPair(thread.note, note, owner)
      if (table) for (const row of rows) row.table = table
    }
    threads.set(key, { rows, note, rank: reply ? 4 : note.to ? 3 : 1, at: note.at })
  }
  return [...threads.values()]
}

function helpers(ctx) {
  const groups = new Map()
  for (const event of ctx.latest.values()) {
    if (event.type !== 'end' || !event.agent || event.branchChanged || !ctx.fresh(event)) continue
    if (!groups.has(event.session)) groups.set(event.session, [])
    groups.get(event.session).push(event)
  }
  return Array.from(groups, ([session, items]) => {
    const last = items.sort(newest)[0]
    // The helper may be the first signal on the new checkout. Its finish
    // is still evidence, but an earlier parent cannot lead this visit.
    const parent = ctx.latest.get(session)?.branchChanged ? undefined : ctx.people.get(session)
    const label = items.length === 1 ? 'One helper finished' : items.length + ' helpers finished'
    const row = {
      ...rowFor(last, parent, ctx.office),
      ids: items.map((event) => event.id),
      name: parent?.name || 'Parent session',
      kind: 'end',
      source: hosts[last.host],
      label,
      text: label + ' in this session.',
    }
    return { rows: [row], rank: 2, at: row.at }
  })
}

function selectMoments(ctx, owner, changes, decisions) {
  const visited = new Set()
  const candidates = [
    ...decisions
      .filter((row) => {
        if (!ctx.fresh(row) || !row.personId || visited.has(row.personId)) return false
        visited.add(row.personId)
        return true
      })
      .map((row) => ({ rows: [row], rank: 5, at: row.at })),
    ...conversations(ctx, owner),
    ...helpers(ctx),
    ...changes.map((row) => ({ rows: [row], rank: 3, at: row.at })),
  ]
  candidates.sort((a, b) => b.rank - a.rank || newest(a, b))
  const moments = []
  for (const { rows } of candidates) {
    if (moments.length + rows.length <= 3) moments.push(...rows)
    if (moments.length === 3) break
  }
  return moments
}

export function returnStory({
  events = [],
  sessions = [],
  notes = [],
  office,
  reviewed = {},
  offline = false,
  historyGap = false,
  awaySince,
  quickReturn = false,
  now = Date.now(),
  returnedAt = now,
}) {
  const knownAbsence = awaySince > 0 && awaySince <= now
  const lastReview = reviewed?.at ?? 0
  const reopened = lastReview > now - retention && lastReview > 0 && lastReview <= returnedAt
  const reviewedIds = new Set(reviewed?.ids)
  const history = retained(events, now)
  const reports = retained(notes ?? [], now)
  const people = new Map(sessions.map((p) => [p.id, p]))
  const latest = new Map()
  for (const event of history) {
    const id = speaker(event)
    latest.set(id, nextSignal(latest.get(id), event))
  }
  // A live CLI snapshot may answer or surface a request, but it is never
  // part of the saved journal or an invented standup item.
  for (const person of sessions) {
    const live = person.history?.at(-1)
    if (live?.presence && live.at >= (latest.get(person.id)?.at ?? 0)) latest.set(person.id, live)
  }
  const ctx = {
    latest,
    people,
    office,
    notes: reports,
    offline,
    fresh: (row) => !reviewedIds.has(row.id) && (!knownAbsence || row.at >= awaySince),
  }
  const { resolve: owner } = boardSeats(sessions, history)
  const { stages, ready, blocked, changes } = stageReports(ctx, owner)
  const decisions = openDecisions(reports).flatMap((note) => {
    const { person, superseded } = owner(note)
    if (superseded) return []
    return [{ ...rowFor(note, person, office), ...decisionCaption(note, person) }]
  })
  const moments = selectMoments(ctx, owner, changes, decisions)
  const oldest = Math.min(history[0]?.at ?? Infinity, reports[0]?.at ?? Infinity)
  const partial =
    !!offline ||
    !!historyGap ||
    !notes ||
    events.length >= 600 ||
    notes.length >= 120 ||
    (knownAbsence && now - awaySince >= retention) ||
    (lastReview > 0 && lastReview <= now - retention)
  const coverage = offline
    ? 'Feed unavailable · Last known activity'
    : !Number.isFinite(oldest)
      ? 'No recent history available'
      : partial
        ? 'Earlier activity may be missing'
        : 'Recent activity'
  const invited =
    !offline &&
    !quickReturn &&
    moments.some((row) => row.at <= returnedAt) &&
    (knownAbsence ? returnedAt - awaySince >= minimumAbsence : reopened)
  return {
    ...attention(ctx),
    decisions,
    stages,
    ready,
    blocked,
    moments,
    invited,
    partial,
    coverage,
    oldest: Number.isFinite(oldest) ? oldest : 0,
  }
}

// Build the preview from controlled labels, never raw text or identity fields.
// The caller owns the explicit user gesture and clipboard interaction.
export function copyBriefing(rows, story, now = Date.now(), includeTickets = false) {
  const lines = [story.coverage]
  for (const row of rows) {
    const request = Object.hasOwn(requestLabels, row.kind)
    const label = request ? (row.stale ? 'Check in host' : requestLabels[row.kind]) : stageLabel(row)
    if (!label) continue
    const source = request ? (Object.values(hosts).includes(row.source) ? row.source : 'Host') : 'Desk report'
    const minutes = Math.floor((now - row.at) / 60_000)
    const age =
      minutes < 1 ? 'Just now' : minutes < 60 ? minutes + 'm ago' : Math.floor(minutes / 60) + 'h ago'
    const key =
      includeTickets && typeof row.ticket === 'string' && /^[A-Z]{1,12}-[0-9]{1,9}$/.test(row.ticket)
        ? row.ticket + ' · '
        : ''
    lines.push(key + label + ' · ' + source + ' · ' + age)
  }
  return lines.join('\n')
}
