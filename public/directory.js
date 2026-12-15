import { activity, hosts } from './core.js'
import { zoneNames } from './architect.js'
import { esc, icon } from './studio-ui.js'

const two = (n) => String(n).padStart(2, '0')
const label = (row) => (row.current ? 'Current worktree' : row.label)

// The facade has one bay per physical seat, including vacancies. Grouping or
// searching can change the directory, never the order of the window hit targets.
export function buildingDirectory(
  { office, local, disconnected, worktrees = [] },
  { query = '', byTree = false, focus } = {},
) {
  const offline = local && disconnected
  const trees = new Map()
  if (local && worktrees.length > 1) {
    for (const t of worktrees) trees.set(t.id, { id: t.id, title: label(t), missing: t.missing, desks: [] })
  }
  const floors = []
  const windows = []
  const occupied = []
  const words = query.toLowerCase().match(/(?:floor|desk|worktree)\s+\d+\b|\S+/g) ?? []
  for (const [level, { people, plan, base }] of office.floors.entries()) {
    const floor = { level, title: plan.name, desks: [] }
    floors.push(floor)
    people.forEach((p, i) => {
      if (!p) {
        windows.push(null)
        return
      }
      const needs = !offline && p.type === 'waiting'
      const seat = base + i + 1
      const state = !local
        ? zoneNames[plan.zones[i]]
        : offline
          ? 'Offline'
          : needs
            ? 'Needs you'
            : activity[p.type]
      const tree = trees.get(p.worktree)
      const ticket = local && !offline && p.type !== 'stale' && p.ticket
      const fields = [p.name, p.role, state, ticket, tree?.title, hosts[p.host], p.model, plan.name]
      const text = fields.filter(Boolean).join(' ').toLowerCase()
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
              return tree?.title.toLowerCase() === 'worktree ' + n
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
      tree?.desks.push(row)
    })
  }
  // A partially available feed must never lose an ungrouped worker.
  const available =
    trees.size > 1 && [...trees.values()].reduce((n, t) => n + t.desks.length, 0) === occupied.length
  const grouped = available && byTree
  const groups = grouped ? [...trees.values()] : floors.reverse()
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
    filterable: available || occupied.length > 6 || Boolean(query),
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
        ${icon('git-branch', 15)}<b>${esc(group.title)}</b>${group.ticket ? `<small>${esc(group.ticket)}</small>` : ''}${icon(active ? 'check' : 'lightbulb', 15)}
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
  function render(next = context) {
    context = next
    model = buildingDirectory(context, { query: search.value, byTree: order.value === 'trees', focus })
    focus = model.focus
    tools.hidden = !model.filterable
    order.hidden = !model.available
    if (!model.available) order.value = 'floors'
    search.placeholder = model.available ? 'Find a desk' : 'Find a worker'
    const count = model.lights?.size
    const message = model.offline
      ? 'Feed unavailable. Showing last known desks.'
      : focus
        ? count + ' lit ' + (count === 1 ? 'window' : 'windows') + ' · Select again to clear.'
        : search.value.trim()
          ? count + (count === 1 ? ' matching desk' : ' matching desks')
          : model.grouped
            ? 'Select a worktree to light its windows.'
            : 'Preview a desk to highlight its connections.'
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
        next?.focus({ preventScroll: true })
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
  search.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      search.value = ''
      focus = undefined
      render()
    } else if (e.key === 'Enter' && model.matches.length === 1 && !e.isComposing) {
      e.preventDefault()
      visit(model.matches[0].id)
    }
  }
  rows.onclick = (e) => {
    const b = e.target.closest('[data-group]')
    if (!b || b.disabled) return
    focus = focus === b.dataset.group ? undefined : b.dataset.group
    render()
  }
  function reset() {
    search.value = ''
    order.value = 'floors'
    focus = undefined
    model = undefined
  }
  return {
    render,
    reset,
    get lights() {
      return model?.lights
    },
  }
}
