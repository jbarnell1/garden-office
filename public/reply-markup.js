import { lexer } from './marked.js'

// Use Marked's GFM tokenizer only. A reply can contain arbitrary HTML,
// image URLs and model-invented protocols. None become elements or links.
// Cap the source before lexing, including possible expansion of sparse
// tables, and check the resulting tree before spending a DOM node budget.
export function replyTokens(text, budget = { remaining: 640 }) {
  if (!text || text.length > 16384 || budget.remaining <= 0) return
  const lines = text.split('\n')
  if (lines.length > 350 || lines.some(line => line.length > 2048 || line.split('|').length > 34)) return
  function allow(tokens, depth) {
    if (depth > 12) return false
    for (const token of tokens) {
      if (--budget.remaining < 0) return false
      if (token.tokens && !allow(token.tokens, depth + 1)) return false
      if (token.items && !allow(token.items, depth + 1)) return false
      if (token.type === 'table') {
        if (!allow(token.header, depth + 1)) return false
        for (const row of token.rows) if (!allow(row, depth + 1)) return false
      }
    }
    return true
  }
  try {
    const tokens = lexer(text, { gfm: true })
    if (allow(tokens, 0)) return tokens
  } catch {
    // An unparseable or deeply nested response is still readable verbatim.
  }
}

export function prose(text, budget, code) {
  function add(parent, tag, value) {
    const el = document.createElement(tag)
    if (value !== undefined) el.textContent = value
    parent.append(el)
    return el
  }
  function table(parent, token) {
    const scroll = add(parent, 'div')
    scroll.className = 'cv-table'
    scroll.tabIndex = 0
    const grid = add(scroll, 'table')
    function row(group, cells, type) {
      const tr = add(group, 'tr')
      for (const cell of cells) {
        const el = add(tr, type)
        if (type === 'th') el.scope = 'col'
        if (cell.align === 'right' || cell.align === 'center') el.style.textAlign = cell.align
        render(el, cell.tokens)
      }
    }
    row(add(grid, 'thead'), token.header, 'th')
    const body = add(grid, 'tbody')
    for (const cells of token.rows) row(body, cells, 'td')
  }
  function render(parent, tokens) {
    for (const token of tokens) {
      switch (token.type) {
        case 'space':
          break
        case 'text':
          if (token.tokens) render(parent, token.tokens)
          else parent.append(token.text)
          break
        case 'heading':
          render(add(parent, 'h' + Math.min(6, token.depth + 2)), token.tokens)
          break
        case 'paragraph':
          render(add(parent, 'p'), token.tokens)
          break
        case 'strong':
        case 'em':
        case 'del':
        case 'blockquote':
          render(add(parent, token.type), token.tokens)
          break
        case 'hr':
        case 'br':
          add(parent, token.type)
          break
        case 'list': {
          const list = add(parent, token.ordered ? 'ol' : 'ul')
          if (token.ordered) list.start = token.start
          for (const item of token.items) {
            const li = add(list, 'li')
            if (item.task) li.className = 'cv-task'
            render(li, item.tokens)
          }
          break
        }
        case 'checkbox':
          add(parent, 'span', token.checked ? '☑ ' : '☐ ')
          break
        case 'table':
          table(parent, token)
          break
        case 'code':
          parent.append(code(token.text, token.lang))
          break
        case 'codespan':
          add(parent, 'code', token.text)
          break
        case 'escape':
          parent.append(token.text)
          break
        default:
          // Preserve source even for autolinks, references and raw HTML.
          parent.append(token.raw)
      }
    }
  }
  const root = document.createDocumentFragment()
  const tokens = replyTokens(text, budget)
  if (tokens) render(root, tokens)
  else add(root, 'p', text)
  return root
}
