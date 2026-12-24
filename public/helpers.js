import { isActive } from './architect.js'
import { crewCount, crewDetail, isSubagent } from './crew.js'
import { activity, currentSignal } from './core.js'
import { eventLabel } from './journal.js'
import { esc, icon, validPortrait } from './studio-ui.js'

// Hook identities are opaque and scoped to one host and checkout. A shared
// desk, name, ticket or checkout is never enough to establish delegation.
export function isHelper(parent, child) {
  return Boolean(
    parent?.id &&
      child?.id &&
      child.id !== parent.id &&
      child.parent === parent.id &&
      parent.worktree === child.worktree &&
      (!parent.host || !child.host || parent.host === child.host),
  )
}

export function familyRole(p, other) {
  if (isHelper(p, other)) return other.teammate ? 'Teammate' : 'Subagent'
  if (isHelper(other, p)) return p.teammate ? 'Lead' : 'Parent'
}

// Every signal this lead's helpers left while in the same checkout.
export function helperEvidence(events, parent) {
  if (!parent?.id) return []
  return events
    .filter(
      (e) =>
        e.session === parent.id &&
        e.agent &&
        e.agent !== parent.id &&
        e.host === parent.host &&
        e.worktree === parent.worktree,
    )
    .map((e) => e.id)
}

function state(person) {
  const last = currentSignal(person)
  return eventLabel(last?.type === person.type ? last : { type: person.type }) || 'Status unknown'
}

function familyMember(row, office, portraits) {
  const floor = office.floors[row.floor - 1]
  if (!floor) return
  const index = row.seat - floor.base - 1
  const person = floor.people[index]
  if (person?.id !== row.id) return
  const portrait = portraits?.[floor.plan?.looks?.[index]]
  return { ...row, person, portrait, state: state(person) }
}

const primary = (row) => row.relationship === 'Parent' || row.relationship === 'Lead'
const secondary = (row) => row.relationship === 'Subagent' || row.relationship === 'Teammate'
function priority(row) {
  return primary(row) ? 0 : row.person.type === 'waiting' ? 1 : 2
}

export function familyMembers(rows, office, portraits) {
  return rows
    .filter((q) => primary(q) || secondary(q))
    .map((q) => familyMember(q, office, portraits))
    .filter(Boolean)
    .sort((a, b) => priority(a) - priority(b) || a.seat - b.seat)
}

const pad = (n) => String(n).padStart(2, '0')
function face(row) {
  return validPortrait(row.portrait)
    ? `<img alt="" width="34" height="34" src="${row.portrait}">`
    : icon('user-round', 18)
}

function visit(row) {
  const title = primary(row) || row.relationship === 'Teammate' ? row.relationship + ' · ' : ''
  return `<button class="family-seat${row.person.type === 'waiting' ? ' needs' : ''}" data-peer="${esc(row.id)}">
    ${face(row)}<span><b>${title}${esc(row.name)}</b><small>${esc(row.state)} · <span class="family-location">Floor ${pad(row.floor)} · Desk ${pad(row.seat)}</span></small></span>
    ${icon('chevron-right', 15)}</button>`
}

// Helpers are counted, never listed one by one. Teammates have their own desks
// to visit. Finished helpers stay reachable through the evidence they left.
export function familyPanel(rows, { p, office, portraits, sessions = [], now }, stamp) {
  const members = familyMembers(rows, office, portraits)
  const lead = members.find(primary)
  const teammates = members.filter((q) => secondary(q) && isActive(q.person, now))
  const done = sessions.filter((q) => q.type === 'end' && isSubagent(q) && isHelper(p, q))
  if (!lead && !teammates.length && !p.crew && !done.length) return ''
  const waiting = teammates.filter((q) => q.person.type === 'waiting').length
  const caption = waiting ? waiting + (waiting === 1 ? ' needs you' : ' need you') : 'At desks'
  const last = Math.max(...done.map((q) => q.at))
  return `<div class="family">
    ${lead ? visit(lead) : ''}
    ${
      p.crew
        ? `<div class="family-seat crew${p.crew.asking ? ' needs' : ''}">${icon('sprout', 17)}<span><b>${crewCount(p.crew)}</b><small>${esc(crewDetail(p.crew, activity))}</small></span></div>`
        : ''
    }
    ${
      done.length
        ? `<button class="family-seat past" data-helper-log>${icon('history', 16)}<span><b>${done.length} ${done.length === 1 ? 'helper' : 'helpers'} finished</b><small>${stamp(last, now)}</small></span>${icon('chevron-right', 15)}</button>`
        : ''
    }
    ${
      teammates.length
        ? `<details><summary>
      <span class="family-faces" aria-hidden="true">${teammates.slice(0, 3).map(face).join('')}</span>
      <b>${teammates.length} ${teammates.length === 1 ? 'teammate' : 'teammates'}</b><small class="${waiting ? 'needs' : ''}">${esc(caption)}</small>${icon('chevron-down', 15)}
    </summary>${teammates.map(visit).join('')}</details>`
        : ''
    }
  </div>`
}
