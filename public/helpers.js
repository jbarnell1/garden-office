import { isActive } from './architect.js'
import { currentSignal } from './core.js'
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

export function helperEvidence(events, parent, id) {
  if (!parent?.id || !id || id === parent.id) return []
  return events
    .filter(
      (e) =>
        e.session === parent.id && e.agent === id && e.host === parent.host && e.worktree === parent.worktree,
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

// Keep short-lived helpers discoverable even when they completed between
// refreshes. A finished session links to evidence, never a replacement desk.
export function familyPanel(rows, { p, office, portraits, sessions = [], now }, stamp) {
  const members = familyMembers(rows, office, portraits)
  const parent = members.find(primary)
  const helpers = members.filter((q) => secondary(q) && isActive(q.person, now))
  const recent = sessions.filter((q) => q.type === 'end' && isHelper(p, q)).sort((a, b) => b.at - a.at)
  if (!parent && !helpers.length && !recent.length) return ''
  const waiting = helpers.filter((q) => q.person.type === 'waiting').length
  const count = helpers.length || recent.length
  const role = helpers.length && helpers.every((q) => q.relationship === 'Teammate') ? 'teammate' : 'helper'
  const label =
    !helpers.length && recent.length > 3
      ? 'Recent helpers'
      : count + (helpers.length ? '' : ' recent') + ' ' + role + (count === 1 ? '' : 's')
  const caption = waiting
    ? waiting === 1
      ? '1 needs you'
      : waiting + ' need you'
    : helpers.length === 1
      ? helpers[0].state
      : helpers.length
        ? 'At desks'
        : 'History'
  const past = recent
    .slice(0, 3)
    .map(
      (q) => `<button class="family-seat past" data-helper-log="${esc(q.id)}">
    ${icon('history', 16)}<span><b>${esc(q.name)}</b><small>Session ended · ${stamp(q.at, now)}</small></span>
    ${icon('chevron-right', 15)}</button>`,
    )
    .join('')
  return `<div class="family">
    ${parent ? visit(parent) : ''}
    ${
      count
        ? `<details><summary>
      <span class="family-faces" aria-hidden="true">${helpers.length ? helpers.slice(0, 3).map(face).join('') : icon('history', 17)}</span>
      <b>${label}</b><small class="${waiting ? 'needs' : ''}">${esc(caption)}</small>${icon('chevron-down', 15)}
    </summary>${helpers.map(visit).join('')}${past}</details>`
        : ''
    }
  </div>`
}
