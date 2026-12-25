import { proposedJobs } from './intake-prompt.js'
import { icon } from './studio-ui.js'
import { readCode } from './reply-code.js'
import { prose } from './reply-markup.js'
import { drawing } from './reply-drawing.js'

// Preserve exact fenced code for copying, including an unfinished stream.
export function textParts(text) {
  const parts = []
  let from = 0
  const fences = /^ {0,3}(\x60{3,}|~{3,})([^\r\n]*)\r?$/gm
  let open, match
  while ((match = fences.exec(text))) {
    // Prevent a pathological response made of thousands of tiny fences
    // from generating a button and several nested elements for every line.
    if (parts.length >= 64) return [{ text }]
    if (!open) {
      if (match.index > from) parts.push({ text: text.slice(from, match.index).replace(/\r?\n$/, '') })
      open = { fence: match[1], language: match[2].trim().slice(0, 36) }
    } else {
      if (match[1][0] !== open.fence[0] || match[1].length < open.fence.length || match[2].trim()) continue
      parts.push({
        code: true,
        language: open.language,
        text: text.slice(from, match.index).replace(/\r?\n$/, ''),
      })
      open = undefined
    }
    from = fences.lastIndex + (text[fences.lastIndex] === '\n' ? 1 : 0)
  }
  if (open) parts.push({ code: true, language: open.language, text: text.slice(from) })
  else if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}

const kinds = new Set(['user', 'text', 'tool', 'error', 'note'])
export function messageRows(messages) {
  const rows = []
  for (const item of messages) {
    if (!kinds.has(item?.type) || typeof item.text !== 'string' || !item.text) continue
    if (item.type === 'tool') {
      if (rows.at(-1)?.type !== 'tool') rows.push({ type: 'tool', tools: [] })
      rows.at(-1).tools.push(item.text)
    } else rows.push({ type: item.type, text: item.text })
  }
  return rows
}

function element(tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text !== undefined) el.textContent = text
  return el
}

function action(label, image, callback) {
  const button = element('button')
  button.type = 'button'
  button.innerHTML = icon(image, 14)
  button.append(label)
  button.addEventListener('click', callback)
  return button
}

function copy(text, report) {
  return action('Copy', 'copy', async (event) => {
    const button = event.currentTarget
    try {
      await navigator.clipboard.writeText(text)
      if (button.isConnected) {
        button.innerHTML = icon('check', 14)
        button.append('Copied')
      }
    } catch {
      if (button.isConnected) report('Could not copy. Select the text to copy it manually.')
    }
  })
}

const pages = { html: 'page', htm: 'page', svg: 'page', markdown: 'words', md: 'words' }
export function codeBlocks(report, streaming, previews = streaming ? 0 : 3) {
  return function codeBlock(value, language) {
    const block = element('div', 'cv-code')
    const bar = element('div', 'cv-code-bar')
    bar.append(element('span', '', language || 'Code'), copy(value, report))
    const kind = !streaming && value.trim() && pages[language?.toLowerCase()]
    if (kind) {
      const view = action('View as page', 'file-text', () =>
        view.dispatchEvent(new CustomEvent('garden-view-page', { bubbles: true, detail: { text: value, kind } })),
      )
      view.setAttribute('aria-haspopup', 'dialog')
      bar.append(view)
    }
    const code = element('pre', '', value)
    if (!streaming) readCode(code, value, language, bar)
    code.tabIndex = 0
    const preview = previews && drawing(language, value)
    if (preview) {
      previews--
      const source = element('details', 'cv-source')
      source.append(element('summary', '', 'View source'), code)
      block.append(bar, preview, source)
    } else block.append(bar, code)
    return block
  }
}

function body(text, report, streaming) {
  const fragment = document.createDocumentFragment()
  const budget = { remaining: 640 }
  const codeBlock = codeBlocks(report, streaming)
  const parts = textParts(text)
  if (parts.length === 1 && !parts[0].code && /^ {0,3}(?:\x60{3}|~{3})/m.test(text))
    return element('p', '', text)
  for (const part of parts)
    fragment.append(part.code ? codeBlock(part.text, part.language) : prose(part.text, budget, codeBlock))
  return fragment
}

