import { isSubagent, ownSignal } from './crew.js'
import { activity, hosts, currentSignal } from './core.js'

import { esc } from './studio-ui.js'
import { stageLabel } from './review-stages.js'
import { boardAddress } from './decisions.js'
const clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
const time = (at) =>
  `<time datetime="${new Date(at).toISOString()}" title="${esc(new Date(at).toLocaleString())}">${esc(clock.format(at))}</time>`

export function eventLabel(event) {
  if (event.type === 'idle' && event.interrupted) return 'Turn interrupted'
  if (event.task === 'create') return 'Creating a task'
  if (event.task === 'complete') return 'Closing a task'
  if (event.type === 'idle' && event.teammate) return 'Teammate going idle'
  if (event.type === 'start' && event.agent) return 'Subagent started'
  if (event.type === 'end') return event.agent ? 'Subagent finished' : 'Session ended'
  if (event.type === 'idle') return 'Turn stopped'
  if (event.handled) return 'Request already handled'
  if (event.type === 'waiting')
    return { permission: 'Approval requested', question: 'Question received' }[event.request] || 'Needs you'
  return activity[event.type]
}

const historyLabel = (event) => eventLabel(event) + (event.branchChanged ? ' · Before checkout change' : '')

const working = (person) => isSubagent(person) && !['end', 'stale'].includes(person.type)

// Work from the bounded host log, independent of desk allocation and the shorter profile trail.
export function journal({ events, sessions, notes, reviewed, office, offline }) {
  const seen = new Set(reviewed.ids)
  const people = new Map(sessions.map((p) => [p.id, p]))
  const groups = new Map()
  const current = new Map()
  for (const [seat, p] of office.occupied)
    current.set(p.id, {
      seat,
      floor: Math.ceil(seat / office.capacity),
      look: office.floors[Math.floor((seat - 1) / office.capacity)].plan.looks[(seat - 1) % office.capacity],
    })
  for (const e of events) {
    if (!groups.has(e.session))
      groups.set(e.session, {
        id: e.session,
        host: e.host,
        parent: people.get(e.session),
        members: new Map(),
        ids: [],
        history: [],
        fresh: 0,
      })
    const group = groups.get(e.session)
    const id = e.agent || e.session,
      person = people.get(id)
    const fresh = !seen.has(e.id)
    group.ids.push(e.id)
    // Source can be a narrow slice of a session that continued on another
    // checkout. Use only the included evidence for its label and shortcuts.
    group.worktreeLabel = e.worktreeLabel
    group.historical = !!e.branchChanged
    group.ticket = e.branchChanged || person?.type === 'stale' ? undefined : e.ticket
    const waiting =
      ownSignal(person)?.type === 'waiting' && (!e.branchChanged || group.ids.includes(currentSignal(person)?.id))
    group.members.set(id, {
      id,
      person,
      waiting,
      // A helper still at work is found at its lead's desk.
      where: e.branchChanged ? undefined : current.get(working(person) ? person.parent : id),
      event: e.branchChanged && !waiting ? e : (person?.pendingSignal ?? e),
    })
    group.at = e.at
    group.fresh += Number(fresh)
    const label = historyLabel(e)
    const last = group.history.at(-1)
    if (last && last.id === id && last.label === label && last.fresh === fresh) {
      last.count++
      last.at = e.at
    } else
      group.history.push({
        id,
        at: e.at,
        name: person?.name,
        label,
        fresh,
        count: 1,
        completed: e.type === 'idle' || e.type === 'end',
      })
  }
  const rows = [...groups.values()]
  for (const g of rows) {
    g.members = [...g.members.values()].sort(
      (a, b) => Number(b.waiting) - Number(a.waiting) || b.event.at - a.event.at,
    )
    g.needs = !offline && g.members.some((m) => m.waiting)
    g.active =
      !offline &&
      g.members.some((m) => m.where && !['idle', 'end', 'stale', 'waiting'].includes(m.person?.type))
    g.completed = g.history.some((h) => h.completed)
  }
  // Desk notes are never attributed to the person currently sitting there.
  for (const note of notes)
    rows.push({
      id: note.id,
      ids: [note.id],
      note,
      at: note.at,
      fresh: Number(!seen.has(note.id)),
      completed: note.kind === 'deliver',
    })
  rows.sort((a, b) => Number(!!b.needs) - Number(!!a.needs) || b.at - a.at)
  return {
    rows,
    ids: [...events, ...notes].map((e) => e.id),
    fresh: rows.filter((r) => r.fresh).length,
    needs: rows.filter((r) => r.needs).length,
  }
}

