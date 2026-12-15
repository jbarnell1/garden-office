import { journalMarkup } from './journal.js'
import { icon } from './studio-ui.js'

// Filter only already-rendered, sanitized journal fields. Never search
// application logs beyond what this project has opted in to display.
export function filterHistory(root, query) {
  const words = query.trim().toLowerCase().split(/\s+/)
  const ids = []
  for (const item of root.querySelectorAll('article.thread')) {
    const text = item.textContent.toLowerCase()
    item.hidden = !words.every((word) => text.includes(word))
    if (!item.hidden) ids.push(item.dataset.entry)
  }
  root.querySelector('.empty-search').hidden = !query || !!ids.length
  return new Set(ids)
}

export function visibleEvidence(book, selected) {
  return book.rows.flatMap((group) => (selected.has(group.id) ? group.ids : []))
}

export function historyPanel({
  book,
  sheet,
  modal,
  tab,
  review,
  disconnected,
  returnable,
  windows,
  portraits,
  savingReview,
  refresh,
  onFilter,
  canBrief,
  source,
}) {
  const $ = (s) => document.querySelector(s),
    $$ = (s) => document.querySelectorAll(s)
  const y = $('.j-rows')?.scrollTop || 0
  const open = new Set([...$$('#journal details[open]')].map((el) => el.dataset.thread))
  const focus = document.activeElement
  const status = refresh ? $('#journalStatus')?.textContent : ''
  const searchWasFocused = focus.id === 'history-search'
  const cursor = searchWasFocused ? focus.selectionStart : 0
  const query = modal.open ? ($('#history-search')?.value ?? '') : ''
  sheet(
    source ? 'Source' : 'History',
    journalMarkup(book, tab, {
      reviewed: review,
      offline: disconnected,
      icon,
      returnable,
      desktopReturn: windows,
    }),
  )
  for (const face of $$('#journal [data-portrait]')) face.src = portraits[face.dataset.portrait]
  for (const el of $$('#journal details')) el.open = open.has(el.dataset.thread)
  const search = $('#history-search')
  search.value = query
  search.oninput = () => {
    const visible = filterHistory($('#journal'), search.value)
    onFilter(visibleEvidence(book, visible))
    $('[data-mark]').disabled =
      savingReview || disconnected || !book.rows.some((g) => g.fresh && visible.has(g.id))
  }
  search.oninput()
  if (canBrief) {
    const entry = document.createElement('button')
    entry.className = 'history-recent'
    entry.textContent = 'Recent activity'
    entry.dataset.act = 'briefing'
    $('#journal .j-tools').prepend(entry)
  }
  $('#journalStatus').textContent = status || ''
  if (refresh) {
    const match = [...$$('#journal button, #journal summary')].find(
      (el) =>
        el.tagName === focus.tagName &&
        (el.tagName === 'SUMMARY'
          ? el.parentElement.dataset.thread === focus.parentElement?.dataset.thread
          : JSON.stringify(el.dataset) === JSON.stringify(focus.dataset)),
    )
    if (searchWasFocused) {
      search.focus({ preventScroll: true })
      search.setSelectionRange(cursor, cursor)
    } else match?.focus({ preventScroll: true })
  } else $('#journal [aria-pressed=true]').focus({ preventScroll: true })
  $('.j-rows').scrollTop = refresh ? y : 0
}
