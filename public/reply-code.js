import { patchLines, permissionText } from './review-lines.js'

// Literal text throughout. A small set of lexical cues for reading snippets,
// without evaluating grammars, creating HTML, or spending work on live deltas.
const keywords = new Set(
  'as async await break case catch class const continue default def do else enum export extends finally fn for from func function if implements import in interface let match new null None package private public raise return static struct switch this throw true false True False try type typeof undefined var void while with yield SELECT UPDATE FROM JOIN WHERE AND OR INSERT INTO AS ORDER BY'.split(
    ' ',
  ),
)
const languages =
  /^(js|ts|jsx|tsx|javascript|typescript|python|py|rb|ruby|sh|shell|bash|zsh|go|rs|rust|java|json|jsonc|sql|c|cpp|css|swift|kotlin|cs|c#|yaml|yml|toml)$/
const token =
  /"(?:\\[^\n]|[^"\\\n])*"|'(?:\\[^\n]|[^'\\\n])*'|\b[a-zA-Z_]\w*|\b\d+(?:\.\d+)?\b|\/\/[^\n]*|#[^\n]*|--[^\n]*/g
function span(kind, text) {
  const node = document.createElement('span')
  node.className = 'cv-syntax-' + kind
  node.textContent = text
  return node
}
export function readCode(pre, text, language, bar) {
  pre.textContent = text
  if (!text || text.length > 24000) return
  const lang = language?.toLowerCase().split(/\s/, 1)[0]
  const fragment = document.createDocumentFragment()
  if (lang === 'diff' || lang === 'patch') {
    const { rows, added, removed } = patchLines(text)
    if (rows.length > 500 || rows.map((r) => r.text).join('\n') !== text.replace(/\n$/, '')) return
    for (const row of rows) {
      fragment.append(span(row.kind, row.text), '\n')
    }
    if (!text.endsWith('\n')) fragment.lastChild?.remove()
    if (added || removed) bar?.firstElementChild?.append(' · +' + added + ' −' + removed)
  } else if (languages.test(lang)) {
    let offset = 0,
      count = 0
    for (const hit of text.matchAll(token)) {
      const s = hit[0]
      const kind = keywords.has(s)
        ? 'keyword'
        : /^['"]/.test(s)
          ? 'string'
          : /^\d/.test(s)
            ? 'number'
            : /^(#|\/\/|--)/.test(s)
              ? 'note'
              : ''
      if (!kind) continue
      if (++count > 400) return
      fragment.append(text.slice(offset, hit.index), span(kind, s))
      offset = hit.index + s.length
    }
    fragment.append(text.slice(offset))
  } else return
  pre.replaceChildren(fragment)
}

// File objects remain local to a staged draft. The preview is never sent
// separately or fetched from a path or URL supplied by a provider.
export function previewFile(item, file) {
  const details = document.createElement('details')
  details.className = 'cv-inspect'
  const summary = document.createElement('summary')
  summary.textContent = 'Preview'
  summary.setAttribute('aria-label', 'Preview ' + item.name)
  const body = document.createElement('div')
  details.append(summary, body)
  details.ontoggle = async () => {
    body.replaceChildren()
    if (!details.open) return
    for (const other of details.parentNode?.querySelectorAll('.cv-inspect') ?? [])
      if (other !== details) other.open = false
    const extension = /\.(png|jpe?g|gif|webp)$/i.exec(item.name)?.[1]
    const mime = file.type || (extension && 'image/' + extension.toLowerCase().replace(/^jpg$/, 'jpeg'))
    try {
      if (/^image\/(png|jpeg|gif|webp)$/i.test(mime)) {
        const reader = new FileReader()
        reader.onload = () => {
          if (!details.open || !details.isConnected) return
          const img = document.createElement('img')
          img.alt = item.name
          img.src = String(reader.result)
          img.onerror = () => {
            body.textContent = 'Image preview unavailable.'
          }
          body.replaceChildren(img)
        }
        reader.readAsDataURL(file.slice(0, file.size, mime))
      } else {
        const value = await file.slice(0, 24000).text()
        if (!details.open || !details.isConnected) return
        const pre = document.createElement('pre')
        pre.tabIndex = 0
        readCode(pre, permissionText(value.replaceAll('\r\n', '\n')), item.name.split('.').pop())
        body.replaceChildren(pre)
        if (file.size > 24000) body.append('Showing the beginning only. Send includes the whole file.')
      }
    } catch {
      body.textContent = 'Preview unavailable.'
    }
  }
  return details
}
