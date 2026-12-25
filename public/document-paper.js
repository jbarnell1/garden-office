import { codeBlocks } from './conversation-text.js'
import { besideDocument, documentKind, documentPath } from './contracts-documents.js'
import { documentLink, prose } from './reply-markup.js'
import { webAddress } from './web-address.js'

// A project's own notes run longer than a reply. Past this they stay readable
// as plain text instead of holding up the office.
const size = { text: 240000, lines: 6000, line: 12000 }
const nodes = 16000
const picture = /^data:image\/(?:png|jpe?g|gif|webp|svg\+xml)[;,]/i

const slug = (text) =>
  text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')

function element(tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text !== undefined) el.textContent = text
  return el
}

// Settings some tools keep at the top of a note. Worth having, not worth reading first.
function frontMatter(text) {
  const match = /^---\r?\n([\s\S]{1,4000}?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  return match ? [match[1], text.slice(match[0].length)] : [undefined, text]
}

/**
 * A Markdown file as a page, drawn from the same tokens as a reply.
 * @param {{path:string, text:string, asset:(path:string)=>string|undefined, report:(text:string)=>void}} source
 */
export function paper({ path, text, asset, report }) {
  const article = element('article', 'cv-text')
  const [settings, body] = frontMatter(text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n'))
  const headings = new Map()
  function image(src, alt) {
    const beside = besideDocument(path, src)
    const url = picture.test(src) ? src : beside && documentKind(beside) === 'picture' && asset(beside)
    if (!url) {
      const target = webAddress(src)
      return element('span', 'paper-missing', 'Picture not shown' + (alt ? ' · ' + alt : '') + (target ? ' · ' + target.host : ''))
    }
    const img = element('img')
    img.alt = alt || ''
    img.loading = 'lazy'
    img.onerror = () => img.replaceWith(element('span', 'paper-missing', 'Picture not found' + (alt ? ' · ' + alt : '')))
    img.src = url
    return img
  }
  function open(href, label) {
    if (href.startsWith('#')) {
      const link = element('button', 'ws-link ws-here', label)
      link.type = 'button'
      link.onclick = () => {
        const id = decodeURIComponent(href.slice(1)).toLowerCase()
        const place = headings.get(id)
        place?.scrollIntoView({ block: 'start' })
        place?.focus({ preventScroll: true })
      }
      return link
    }
    // A name in the text can be written from the project's top folder.
    const link = documentLink(href, label)
    const beside = besideDocument(path, href)
    if (beside && beside !== documentPath(href)) link.dataset.beside = beside
    return link
  }
  // HTML inside a note is read for its words, pictures and links. The parser
  // builds a separate, inert document, and nothing of it is copied across.
  function html({ raw, block }) {
    const parts = block ? element('p') : document.createDocumentFragment()
    const inert = new DOMParser().parseFromString(raw.replace(/<!--[\s\S]*?(?:-->|$)/g, ''), 'text/html')
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) parts.append(child.data.replace(/\s+/g, ' '))
        else if (child.nodeType !== 1 || /^(?:script|style|template|iframe|object|svg)$/i.test(child.tagName)) continue
        else if (child.tagName === 'IMG') parts.append(image(child.getAttribute('src') ?? '', child.getAttribute('alt')))
        else if (child.tagName === 'BR') parts.append(element('br'))
        else if (child.tagName === 'A' && webAddress(child.getAttribute('href') ?? '') && child.textContent.trim()) {
          const target = webAddress(child.getAttribute('href'))
          const link = element('button', 'ws-link', child.textContent.trim())
          link.type = 'button'
          link.dataset.webLink = link.title = target.href
          parts.append(link)
        } else walk(child)
      }
    }
    walk(inert.body)
    return parts.childElementCount || parts.textContent.trim() ? parts : document.createDocumentFragment()
  }
  if (settings) {
    const details = element('details', 'paper-settings')
    details.append(element('summary', '', 'File settings'), element('pre', '', settings))
    article.append(details)
  }
  article.append(
    prose(body, { remaining: nodes }, codeBlocks(report, false, 24), {
      size,
      open,
      html,
      image: (token) => image(token.href ?? '', token.text),
      heading(title) {
        const base = slug(title.textContent)
        let id = base
        for (let i = 1; headings.has(id); i++) id = base + '-' + i
        headings.set(id, title)
        title.tabIndex = -1
      },
    }),
  )
  return article
}
