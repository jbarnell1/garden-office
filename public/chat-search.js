// Only index the displayed text column. Opaque keys, button labels and
// unrendered host fields never participate in matching.
export const normalize = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function chatMatches(text, query) {
  const words = normalize(query).match(/(?:worktree|desk|chat)\s+\d+\b|\S+/g) || []
  const row = normalize(text)
  return words.every((word) => {
    const address = /^(worktree|desk|chat)\s+(\d+)$/.exec(word)
    if (!address) return row.includes(word)
    const [, field, number] = address
    return new RegExp('\\b' + field + ' ' + Number(number) + '\\b').test(row)
  })
}

export function bindChatSearch(section, query = '') {
  const input = section.querySelector('.chat-find input')
  if (!input) return
  const count = section.querySelector('.chat-find span')
  const empty = section.querySelector('.chat-empty')
  const clearAll = section.querySelector('[data-clear-labels]')
  const groups = [...section.querySelectorAll('.chat-group')].map((group) => ({
    group,
    details: group.querySelector('details'),
    rows: [...group.querySelectorAll('article')].map((article) => ({
      article,
      column: article.querySelector('div'),
    })),
  }))
  let searching = false
  function update() {
    const term = input.value.trim()
    let hits = 0
    for (const entry of groups) {
      const { group, rows, details } = entry
      let matches = 0,
        folded = 0
      for (const { article, column } of rows) {
        const match = chatMatches(column.textContent, term)
        article.hidden = !match
        if (!match) continue
        matches++
        if (details?.contains(article)) folded++
      }
      if (details) {
        if (!searching) entry.expanded = details.open
        details.hidden = !folded
        details.open = term ? !!folded : entry.expanded
        details.querySelector('summary').hidden = !!term
      }
      group.hidden = !matches
      hits += matches
    }
    searching = !!term
    if (clearAll) clearAll.hidden = searching
    count.textContent = term ? hits + (hits === 1 ? ' match' : ' matches') : ''
    empty.hidden = !!hits
  }
  input.value = query
  input.oninput = () => {
    update()
    const dialog = section.closest('dialog')
    if (dialog.scrollTop > 0) dialog.scrollTop = 0
  }
  section.addEventListener('keydown', (event) => {
    if (event.isComposing) return
    if (event.key === 'Escape' && input.value) {
      event.preventDefault()
      input.value = ''
      update()
      input.focus()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const buttons = [input]
    for (const { rows, details } of groups) {
      for (const { article } of rows) {
        if (article.hidden || (!details?.open && details?.contains(article))) continue
        buttons.push(article.querySelector('[data-visit], [data-chat]') || article.querySelector('button'))
      }
    }
    const i = buttons.indexOf(event.target)
    if (i < 0) return
    event.preventDefault()
    buttons[i + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
  })
  update()
  return input
}
