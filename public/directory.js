import { crewCount } from './crew.js'
import { normalize } from './chat-search.js'
import { activity, hosts } from './core.js'
import { zoneNames } from './architect.js'
import { esc, icon } from './studio-ui.js'

// Leave text editing, the native reader shortcut and other modifiers alone.
export function findDeskShortcut(event) {
  return (
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.repeat &&
    event.ctrlKey !== event.metaKey &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === 'k'
  )
}

const two = (n) => String(n).padStart(2, '0')
const label = (row) => (row.current ? 'Current worktree' : row.label)

function deskState(p, zone, local, offline) {
  if (!local) return zoneNames[zone]
  if (offline) return 'Offline'
  if (p.resident)
    return p.resident.tag ? (p.role === 'Research watcher' ? 'New paper' : 'New release') : p.resident.state
  const state = p.type === 'waiting' ? 'Needs you' : activity[p.type]
  return p.crew ? state + ' · ' + crewCount(p.crew) : state
}

// The facade has one bay per physical seat, including vacancies. Grouping or
// searching can change the directory, never the order of the window hit targets.
export function buildingDirectory(
  { office, local, disconnected, worktrees = [], chatLabel },
  { query = '', byTree = false, focus } = {},
) {
  const offline = local && disconnected
  const trees = new Map()
  const residents = { id: 'residents', title: 'Residents', icon: 'users-round', desks: [] }
  if (local && worktrees.length > 1) {
    for (const t of worktrees) trees.set(t.id, { id: t.id, title: label(t), missing: t.missing, desks: [] })
  }
  const floors = []
  const windows = []
  const occupied = []
  const words = normalize(query).match(/(?:floor|desk|worktree)\s+\d+\b|\S+/g) ?? []
  for (const [level, { people, plan, base }] of office.floors.entries()) {
    const floor = { level, title: plan.name, desks: [] }
    floors.push(floor)
    people.forEach((p, i) => {
      if (!p) {
        windows.push(null)
        return
      }
      const resident = local && p.resident
      const needs = !offline && !resident && p.type === 'waiting'
      const seat = base + i + 1
      const state = deskState(p, plan.zones[i], local, offline)
      const group = resident ? residents : trees.get(p.worktree)
      const ticket = local && !offline && p.type !== 'stale' && p.ticket
      const fields = [p.name, p.role, state, ticket, group?.title, hosts[p.host], p.model, plan.name]
      if (resident && !offline) fields.push(resident.source, resident.tag, resident.state)
      // A private local label can find its seated parent. Don't carry it
      // onto the facade, into a helper result or over a dropped connection.
      if (words.length && local && !offline && p.host === 'codex' && !p.parent && p.type !== 'stale')
        fields.push(chatLabel?.(p))
      const text = normalize(fields.filter(Boolean).join(' '))
      const row = {
        id: p.id,
        label: p.name,
        seat,
        level,
        state,
        needs,
        ticket,
        match: words.every((w) => {
          const address = /^(f|floor\s+|desk\s+|worktree\s+)(\d+)$/.exec(w)
          if (!address) return text.includes(w) || two(seat) === w
          const n = Number(address[2])
          switch (address[1].trim()) {
            case 'worktree':
              return group?.title.toLowerCase() === 'worktree ' + n
            case 'desk':
              return seat === n
            default:
              return level + 1 === n
          }
        }),
      }
      windows.push(row)
      occupied.push(row)
      floor.desks.push(row)
      group?.desks.push(row)
    })
  }
  // A resident has a physical desk but no checkout. Keep the floor fallback
  // for partially available feeds that leave a real worker unaccounted for.
  const sections = [...trees.values()]
  if (residents.desks.length) sections.push(residents)
  const available =
    trees.size > 1 && sections.reduce((n, group) => n + group.desks.length, 0) === occupied.length
  const grouped = available && byTree
  const groups = grouped ? sections : floors.reverse()
  const visible = []
  for (const group of groups) {
    group.desks = group.desks.filter((d) => d.match)
    if (words.length && !group.desks.length) continue
    if (grouped) {
      const tickets = new Set(group.desks.map((d) => d.ticket).filter(Boolean))
      if (tickets.size === 1) group.ticket = [...tickets][0]
    }
    visible.push(group)
  }
  const chosen = grouped && !offline && visible.find((t) => t.id === focus && !t.missing && t.desks.length)
  const matches = occupied.filter((d) => d.match)
  const lit = chosen ? chosen.desks : words.length ? matches : null
  return {
    available,
    grouped,
    windows,
    groups: visible,
    focus: chosen?.id,
    offline,
    filterable: available || residents.desks.length > 0 || occupied.length > 6 || Boolean(query),
    matches,
    lights: lit ? new Set(lit.map((d) => d.id)) : null,
  }
}

const attributes = (row) => `data-peer="${esc(row.id)}" title="Floor ${row.level + 1} · Desk ${row.seat}"`
export function windowMarkup(model) {
  return model.windows
    .map((row) => {
      if (!row) return '<span hidden></span>'
      const focused = model.lights?.has(row.id)
      const css = row.needs ? 'ask windowAsk' : focused ? 'in-group' : model.lights ? 'outside-group' : ''
      return `<button class="label ${css}" ${attributes(row)}><span>${esc(row.label)}${row.needs ? ' · Needs you' : ''}</span></button>`
    })
    .join('')
}

