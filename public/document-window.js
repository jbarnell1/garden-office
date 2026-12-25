import { documentName, documentPath, documentLimits } from './contracts-documents.js'
import { sampleDocuments } from './document-example.js'
import { paper } from './document-paper.js'
import { icon } from './studio-ui.js'
import { showWorkspace } from './workspace.js'
import * as shelf from './workspace-shelf.js'

const problems = {
  missing: ['No file by that name', 'It may have been moved, renamed or never saved. Ask the desk where it went.'],
  outside: ['Outside this folder', 'The office only opens files in the folder this desk works in.'],
  unsupported: ['Not a page', 'The office opens Markdown, HTML and pictures.'],
  tooLarge: ['Too large to open here', 'Open it from the folder with another app.'],
  unavailable: ['Can’t open this file', 'Check that the folder is still connected, then try again.'],
}
const kindName = { words: 'Document', page: 'Page', picture: 'Picture' }
const control = (key, title, symbol) =>
  `<button type="button" data-doc="${key}" title="${title}" aria-label="${title}">${icon(symbol, 17)}</button>`

let motion = () => true
let desk
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !motion()

async function real(body) {
  // The hosted demo's API waits for the practice chat, which can open this window.
  const { request } = await import('./api.js')
  const res = await request('api/documents', {
    method: 'POST',
    headers: { 'x-garden': 'documents', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) return { status: 'unavailable' }
  return res.json()
}

function when(at) {
  const minutes = Math.floor((Date.now() - at) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + ' min ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' h ago'
  if (minutes < 10080) return Math.floor(minutes / 1440) + (minutes < 2880 ? ' day ago' : ' days ago')
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
const folderOf = (path) => path.split('/').slice(0, -1).join(' / ')

export function bindDocuments(enabled = () => true) {
  motion = enabled
  window.addEventListener('garden-desk', (event) => {
    desk = event.detail?.id
  })
  const placeOf = (el) => (el.closest('[data-practice=true]') ? { sample: true } : desk && { chat: desk })
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target.closest?.('button[data-document]')
      // An open document turns its own pages.
      if (!link || !event.isTrusted || link.closest('.ws-window')) return
      event.stopPropagation()
      const from = placeOf(link)
      if (from) showDocument(link, from, { path: link.dataset.document })
    },
    true,
  )
  document.addEventListener('garden-view-page', (event) => {
    if (event.target.closest('.ws-window')) return
    const { text, kind } = event.detail
    showDocument(event.target, placeOf(event.target) ?? {}, { text, kind })
  })
}

/**
 * One window for a page from the project. It joins the web pages on the desk's
 * shelf, so it can be set aside and picked up again beside them.
 * @param {HTMLElement|undefined} anchor
 * @param {{chat?:string, tree?:string|null, sample?:boolean, place?:string}} from
 * @param {{path?:string, text?:string, kind?:string}} [first] leave out for the list
 */
export function showDocument(anchor, from, first = {}) {
  if (shelf.showing()) return
  const key = first.path && 'document:' + JSON.stringify([from.chat ?? from.tree ?? '', documentPath(first.path)])
  const previous = key && shelf.existing(key)
  if (previous) return previous.resume()
  const ask = from.sample ? async (body) => sampleDocuments(body) : real
  const scope = from.chat ? { chat: from.chat } : { tree: from.tree ?? null }
  const id = crypto.randomUUID()
  const dialog = document.createElement('dialog')
  dialog.className = 'ws-window ws-live'
  if (reduced()) dialog.classList.add('ws-still')
  dialog.innerHTML = `<div class="ws-bar">
    <div class="ws-mark">${icon('file-text', 20)}</div>
    <div class="ws-title"><small></small><strong dir="auto"></strong></div>
    <div class="ws-tools">
    ${control('back', 'Previous page', 'arrow-left')}${control('list', 'Other pages in this folder', 'book-open')}
    ${control('reload', 'Read the file again', 'refresh-cw')}${control('copy', 'Copy file name', 'copy')}
    ${control('park', 'Return to desk and keep page open', 'minimize')}${control('size', 'Expand', 'expand')}
    ${control('close', 'Close', 'x')}</div></div>
    <div class="ws-page" tabindex="-1"></div><div class="ws-note" role="status"></div>`
  const btn = (name) => dialog.querySelector('[data-doc="' + name + '"]')
  const page = dialog.querySelector('.ws-page')
  const note = dialog.querySelector('.ws-note')
  const small = dialog.querySelector('small')
  const name = dialog.querySelector('strong')
  btn('park').append('Set aside')
  // Several can wait in the page at once, so only the one on screen is named.
  function present(on) {
    dialog.id = on ? 'document' : ''
    page.id = on ? 'paper' : ''
  }
  present(true)
  const item = { id, document: true, url: key || 'document:' + id, example: !!from.sample, info: {}, host: '', label: '' }
  const trail = []
  const tickets = new Set()
  let current,
    turn = 0,
    parked = false,
    closing = false
  const active = () => shelf.owns(id) && !closing
  const say = (text = '') => {
    note.textContent = text
  }
  function letGo() {
    for (const ticket of tickets) ask({ action: 'close', ticket }).catch(() => {})
    tickets.clear()
  }
  function title(label, detail) {
    name.textContent = item.label = label
    dialog.setAttribute('aria-label', label)
    small.textContent = detail
    item.host = detail
  }
  function message(heading, detail, button) {
    const box = document.createElement('div')
    box.className = 'ws-intro'
    box.innerHTML = '<div class="ws-illustration"><img alt="" src="mark.svg"></div><h2></h2><p></p>'
    box.querySelector('h2').textContent = heading
    box.querySelector('p').textContent = detail
    if (button) {
      const row = document.createElement('div')
      row.className = 'ws-actions'
      row.append(button)
      box.append(row)
    }
    page.replaceChildren(box)
  }
  const address = (ticket, path) =>
    location.origin + '/' + ticket + '/' + path.split('/').map(encodeURIComponent).join('/')

  function frame(data) {
    const view = document.createElement('iframe')
    view.className = 'paper-frame'
    view.title = documentName(data.path)
    view.referrerPolicy = 'no-referrer'
    view.setAttribute('sandbox', data.running ? 'allow-scripts' : '')
    if (data.ticket) view.src = address(data.ticket, data.path)
    else view.srcdoc = data.text
    page.replaceChildren(view)
    say(
      data.outside
        ? 'Parts of this page load from the internet. They’re left out here.'
        : data.running
          ? 'Running on its own, with no way to reach the office or the internet.'
          : data.scripts
            ? 'Shown without its scripts.'
            : '',
    )
  }
  // A page that only shows something opens at once. One that runs waits to be asked.
  function meet(data) {
    if (!data.scripts) return frame(data)
    const run = document.createElement('button')
    run.type = 'button'
    run.className = 'ws-primary'
    run.textContent = 'Open and run'
    run.onclick = async () => {
      run.disabled = true
      const mine = turn
      const { status } = await ask({ action: 'run', ticket: data.ticket }).catch(() => ({}))
      if (!active() || mine !== turn) return
      if (status !== 'ok') return failed('unavailable')
      frame({ ...data, running: true })
      btn('close').focus({ preventScroll: true })
    }
    message(
      'This page runs code',
      'It opens sealed off. It can’t reach your files, the office or the internet.',
      run,
    )
    const still = document.createElement('button')
    still.type = 'button'
    still.textContent = 'Only show it'
    still.onclick = () => frame(data)
    run.before(still)
    run.focus({ preventScroll: true })
  }
  function failed(status) {
    const [heading, detail] = problems[status] ?? problems.unavailable
    message(heading, detail)
  }
  function draw(data) {
    page.dataset.kind = data.kind
    if (data.kind === 'page') return meet(data)
    if (data.kind === 'picture') {
      const img = document.createElement('img')
      img.className = 'paper-picture'
      img.alt = documentName(data.path)
      img.onerror = () => failed('unavailable')
      img.src = address(data.ticket, data.path)
      return page.replaceChildren(img)
    }
    page.replaceChildren(
      paper({
        path: data.path,
        text: data.text,
        asset: (path) => data.ticket && address(data.ticket, path),
        report: say,
      }),
    )
  }
  function rows(data) {
    page.dataset.kind = 'list'
    if (!data.rows.length)
      return message('Nothing to read yet', 'Documents and pages your agents save in this folder will show up here.')
    const list = document.createElement('ul')
    list.className = 'paper-list'
    for (const row of data.rows) {
      const li = document.createElement('li')
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.document = row.path
      button.innerHTML = icon(row.kind === 'page' ? 'panels-top-left' : 'file-text', 19) + '<span><b></b><small></small></span><time></time>'
      button.querySelector('b').textContent = documentName(row.path)
      button.querySelector('small').textContent = [kindName[row.kind], folderOf(row.path)].filter(Boolean).join(' · ')
      button.querySelector('time').textContent = when(row.at)
      li.append(button)
      list.append(li)
    }
    page.replaceChildren(list)
    if (data.partial) say('Showing the most recent pages.')
  }

  async function visit(next, { keep = true, place = 0 } = {}) {
    if (current && keep) trail.push({ ...current, place: page.scrollTop })
    current = next
    const mine = ++turn
    const listing = !next.path && next.text === undefined
    letGo()
    say()
    delete page.dataset.kind
    btn('back').hidden = !trail.length
    btn('list').hidden = listing || (!from.sample && !from.chat && from.tree === undefined)
    btn('copy').hidden = listing
    btn('copy').title = next.path ? 'Copy file name' : 'Copy source'
    btn('copy').setAttribute('aria-label', btn('copy').title)
    btn('reload').hidden = !next.path && !listing
    title(
      listing ? 'Pages in this folder' : next.path ? documentName(next.path) : 'Page from this reply',
      listing ? from.place || 'Newest first' : next.path ? folderOf(next.path.replaceAll('\\', '/')) || kindName.words : 'Not saved as a file',
    )
    page.setAttribute('aria-busy', 'true')
    let data
    try {
      if (listing) data = await ask({ action: 'list', ...scope })
      else if (next.path) {
        // A link counts from the document it is in. A name in the text often
        // counts from the top of the folder instead.
        for (const path of [next.beside, next.path].filter(Boolean)) {
          data = await ask({ action: 'open', ...scope, path })
          if (data.status === 'ok') break
        }
      } else if (next.kind === 'words') data = { status: 'ok', kind: 'words', path: 'reply.md', text: next.text }
      else if (from.sample) data = { status: 'ok', kind: 'page', path: 'page.html', text: next.text }
      else if (next.text.length > documentLimits.reply) data = { status: 'tooLarge' }
      else data = await ask({ action: 'show', text: next.text })
    } catch {
      data = { status: 'unavailable' }
    }
    if (!active() || mine !== turn) {
      if (data.ticket) ask({ action: 'close', ticket: data.ticket }).catch(() => {})
      return
    }
    page.removeAttribute('aria-busy')
    if (data.status !== 'ok') return failed(data.status)
    if (data.ticket) tickets.add(data.ticket)
    if (listing) return rows(data)
    if (next.path) {
      current.path = data.path
      title(
        documentName(data.path),
        [folderOf(data.path) || kindName[data.kind], data.at && when(data.at)].filter(Boolean).join(' · '),
      )
    }
    draw(data)
    page.scrollTop = place
  }

  function close(immediate = false) {
    if (!active()) return
    closing = true
    letGo()
    dialog.classList.add('ws-leaving')
    dialog.inert = true
    const finish = () => {
      dialog.close()
      dialog.remove()
      shelf.release(id)
      if (!immediate && anchor?.isConnected) anchor.focus({ preventScroll: true })
    }
    if (immediate || parked || reduced()) finish()
    else setTimeout(finish, 155)
  }
  // Kept in the page while it is set aside, so a report stays where it was.
  function park() {
    if (!active() || parked) return
    parked = true
    dialog.close()
    present(false)
    shelf.release(id, true)
    if (anchor?.isConnected) anchor.focus({ preventScroll: true })
  }
  function resume() {
    if (!parked || !active() || shelf.showing()) return
    parked = false
    shelf.activate(id)
    present(true)
    dialog.showModal()
    btn('close').focus()
  }
  Object.assign(item, { resume, close, receive() {} })
  // With every place taken this one can be read, but not kept.
  const crowded = shelf.full()
  btn('park').hidden = crowded
  shelf.register(item)
  btn('park').onclick = park
  btn('close').onclick = () => close()
  btn('list').onclick = () => visit({})
  btn('reload').onclick = () => visit(current, { keep: false, place: page.scrollTop })
  btn('back').onclick = () => {
    const last = trail.pop()
    if (last) visit(last, { keep: false, place: last.place })
  }
  btn('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(current.path ?? current.text)
      say(current.path ? 'File name copied.' : 'Source copied.')
    } catch {
      say('Could not copy.')
    }
  }
  btn('size').onclick = () => {
    const wide = dialog.classList.toggle('ws-wide')
    btn('size').innerHTML = icon(wide ? 'shrink' : 'expand')
    btn('size').title = wide ? 'Restore size' : 'Expand'
    btn('size').setAttribute('aria-label', btn('size').title)
  }
  page.addEventListener('click', (event) => {
    const link = event.target.closest('button[data-document]')
    if (link) return visit({ path: link.dataset.document, beside: link.dataset.beside })
    const web = event.target.closest('button[data-web-link]')
    if (!web || !event.isTrusted) return
    if (crowded) close(true)
    else park()
    showWorkspace(anchor, web.dataset.webLink)
  })
  page.addEventListener('garden-view-page', (event) => visit({ ...event.detail }))
  dialog.oncancel = (event) => {
    event.preventDefault()
    close()
  }
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  document.body.append(dialog)
  dialog.showModal()
  btn('close').focus({ preventScroll: true })
  visit(first)
}