const tabs = {
  all: 'All',
  fresh: 'Catch up',
  needs: 'Needs you',
  active: 'Working',
  completed: 'Stops & handoffs',
}
export function journalMarkup(book, tab, { reviewed, offline, icon, returnable, desktopReturn }) {
  const filtered = book.rows.filter((r) => tab === 'all' || r[tab])
  const selector = Object.entries(tabs)
    .map(
      ([key, label]) =>
        `<button data-view="${key}" aria-pressed="${key === tab}">${label} <b>${key === 'all' ? book.rows.length : book.rows.filter((r) => r[key]).length}</b></button>`,
    )
    .join('')
  const crowdRow = (helpers) => {
    const spot = !offline && helpers.find((m) => m.where)
    const tag = spot ? 'button' : 'div'
    const busy = helpers.filter((m) => working(m.person)).length
    const words = offline
      ? 'Last known'
      : [busy && busy + ' at work', busy < helpers.length && helpers.length - busy + ' finished or quiet'].filter(Boolean).join(' · ')
    return `<${tag} class="j-person" ${spot ? 'data-visit="' + esc(spot.person.parent) + '"' : ''}>
       <i class="j-helper">${icon('sprout', 16)}</i>
       <span><b>${helpers.length} helpers</b><small>${words}</small></span>
       ${spot ? `<small>Floor ${spot.where.floor} · Desk ${spot.where.seat}</small>${icon('chevron-right', 14)}` : time(Math.max(...helpers.map((m) => m.event.at)))}</${tag}>`
  }
  const card = (g) => {
    if (g.note)
      return `<article class="thread paper" data-entry="${esc(g.id)}"><div>${icon('messages-square')} ${esc(boardAddress(g.note, 'Desk'))} · ${esc([g.note.ticket, g.note.worktreeLabel, stageLabel(g.note) || g.note.kind].filter(Boolean).join(' · '))} ${time(g.at)}</div><p>${esc(g.note.text ?? '')}</p></article>`
    const owner = g.parent?.name || 'Parent session'
    const last = g.members[0]
    const currentParent = !g.historical && g.parent && !g.parent.history?.at(-1)?.branchChanged
    const model = currentParent && g.parent.model
    const headline = g.needs ? historyLabel(currentSignal(last.person) ?? last.event) : g.history.at(-1).label
    // A few helpers read well by name. A crowd is one line.
    const helpers = g.members.filter((m) => isSubagent(m.person))
    const crowd = helpers.length > 3
    const entries = (crowd ? g.members.filter((m) => !helpers.includes(m)) : g.members)
      .map(({ person: p, where, id, event }) => {
        const destination = where && !offline
        const current = offline
          ? 'Last known'
          : !event.branchChanged && p.type === 'stale'
            ? 'Last seen'
            : historyLabel(event)
        const tag = destination ? 'button' : 'div'
        const relationship = p.parent ? ' ↗ ' + owner : ''
        return `<${tag} class="j-person" ${destination ? 'data-visit="' + esc(isSubagent(p) ? p.parent : id) + '"' : ''}>
       ${isSubagent(p) ? '<i class="j-helper">' + icon('sprout', 16) + '</i>' : `<img data-portrait="${where?.look ?? p.sprite}" alt="">`}
       <span><b>${esc(p.name)}</b>${esc(relationship)}<small>${esc(current)}${!event.branchChanged && p.parent && p.model ? ' · ' + esc(p.model) : ''}</small></span>
       ${destination ? `<small>Floor ${where.floor} · Desk ${where.seat}</small>${icon('chevron-right', 14)}` : time(event.at)}</${tag}>`
      })
      .join('')
    const group = crowd ? crowdRow(helpers) : ''
    const history = g.history
      .slice()
      .reverse()
      .map(
        (h) =>
          `<li class="${h.fresh ? 'unread' : ''}"><span>${esc(h.name)} · ${esc(h.label)}${h.count > 1 ? ' × ' + h.count : ''}</span>${time(h.at)}</li>`,
      )
      .join('')
    const go =
      !offline && currentParent && returnable.has(g.id)
        ? `<button data-return="${esc(returnable.get(g.id))}">${icon('arrow-up-right', 14)} ${desktopReturn ? 'Show terminal' : 'Select pane'}</button>`
        : ''
    return `<article class="thread ${g.needs ? 'attention' : ''}" data-entry="${esc(g.id)}">
      <div><b>${esc(owner)} · ${esc(headline)}</b>${time(g.at)}</div>
      <small>${esc([hosts[g.host], g.ticket, g.worktreeLabel].filter(Boolean).join(' · '))}${model ? ' · ' + esc(model) : ''}${g.fresh ? ' · ' + g.fresh + ' new' : ''}</small>
      ${entries}${group}
      <div class="j-bottom"><details data-thread="${esc(g.id)}"><summary>Timeline · ${g.history.reduce((n, h) => n + h.count, 0)}</summary><ol>${history}</ol></details>${go}</div>
   </article>`
  }
  return `<section id="journal">
 <div class="j-tools"><span>${offline ? 'Feed unavailable · Last known activity' : reviewed.at ? 'Last review · ' + time(reviewed.at) : 'All floors · Last 12 hours'}</span>
 <button data-mark="shown" ${!book.fresh || offline ? 'disabled' : ''}>Review shown</button></div>
 <label class="history-search">${icon('search', 15)}<input id="history-search" type="search" aria-label="Search history" placeholder="Find a ticket, worker or activity" autocomplete="off"></label>
 <div class="j-filters">${selector}</div>
 <small role="status" id="journalStatus"></small>
 <div class="j-rows">${filtered.map(card).join('') || `<p>${!book.rows.length ? 'No recent activity. Connect a host and start work in this project.' : tab === 'fresh' ? 'You’re caught up. New activity will appear here.' : 'No matching sessions right now.'}</p>`}</div>
 <p class="empty-search" hidden>No matching items.</p>
 <small class="j-foot">Last 12 hours · Up to 600 signals and 120 notes. A stopped turn may still need follow-up. Check requests in the host.</small>
 </section>`
}