export function directoryRows(model) {
  const { groups, grouped, focus } = model
  if (!groups.length) return '<p>No matching desks. Try a name, host or ticket.</p>'
  return groups
    .map((group) => {
      const empty = !group.desks.length
      const active = grouped && group.id === focus
      const header = grouped
        ? `<button class="directoryFloor directoryTree" data-group="${esc(group.id)}" aria-pressed="${active}" ${empty || group.missing || model.offline ? 'disabled' : ''}>
        ${icon(group.icon ?? 'git-branch', 15)}<b>${esc(group.title)}</b>${group.ticket ? `<small>${esc(group.ticket)}</small>` : ''}${icon(active ? 'check' : 'lightbulb', 15)}
      </button>`
        : `<button class="directoryFloor" data-level="${group.level}"><b>${two(group.level + 1)} · ${esc(group.title)}</b>${icon('chevron-right')}</button>`
      const desks = group.desks
        .map(
          (row) => `<button class="directoryDesk ${row.needs ? 'ask' : ''}" ${attributes(row)}>
      <small>${grouped ? 'F' + (row.level + 1) : two(row.seat)}</small><span>${esc(row.label)}</span><small>${esc(row.state)}</small>
    </button>`,
        )
        .join('')
      return `<div class="directoryGroup ${active ? 'focused' : ''}">${header}${desks || `<small>${group.missing ? 'Unavailable' : grouped ? 'No seated workers' : 'Open desks'}</small>`}</div>`
    })
    .join('')
}

export function createDirectory({ panel, windows, change, visit }) {
  const search = panel.querySelector('input')
  const order = panel.querySelector('select')
  const tools = panel.querySelector('.directoryTools')
  const rows = panel.querySelector('.directoryRows')
  const hint = panel.querySelector('[role=status]')
  let context, model, focus, previous, tags
  let finding = false
  function find() {
    finding = true
    render()
    search.focus()
    search.select()
  }
  function render(next = context) {
    context = next
    model = buildingDirectory(context, { query: search.value, byTree: order.value === 'trees', focus })
    focus = model.focus
    tools.hidden = !finding && !model.filterable
    order.hidden = !model.available
    if (!model.available) order.value = 'floors'
    search.placeholder = model.available ? 'Find a desk' : 'Find a worker'
    const count = model.lights?.size
    let message = model.offline
      ? 'Feed unavailable. Showing last known desks.'
      : focus
        ? count + ' lit ' + (count === 1 ? 'window' : 'windows') + ' · Select again to clear.'
        : search.value.trim()
          ? count + (count === 1 ? ' matching desk' : ' matching desks')
          : model.grouped
            ? 'Select a group to light its windows.'
            : 'Preview a desk to highlight its connections.'
    if (finding && !model.offline && !focus && model.matches.length) {
      const n = model.matches.length
      message = (n === 1 ? '1 desk' : n + ' desks') + ' · ↓ Preview · Enter to visit'
    }
    if (hint.textContent !== message) hint.textContent = message
    panel.querySelector('[data-act=connect]').hidden = !context.local || context.demo
    const list = directoryRows(model)
    const facade = windowMarkup(model)
    if (previous !== list || tags !== facade) {
      const active = document.activeElement
      const owner = rows.contains(active) ? rows : windows.contains(active) ? windows : null
      const target = owner && ['peer', 'group', 'level'].find((key) => active.dataset[key] !== undefined)
      if (previous !== list) rows.innerHTML = list
      if (tags !== facade) windows.innerHTML = facade
      previous = list
      tags = facade
      if (target && !active.isConnected) {
        const next = [...owner.querySelectorAll('button:enabled')].find(
          (b) => b.dataset[target] === active.dataset[target],
        )
        if (next) next.focus({ preventScroll: true })
        else if (owner === rows && !tools.hidden) search.focus()
      }
    }
    change()
  }
  order.onchange = () => {
    focus = undefined
    render()
  }
  search.oninput = () => {
    focus = undefined
    render()
  }
  panel.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    if (e.target === search) {
      if (e.key === 'Escape' && (search.value || focus)) {
        e.preventDefault()
        e.stopPropagation()
        search.value = ''
        focus = undefined
        render()
        return
      }
      if (e.key === 'Enter' && model.matches.length === 1) {
        e.preventDefault()
        visit(model.matches[0].id)
        return
      }
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    // Use the same buttons as a pointer visit. They already own the peek,
    // focus restoration and exact worker id across a poll or a regrouping.
    const targets = [...rows.querySelectorAll('.directoryDesk')]
    if (!tools.hidden) targets.unshift(search)
    const i = targets.indexOf(e.target)
    if (i < 0) return
    e.preventDefault()
    targets[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
  })
  rows.onclick = (e) => {
    const b = e.target.closest('[data-group]')
    if (!b || b.disabled) return
    focus = focus === b.dataset.group ? undefined : b.dataset.group
    render()
  }
  function reset() {
    finding = false
    search.value = ''
    order.value = 'floors'
    focus = undefined
    model = undefined
  }
  return {
    render,
    find,
    reset,
    leave() {
      if (finding) reset()
    },
    get lights() {
      return model?.lights
    },
  }
}
