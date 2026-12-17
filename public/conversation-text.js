import { icon } from './studio-ui.js'

// Render only literal text and code. No Markdown HTML, image requests or
// external link navigation. A partial fence is common in a streaming turn.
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

function body(text, report) {
  const fragment = document.createDocumentFragment()
  let inlineBudget = 96
  for (const part of textParts(text)) {
    if (part.code) {
      const block = element('div', 'cv-code')
      const bar = element('div', 'cv-code-bar')
      bar.append(element('span', '', part.language || 'Code'), copy(part.text, report))
      const code = element('pre', '', part.text)
      code.tabIndex = 0
      block.append(bar, code)
      fragment.append(block)
    } else if (part.text) {
      const paragraph = element('p')
      const spans = part.text.split(/\x60([^\x60\n]+)\x60/g, inlineBudget * 2 + 2)
      if (spans.length > inlineBudget * 2 + 1) paragraph.textContent = part.text
      else {
        inlineBudget -= (spans.length - 1) / 2
        spans.forEach((span, i) => paragraph.append(i % 2 ? element('code', '', span) : span))
      }
      fragment.append(paragraph)
    }
  }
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

function bubble(row, report, forward, plan) {
  const article = element('article', 'cv-' + row.type)
  if (row.type === 'user') {
    article.setAttribute('aria-label', 'You')
    article.textContent = row.text
  } else if (row.type === 'text') {
    article.setAttribute('aria-label', 'Agent')
    article.append(body(row.text, report))
    const controls = element('div', 'cv-reply-tools')
    controls.append(copy(row.text, report))
    if (forward) controls.append(action('Forward', 'arrow-up-right', () => forward(row.text)))
    if (plan) controls.append(action('Plan', 'sprout', () => plan(row.text)))
    article.append(controls)
  } else article.textContent = row.text
  return article
}

export function nearBottom({ scrollHeight, scrollTop, clientHeight }) {
  return scrollHeight - scrollTop - clientHeight <= 40
}

// Reconcile the changed tail only. In particular, expanded tool groups,
// selections, and scroll anchors survive identical updates and new messages.
export function streamLog(scroll, feed, jump, report, forward, plan) {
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
    for (const [i, row] of rows.entries()) {
      row.streaming = working && i === tail && row.type === 'text'
      const prior = previous[i]
      const old = feed.children[i]
      const group = row.tools && prior?.tools && prior.tools.every((text, j) => text === row.tools[j])
      if (
        prior?.type === row.type &&
        prior.text === row.text &&
        (!row.tools || (group && row.tools.length === prior.tools.length))
      ) {
        if (prior.streaming !== row.streaming) {
          old.classList.toggle('cv-stream', !!row.streaming)
          changed = true
        }
        continue
      }
      changed = true
      const next = row.type === 'tool' ? tools(row, group && old) : bubble(row, report, forward, plan)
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
