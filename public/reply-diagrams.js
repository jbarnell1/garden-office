// A deliberately small, offline diagram grammar. Reject the whole preview
// rather than silently omitting a relationship or executing a directive.
// Everything emitted here is data for the local drawing primitives.
export function diagramModel(language, source) {
  const syntax = language?.trim().split(/\s+/, 1)[0].toLowerCase()
  const plant = ['plantuml', 'puml', 'uml'].includes(syntax)
  if ((!plant && !['mermaid', 'mmd'].includes(syntax)) || !source || source.length > 4096) return
  const lines = source.split(/\r?\n/).map(line => line.trim().replace(/;$/, ''))
    .filter(line => line && !(plant ? /^'/ : /^%%(?!\{)/).test(line))
  if (lines.length > 48 || lines.some(line => line.length > 176)) return
  let type, direction = 'TD'
  if (plant) {
    if (lines[0] === '@startuml') {
      if (lines.pop() !== '@enduml') return
      lines.shift()
    }
    type = lines.some(line => /^class\s/.test(line)) ? 'class' : 'sequence'
  } else {
    const start = lines.shift()
    const flow = /^(?:graph|flowchart)\s+(TD|TB|BT|LR|RL)$/.exec(start)
    if (start === 'sequenceDiagram') type = 'sequence'
    else if (start === 'classDiagram') type = 'class'
    else if (flow) {
      type = 'flow'
      direction = flow[1]
    } else return
  }

  const nodes = new Map(), steps = []
  const node = (id, label, shape) => {
    if (!nodes.has(id)) nodes.set(id, { id, label: id, members: [] })
    const item = nodes.get(id)
    if (label) item.label = label
    if (shape) item.shape = shape
    return item
  }
  function connect(from, to, arrow, label = '') {
    node(from)
    node(to)
    steps.push({ from, to, arrow, label: label.trim() })
  }
  let owner, numbered = false
  for (const line of lines) {
    if (type === 'sequence') {
      if (line === 'autonumber') {
        numbered = true
        continue
      }
      const alias = /^(?:participant|actor)\s+([\w.-]+)(?:\s+as\s+(.+))?$/.exec(line)
      const quoted = /^(?:participant|actor)\s+"([^"]+)"\s+as\s+([\w.-]+)$/.exec(line)
      const message = /^([\w.]+)\s*(--?>>?|<<?--?)\s*([\w.]+)\s*:\s*(.+)$/.exec(line)
      if (alias) node(alias[1], alias[2])
      else if (quoted) node(quoted[2], quoted[1])
      else if (message) {
        const [, a, arrow, b, title] = message
        if (arrow.startsWith('<')) connect(b, a, arrow, title)
        else connect(a, b, arrow, title)
      } else return
    } else if (type === 'class') {
      if (owner) {
        if (line === '}') owner = undefined
        else if (/^[+~-]?[\w#]/.test(line)) owner.members.push(line)
        else return
        continue
      }
      const declaration = /^class\s+([\w.]+)\s*(\{)?$/.exec(line)
      const member = /^([\w.]+)\s*:\s*(.+)$/.exec(line)
      const edge = /^([\w.]+)\s*(?:"([^"]+)")?\s*(<\|--|--\|>|<\|\.\.|\.\.\|>|[o*<]?--|--[o*>]?|\.\.>?)\s*(?:"([^"]+)")?\s*([\w.]+)(?:\s*:\s*(.+))?$/.exec(line)
      if (declaration) {
        const entry = node(declaration[1])
        if (declaration[2]) owner = entry
      } else if (member) node(member[1]).members.push(member[2])
      else if (edge) {
        const [, a, left, arrow, right, b, label] = edge
        connect(a, b, arrow, [left, label, right].filter(Boolean).join(' · '))
      } else return
    } else {
      let rest = line, previous, arrow, label
      while (rest) {
        const match = /^([\w.]+)(?:\[([^\]]+)\]|\(([^)]+)\)|\{([^}]+)\})?/.exec(rest)
        if (!match) return
        const [, id, rect, round, decision] = match
        node(id, (rect || round || decision)?.replace(/^"|"$/g, ''), decision ? 'decision' : round ? 'round' : '')
        if (previous) connect(previous, id, arrow, label)
        previous = id
        rest = rest.slice(match[0].length).trim()
        if (!rest) break
        const link = /^(-->|---|==>|-\.->)\s*(?:\|([^|]+)\|\s*)?/.exec(rest)
        if (!link) return
        ;[, arrow, label] = link
        rest = rest.slice(link[0].length)
        if (!rest) return
      }
    }
  }
  if (owner || !nodes.size || nodes.size > 10 || steps.length > 28) return
  if (type === 'sequence' && !steps.length) return
  return { type, nodes: [...nodes.values()], steps, direction, numbered }
}
