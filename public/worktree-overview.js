import { request } from './api.js'
import { isActive } from './architect.js'
import { projectWorker } from './contracts-presence.js'
import { activity, hosts } from './core.js'
import { esc, icon } from './studio-ui.js'

const label = (i) => (i ? 'Worktree ' + i : 'Current')
const treeOf = (person) => person.worktree ?? null
const team = (workers, tree) =>
  workers.filter((p) => !p.parent && p.type !== 'end' && p.type !== 'stale' && treeOf(p) === tree)

// A hook's seat is only a request. Two checkouts can request the same
// number, so use the office's actual placement and keep only display data.
export function deskOccupants(occupied, now = Date.now()) {
  const people = []
  for (const [desk, p] of occupied) {
    if (!projectWorker(p) || p.parent || !isActive(p, now)) continue
    const { id, name, host, type, ticket, worktree } = p
    people.push({ desk, id, name, host, type, ticket, worktree })
  }
  return people.sort((a, b) => a.desk - b.desk)
}

export function visitOccupant(occupied, tree, target) {
  if (!target?.id) return
  return deskOccupants(occupied).find(
    (p) =>
      treeOf(p) === tree &&
      p.desk === target.desk &&
      p.id === target.id &&
      p.host === target.host &&
      p.name === target.name &&
      p.ticket === target.ticket,
  )
}

function deskCaption(p) {
  return [
    p.desk && 'Desk ' + p.desk,
    Object.hasOwn(hosts, p.host) && hosts[p.host],
    Object.hasOwn(activity, p.type) && activity[p.type],
  ]
    .filter(Boolean)
    .join(' · ')
}

const paths = (n) => n + (n === 1 ? ' path' : ' paths')
const badges = [
  ['conflict', 'git-branch'],
  ['shared', 'git-fork'],
  ['missing', 'info'],
  ['edits', 'git-commit-horizontal'],
  ['clear', 'check'],
]
const gaps = {
  missing: ['Unavailable', 'Check for a moved or disconnected checkout in Worktrees & tickets.'],
  changed: ['Changed during scan', 'Refresh to check the new checkout state.'],
  unavailable: ['Couldn’t check', 'Try Refresh or open Changes for this checkout.'],
}

function badge(row) {
  if (row.status !== 'ready') return [2, gaps[row.status][0]]
  const { staged, both, unstaged, conflicts, untracked } = row.counts
  const total = staged + both + unstaged + conflicts + untracked
  if (conflicts) return [0, conflicts + ' unmerged']
  if (row.shared) return [1, row.shared + ' shared']
  if (total) return [3, total + ' changed']
  return [4, 'No changes']
}

function sameSelection(rows, trees) {
  if (!trees.length) return rows.length === 1 && rows[0].tree === null
  return rows.length === trees.length && rows.every((row, i) => row.tree === trees[i].id)
}

function fetchAge(when, now) {
  if (!Number.isSafeInteger(when) || when <= 0 || when > now) return 'fetch time unknown'
  const minutes = Math.floor((now - when) / 60000)
  const age =
    minutes < 1
      ? 'just now'
      : minutes < 60
        ? minutes + 'm ago'
        : minutes < 1440
          ? Math.floor(minutes / 60) + 'h ago'
          : Math.floor(minutes / 1440) + 'd ago'
  return 'fetch record ' + age
}

// A separate, deliberate board read. It cannot stall the ordinary local
// status scan or use a stale list of workers to decide what to inspect.
export async function remoteMovement(trees, signal) {
  const before = trees().map(({ id, missing }) => ({ id, missing }))
  const started = Date.now()
  try {
    if (signal?.aborted) return []
    const response = await request('api/worktree-overview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Garden': 'worktree-overview' },
      body: JSON.stringify({ tracking: true }),
      signal,
    })
    if (!response.ok) return []
    const { rows, at } = await response.json()
    const now = Date.now()
    const current = trees()
    if (
      signal?.aborted ||
      !Number.isSafeInteger(at) ||
      at < started - 1000 ||
      at > now + 1000 ||
      !sameSelection(rows, before) ||
      !sameSelection(rows, current)
    )
      return []
    return rows.flatMap(({ tree, status, behind, fetchedAt }, i) => {
      if (
        before[i]?.missing ||
        current[i]?.missing ||
        status !== 'ready' ||
        !Number.isSafeInteger(behind) ||
        behind < 0
      )
        return []
      const time = Number.isSafeInteger(fetchedAt) && fetchedAt > 0 && fetchedAt <= at ? fetchedAt : undefined
      const caption = behind + (behind === 1 ? ' commit' : ' commits') + ' behind · ' + fetchAge(time, now)
      return [{ tree, label: label(i), behind, ...(time && { fetchedAt: time }), caption }]
    })
  } catch {
    return []
  }
}

function breakdown(row, rows) {
  if (row.status !== 'ready') return gaps[row.status][1]
  const { staged, both, unstaged, conflicts, untracked } = row.counts
  const parts = [
    [staged, 'staged only'],
    [both, 'staged with edits'],
    [unstaged, 'unstaged only'],
    [untracked, 'untracked'],
    [conflicts, 'unmerged'],
  ]
    .filter(([count]) => count > 0)
    .map(([count, text]) => count + ' ' + text)
  return [
    parts.join(' · ') || 'No changes reported by Git.',
    ...row.matches.map((match) => {
      const i = rows.findIndex((other) => other.tree === match.tree)
      return paths(match.count) + ' in common with ' + label(i)
    }),
  ].join('<br>')
}