function tools(row, existing) {
  const box = existing || element('details', 'cv-tool')
  if (!existing) {
    const summary = element('summary')
    summary.innerHTML = icon('code-2', 15)
    summary.append(element('span'), element('small'))
    summary.insertAdjacentHTML('beforeend', icon('chevron-down', 14))
    box.append(summary)
  }
  const summary = box.firstElementChild
  summary.querySelector('span').textContent =
    row.tools.length === 1 ? 'Tool activity' : row.tools.length + ' tool updates'
  summary.querySelector('small').textContent = row.tools.at(-1).trim().split('\n', 1)[0].slice(0, 72)
  for (let i = 0; i < row.tools.length; i++) {
    const current = box.children[i + 1]
    if (!current) box.append(element('pre', '', row.tools[i]))
    else if (current.textContent !== row.tools[i]) current.textContent = row.tools[i]
  }
  while (box.children.length > row.tools.length + 1) box.lastElementChild.remove()
  return box
}

function bubble(row, report, forward, plan, refine) {
  const article = element('article', 'cv-' + row.type)
  if (row.type === 'user') {
    article.setAttribute('aria-label', 'You')
    article.textContent = row.text
  } else if (row.type === 'text') {
    article.setAttribute('aria-label', 'Agent')
    article.append(body(row.text, report, row.streaming))
    for(const sheet of article.querySelectorAll('.cv-table,.cv-drawing')){
      const table=sheet.classList.contains('cv-table')
      const button=action(table?'Expand table':'Expand diagram','expand',()=>{
        sheet.dispatchEvent(new CustomEvent('garden-expand-reply',{bubbles:true}))
      })
      button.className='cv-open-sheet'
      if(table)sheet.before(button)
      else sheet.previousElementSibling.append(button)
    }
    const controls = element('div', 'cv-reply-tools')
    controls.append(copy(row.text, report))
    if (forward) controls.append(action('Forward', 'arrow-up-right', () => forward(row.text)))
    if (plan && !row.streaming) {
      const count = row.goal && proposedJobs(row.text)?.length
      const label = count ? 'Review ' + count + (count === 1 ? ' role' : ' roles') : 'Suggest team'
      if (count && refine) controls.append(action('Adjust with Maya', 'messages-square', () => refine(row.goal)))
      controls.append(action(label, 'sprout', () => plan(row.text, row.goal)))
    }
    article.append(controls)
  } else article.textContent = row.text
  return article
}

export function nearBottom({ scrollHeight, scrollTop, clientHeight }) {
  return scrollHeight - scrollTop - clientHeight <= 40
}

// Reconcile the changed tail only. In particular, expanded tool groups,
// selections, and scroll anchors survive identical updates and new messages.
export function streamLog(scroll, feed, jump, report, forward, plan, refine) {
  let previous = []
  let following = true
  let height
  function bottom() {
    scroll.scrollTop = scroll.scrollHeight
    following = true
    jump.hidden = true
  }
  jump.onclick = bottom
  function track() {
    following = nearBottom(scroll)
    jump.hidden = following
  }
  scroll.onscroll = track
  scroll.addEventListener('toggle', track, true)
  return (messages, working, first) => {
    const rows = messageRows(messages)
    const tail = rows.length - 1
    let changed = rows.length !== previous.length
    let goal
    for (const [i, row] of rows.entries()) {
      if (row.type === 'user') goal = row.text
      if (plan && row.type === 'text') row.goal = goal
      row.streaming = working && i === tail && row.type === 'text'
      const prior = previous[i]
      const old = feed.children[i]
      const group = row.tools && prior?.tools && prior.tools.every((text, j) => text === row.tools[j])
      if (
        prior?.type === row.type &&
        prior.text === row.text &&
        prior.goal === row.goal &&
        !(plan && row.type === 'text' && row.streaming !== prior.streaming) &&
        !(prior.streaming && !row.streaming && /(?:mermaid|mmd|uml)/i.test(row.text)) &&
        (!row.tools || (group && row.tools.length === prior.tools.length))
      ) {
        if (prior.streaming !== row.streaming) {
          old.classList.toggle('cv-stream', !!row.streaming)
          changed = true
        }
        continue
      }
      changed = true
      const next = row.type === 'tool' ? tools(row, group && old) : bubble(row, report, forward, plan, refine)
      next.classList.toggle('cv-stream', !!row.streaming)
      if (!old) feed.append(next)
      else if (old !== next) old.replaceWith(next)
    }
    while (feed.children.length > rows.length) feed.lastElementChild.remove()
    previous = rows
    const resized = height !== scroll.clientHeight
    height = scroll.clientHeight
    if (first || (following && (changed || resized))) bottom()
    else track()
  }
}
