import { diagramModel } from './reply-diagrams.js'

function part(parent, type, text) {
  const el = document.createElement('div')
  el.className = 'cv-' + type
  if (text !== undefined) el.textContent = text
  parent.append(el)
  return el
}

// Participant lanes share one grid. A message spans the space between the
// two lifelines and its own row grows with the amount of explanatory text.
function sequence(root, { nodes, steps, numbered }) {
  const lanes = part(root, 'lanes')
  lanes.style.gridTemplateColumns = 'repeat(' + nodes.length + ', minmax(116px,1fr))'
  const columns = new Map()
  for (const [i, person] of nodes.entries()) {
    columns.set(person.id, i + 1)
    const lane = part(lanes, 'lane')
    lane.style.gridArea = '1 / ' + (i + 1) + ' / ' + (steps.length + 2)
    const label = part(lanes, 'actor', person.label)
    label.style.gridArea = '1 / ' + (i + 1)
  }
  for (const [i, step] of steps.entries()) {
    const a = columns.get(step.from), b = columns.get(step.to)
    const row = part(lanes, 'signal', (numbered ? i + 1 + '. ' : '') + step.label)
    row.style.gridArea = (i + 2) + ' / ' + Math.min(a, b) + ' / auto / ' + (Math.max(a, b) + 1)
    if (a === b) row.classList.add('loop')
    else row.style.marginInline = (50 / (Math.abs(a - b) + 1)) + '%'
    if (a > b) row.classList.add('back')
    if (step.arrow.includes('--')) row.classList.add('dotted')
  }
}

// Compact directed layers. Refuse to flatten a cycle or silently drop a
// relation that would cross a node. The original source is always available.
export function graphLayout({ nodes, steps, direction }) {
  const levels = new Map()
  while (levels.size < nodes.length) {
    const before = levels.size
    for (const { id } of nodes) {
      if (levels.has(id)) continue
      const parents = steps.filter(s => s.to === id).map(s => levels.get(s.from))
      if (!parents.includes(undefined)) levels.set(id, Math.max(-1, ...parents) + 1)
    }
    if (levels.size === before) return
  }
  const horizontal = ['LR', 'RL'].includes(direction)
  const rows = Array.from({ length: Math.max(...levels.values()) + 1 }, (_, i) =>
    nodes.filter(node => levels.get(node.id) === i))
  if (['BT', 'RL'].includes(direction)) rows.reverse()
  const items = new Map()
  const labelWidth = s => 26 + s.length * 8
  const w = Math.max(94, ...nodes.flatMap(n => [n.label, ...n.members].map(labelWidth)))
  const h = Math.max(...nodes.map(n => 36 + 19 * n.members.length))
  const across = Math.max(...rows.map(row => row.length))
  const gap = Math.max(48, ...steps.map(s => labelWidth(s.label)))
  const dx = w + (horizontal ? gap : 22), dy = h + (horizontal ? 16 : 50)
  const width = ((horizontal ? rows.length : across) - 1) * dx + w
  const height = ((horizontal ? across : rows.length) - 1) * dy + h
  if (width > 1800 || height > 1500 || w > 390) return
  for (const [i, row] of rows.entries()) {
    for (const [j, node] of row.entries()) {
      const offset = j + (across - row.length) / 2
      items.set(node.id, {
        ...node,
        x: (horizontal ? i : offset) * dx + w / 2,
        y: (horizontal ? offset : i) * dy + h / 2,
        w,
        h: 36 + 19 * node.members.length,
      })
    }
  }
  const lines = []
  for (const step of steps) {
    const from = items.get(step.from), to = items.get(step.to)
    if (Math.abs(levels.get(step.from) - levels.get(step.to)) !== 1) return
    const side = horizontal ? Math.sign(to.x - from.x) : Math.sign(to.y - from.y)
    const point = (item, sign) => [
      item.x + (horizontal ? sign * item.w / 2 : 0),
      item.y + (horizontal ? 0 : sign * item.h / 2),
    ]
    lines.push({ ...step, start: point(from, side), end: point(to, -side) })
  }
  return { items, lines, width, height }
}

function graph(root, layout) {
  const plot = part(root, 'plot')
  plot.style.width = layout.width + 'px'
  plot.style.height = layout.height + 'px'
  const position = (item, x, y) => {
    item.style.left = x + 'px'
    item.style.top = y + 'px'
  }
  for (const { start: [x,y], end: [u,v], arrow, label } of layout.lines) {
    const line = part(plot, 'edge')
    position(line, x, y)
    line.style.width = Math.hypot(u - x, v - y) + 'px'
    line.style.transform = 'rotate(' + Math.atan2(v - y, u - x) + 'rad)'
    if (arrow.includes('.')) line.classList.add('dotted')
    if (arrow.startsWith('<')) line.classList.add('back')
    if (arrow.includes('|')) line.classList.add('triangle')
    if (arrow.includes('>') || arrow.includes('<')) line.classList.add('pointed')
    if (arrow.includes('*') || arrow.includes('o')) {
      line.classList.add('diamond')
      if (/^[*o]/.test(arrow)) line.classList.add('back')
      if (arrow.includes('o')) line.classList.add('open')
    }
    if (label) position(part(plot, 'edge-label', label), (x + u) / 2, (y + v) / 2)
  }
  for (const item of layout.items.values()) {
    const box = part(plot, 'node')
    position(box, item.x, item.y)
    if (item.shape) box.classList.add(item.shape)
    box.style.width = item.w + 'px'
    part(box, 'node-title', item.label)
    for (const field of item.members) part(box, 'member', field)
  }
}

export function drawing(language, source) {
  const model = diagramModel(language, source)
  if (!model) return
  const wrap = document.createElement('div')
  wrap.className = 'cv-drawing'
  wrap.tabIndex = 0
  wrap.setAttribute('role', 'img')
  wrap.setAttribute('aria-label', model.type + ' diagram. Full source below.')
  if (model.type === 'sequence') sequence(wrap, model)
  else {
    const layout = graphLayout(model)
    if (!layout) return
    graph(wrap, layout)
  }
  return wrap
}