export function overviewCards(rows, workers) {
  return rows
    .map((row, index) => {
      const [priority, caption] = badge(row)
      const [tone, glyph] = badges[priority]
      const available = ['ready', 'unavailable'].includes(row.status)
      const people = available ? team(workers, row.tree) : []
      const tickets = new Set(people.map((p) => p.ticket).filter(Boolean))
      const ticket = tickets.size === 1 ? [...tickets][0] : ''
      const names = people.slice(0, 2).map((p) => p.name)
      if (people.length > 1) names.unshift(people.length + ' desks')
      else if (people[0]?.desk) names.unshift('Desk ' + people[0].desk)
      if (people.length > 2) names.push('+' + (people.length - 2))
      const hint = names.length ? names.join(' · ') : row.status === 'ready' ? 'No workers at a desk' : ''
      const view = people
        .map(
          (p, i) =>
            `<button data-tree-visit="${i}">${icon('map-pin', 14)}<span>Visit ${esc(p.name)}<small>${esc(deskCaption(p))}</small></span></button>`,
        )
        .join('')
      const changes = available ? `<button data-changes>${icon('git-branch', 14)}Changes</button>` : ''
      const markup = `<details class="tree-card" data-index="${index}" data-tone="${tone}">
      <summary><span class="tree-mark">${icon(glyph)}</span>
        <span class="tree-main"><strong>${label(index)}${ticket ? ' <span>' + esc(ticket) + '</span>' : ''}</strong>${hint ? '<small>' + esc(hint) + '</small>' : ''}</span>
        <span class="tree-badge">${caption}</span>${icon('chevron-down', 15)}
      </summary>
      <div class="tree-more">${breakdown(row, rows)}${view || changes ? '<div>' + view + changes + '</div>' : ''}</div>
    </details>`
      const search = [label(index), caption, ...people.flatMap((p) => [p.name, p.ticket, deskCaption(p)])]
        .join(' ')
        .toLowerCase()
      return { index, priority, markup, search, people }
    })
    .sort((a, b) => a.priority - b.priority)
}

export function showWorktreeOverview({ sheet, workers, trees, visit, changes, manage, demo }) {
  const multiple = trees().length > 1
  sheet(
    multiple ? 'Across worktrees' : 'Git status',
    `<section id="tree-overview">
    <div class="tree-tools">
      <span role="status"></span>
      <button data-refresh>${icon('refresh-cw', 14)}Refresh</button>
    </div>
    <input type="search" aria-label="Filter worktrees" placeholder="Find a desk, worker, provider or ticket" hidden>
    <div class="tree-cards"></div>
    <small>${demo ? 'Fictional example. ' : ''}${multiple ? 'Shared paths are tracked edits in more than one checkout. ' : ''}Changes include everyone’s work.</small>
    ${manage ? '<button class="secondary" data-manage>Worktrees &amp; tickets</button>' : ''}
  </section>`,
  )
  const root = document.getElementById('tree-overview')
  const modal = root.closest('dialog')
  const active = () => root.isConnected && modal.open
  const status = root.querySelector('[role=status]')
  const refresh = root.querySelector('[data-refresh]')
  const list = root.querySelector('.tree-cards')
  const filter = root.querySelector('input')
  let rows = [],
    cards = []
  const stale = () => {
    status.textContent = 'The office changed. Refresh to check again.'
  }
  if (manage) root.querySelector('[data-manage]').onclick = () => manage()
  list.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button || !active()) return
    const index = Number(button.closest('details').dataset.index)
    const tree = rows[index].tree
    const current = trees()
    if (!sameSelection(rows, current) || current[index]?.missing) return stale()
    if (button.hasAttribute('data-changes')) return changes({ worktree: tree, worktreeLabel: label(index) })
    const target = cards.find((card) => card.index === index)?.people[Number(button.dataset.treeVisit)]
    const found = visitOccupant(workers(), tree, target)
    if (!found) return stale()
    visit(found)
  }
  filter.oninput = () => {
    const query = filter.value.trim().toLowerCase()
    let shown = 0
    for (const [i, detail] of Array.from(list.children).entries()) {
      detail.hidden = !cards[i].search.includes(query)
      if (!detail.hidden) shown++
    }
    list.classList.toggle('tree-empty', !!cards.length && !shown)
  }
  async function load() {
    if (refresh.disabled) return
    const job = new AbortController()
    const cancel = () => job.abort()
    modal.addEventListener('close', cancel, { once: true })
    status.textContent = 'Checking Git…'
    refresh.disabled = true
    const open = new Set(
      [...list.querySelectorAll('details[open]')].map((el) => rows[Number(el.dataset.index)].tree),
    )
    list.replaceChildren()
    list.classList.remove('tree-empty')
    try {
      const response = await request('api/worktree-overview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Garden': 'worktree-overview' },
        body: '{}',
        signal: job.signal,
      })
      if (!response.ok) throw Error()
      const result = await response.json()
      if (!active()) return
      rows = result.rows
      if (!sameSelection(rows, trees())) return stale()
      const occupants = deskOccupants(workers())
      cards = overviewCards(rows, occupants)
      list.innerHTML = cards.map((card) => card.markup).join('')
      for (const detail of list.children)
        if (open.has(rows[Number(detail.dataset.index)].tree)) detail.open = true
      filter.hidden = cards.length <= 6 && occupants.length <= 6
      if (filter.hidden) filter.value = ''
      filter.oninput()
      const checked = rows.filter((row) => row.status === 'ready').length
      const time = new Date(result.at).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
      })
      status.textContent = checked + ' of ' + rows.length + ' checked · '
      const stamp = document.createElement('time')
      stamp.textContent = time
      stamp.dateTime = new Date(result.at).toISOString()
      status.append(stamp)
    } catch {
      if (active()) status.textContent = 'Couldn’t check the connected worktrees. Try Refresh.'
    } finally {
      modal.removeEventListener('close', cancel)
      refresh.disabled = false
    }
  }
  refresh.onclick = load
  return load()
}
