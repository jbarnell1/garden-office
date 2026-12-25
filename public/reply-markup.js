import { decorateLink, referenceUrl } from './connected-sites.js'
import { webAddress } from './web-address.js'
import { lexer } from './marked.js'
import { documentName, documentPath } from './contracts-documents.js'
import { icon } from './studio-ui.js'

// Use Marked's GFM tokenizer only. A reply can contain arbitrary HTML,
// image URLs and model-invented protocols. Only web links get a preview button.
// Cap the source before lexing, including possible expansion of sparse
// tables, and check the resulting tree before spending a DOM node budget.
const replySize = { text: 16384, lines: 350, line: 2048 }
export function replyTokens(text, budget = { remaining: 640 }, size = replySize) {
  if (!text || text.length > size.text || budget.remaining <= 0) return
  const lines = text.split('\n')
  if (lines.length > size.lines || lines.some((line) => line.length > size.line || line.split('|').length > 34))
    return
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

// Names of files that read better as a page. A site's own path keeps its
// address, so github.com/team/repo/README.md is still a web link.
const fileNames =
  /(?:^|[\s("'“‘])((?:[a-z]:[\\/]|\.{0,2}[\\/])?(?:[\w.@+-]+[\\/])*[\w.@+-]*\w\.(?:md|markdown|html?|svg|png|jpe?g|gif|webp)(?::\d+(?:-\d+)?)?)(?=$|[\s,;:!?)"'”’]|\.(?:\s|$))/gi
const siteFirst = /^(?:[a-z0-9-]+\.)+[a-z]{2,}[\\/]/i

/** A button that opens a file from the project. It holds a name, never a promise that the file is there. */
export function documentLink(path, label = path) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'ws-link ws-file'
  el.innerHTML = icon('file-text', 14)
  el.append(label)
  el.title = path
  el.dataset.document = path
  el.setAttribute('aria-label', label + ' · Open ' + documentName(path))
  el.setAttribute('aria-haspopup', 'dialog')
  return el
}

// A document has room for more than a reply, and says how to draw its own
// pictures, links to other places in it and pieces of HTML.
export function prose(text, budget, code, { size, open = documentLink, image, html, heading } = {}) {
  function add(parent, tag, value) {
    const el = document.createElement(tag)
    if (value !== undefined) el.textContent = value
    parent.append(el)
    return el
  }
  function link(parent, href, label, raw) {
    const target = webAddress(href)
    if (!target) return parent.append(raw)
    const el = add(parent, 'button', label || target.host)
    el.type = 'button'
    el.className = 'ws-link'
    el.title = target.href
    el.dataset.webLink = target.href
    el.setAttribute('aria-label', (label || target.host) + ' · ' + target.host)
    el.setAttribute('aria-haspopup', 'dialog')
    decorateLink(el, target)
  }
  function implicitAddress(name) {
    return (/^(?:localhost:|127\.0\.0\.1:)/i.test(name) ? 'http://' : 'https://') + name
  }
  const bare =
    /(?:^|[\s(])((?:https?:\/\/\[[0-9a-f:]+\]|(?:localhost|127\.0\.0\.1)(?=:\d)|(?:[a-z0-9-]+\.)+(?:[a-z]{2,}(?=\/|:\d)|(?:com|org|net|dev|io|app|cloud|ai|co|edu|gov|uk|de|jp|us|ca|au|me|info|tech|xyz)(?=$|[\s,;!?)\]]|\.(?:\s|$))))(?::\d{1,5})?(?:[/?#][^\s<>"\x60]*)?)/gi
  function labelText(token) {
    if (token.tokens) return token.tokens.map(labelText).join('')
    return token.text || token.raw
  }
  function references(parent, text) {
    let last = 0
    for (const match of text.matchAll(
      /(?:^|[\s(])([A-Z][A-Z0-9]{1,15}-[1-9]\d{0,8}|[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_.-]{1,100}#[1-9]\d{0,8})(?=$|[\s,.;:!?)\]])/g,
    )) {
      const name = match[1],
        href = referenceUrl(name)
      if (!href) continue
      if (budget.remaining-- <= 0) break
      const i = match.index + match[0].length - name.length
      parent.append(text.slice(last, i))
      link(parent, href, name, name)
      last = i + name.length
    }
    parent.append(text.slice(last))
  }
  function plain(parent, text) {
    let last = 0
    for (const match of text.matchAll(fileNames)) {
      const name = match[1]
      const file = !siteFirst.test(name) && documentPath(name)
      const button = file && budget.remaining-- > 0 && open(file, name)
      if (!button) continue
      const i = match.index + match[0].length - name.length
      addresses(parent, text.slice(last, i))
      parent.append(button)
      last = i + name.length
    }
    addresses(parent, text.slice(last))
  }
  function addresses(parent, text) {
    // GFM already covers protocol links and www. Also accept bare site paths
    // and explicit ports from dev servers.
    let last = 0
    for (const match of text.matchAll(bare)) {
      if (budget.remaining-- <= 0) break
      const name = match[1].replace(/[.,;:!?)\]]+$/, '')
      const i = match.index + match[0].length - match[1].length
      references(parent, text.slice(last, i))
      link(parent, /^https?:/i.test(name) ? name : implicitAddress(name), name, name)
      last = i + name.length
    }
    references(parent, text.slice(last))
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
          else plain(parent, token.text)
          break
        case 'link': {
          const href = /^www\./i.test(token.raw)
            ? 'https://' + token.text
            : token.href.startsWith('//')
              ? 'https:' + token.href
              : token.href
          // An address without a protocol can end like a file: site.dev/a.md.
          const file = !siteFirst.test(href) && documentPath(href)
          const button = (file || (heading && href.startsWith('#'))) && open(file || href, labelText(token))
          if (button) {
            parent.append(button)
            break
          }
          const implicit = href.match(bare)?.[0] === href && !/^https?:/i.test(href)
          link(parent, implicit ? implicitAddress(href) : href, labelText(token), token.raw)
          break
        }
        case 'heading':
          {
            const title = add(parent, 'h' + Math.min(6, token.depth + (heading ? 1 : 2)))
            render(title, token.tokens)
            heading?.(title)
          }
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
          {
            const file = !/\s/.test(token.text) && !siteFirst.test(token.text) && documentPath(token.text)
            const button = file && open(file, token.text)
            if (button) parent.append(button)
            else add(parent, 'code', token.text)
          }
          break
        case 'escape':
          parent.append(token.text)
          break
        default: {
          // Preserve images and raw HTML without fetching or interpreting them.
          const drawn = token.type === 'image' ? image?.(token) : token.type === 'html' && html?.(token)
          parent.append(drawn || token.raw)
        }
      }
    }
  }
  const root = document.createDocumentFragment()
  const tokens = replyTokens(text, budget, size)
  if (tokens) render(root, tokens)
  else add(root, 'p', text)
  return root
}
