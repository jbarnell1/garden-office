import { esc, icon } from './studio-ui.js'

/** @typedef {{ kind: 'person'|'place'|'floor'|'way'|'back', id: string|number, title: string, detail?: string, ask?: boolean }} Place */

/**
 * When everyone is doing the same ordinary thing, saying so on every row only
 * hides the floors and the requests. Trouble is always said.
 * @param {{ detail: string, ask?: boolean, usual?: boolean }[]} people
 */
export function repeated(people) {
  const others = people.filter((p) => p.usual !== undefined && !p.ask)
  const [first] = others
  return others.length > 1 && others.every((p) => p.usual && p.detail === first.detail) ? first.detail : undefined
}

export function matching(rows, query) {
  const wanted = query.trim().toLowerCase()
  const words = wanted.split(/\s+/)
  const found = rows.filter((row) => words.every((word) => (row.title + ' ' + (row.detail ?? '')).toLowerCase().includes(word)))
  if (!wanted) return found
  // "Floor 1" means that floor, not everyone who works on it or Floor 10.
  const rank = ({ title }) => (title.toLowerCase() === wanted ? 0 : title.toLowerCase().startsWith(wanted) ? 1 : 2)
  return found.sort((a, b) => rank(a) - rank(b))
}

// Everywhere a visitor can go without walking there. The people who need an
// answer come first.
export function walkList({ stage, choose, closed }) {
  const root = document.createElement('div')
  root.id = 'walk-list'
  root.hidden = true
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-label', 'Go to')
  root.innerHTML = `<label>${icon('search', 17)}<input type="search" placeholder="Go to a person or place" aria-label="Go to a person or place" aria-controls="walk-places" autocomplete="off" spellcheck="false"></label>
  <div id="walk-places"></div><p role="status" hidden>Nobody and nowhere by that name.</p>`
  stage.append(root)
  const field = root.querySelector('input'),
    list = root.querySelector('#walk-places'),
    none = root.querySelector('p')
  let rows = [],
    shown = []
  function draw() {
    shown = matching(rows, field.value)
    list.innerHTML = shown
      .map(
        (row, i) =>
          `<button data-i="${i}" data-kind="${row.kind}" class="${row.ask ? 'ask' : ''}">${icon({ person: 'user-round', place: 'map-pin', floor: 'layers', back: 'arrow-left' }[row.kind], 17)}<b dir="auto">${esc(row.title)}</b><small dir="auto">${esc(row.detail ?? '')}</small></button>`,
      )
      .join('')
    none.hidden = shown.length > 0
  }
  function close(chosen) {
    if (root.hidden) return
    root.hidden = true
    closed(chosen)
  }
  const pick = (row) => {
    if (!row) return
    close(true)
    choose(row)
  }
  field.oninput = draw
  list.onclick = (e) => pick(shown[e.target.closest('button')?.dataset.i])
  /** What a key means here. False leaves it to the browser. */
  function press(key) {
    if (key === 'Escape') return close()
    const buttons = [...list.children]
    const at = buttons.indexOf(document.activeElement)
    if (key === 'Enter') return at < 0 && pick(shown[0])
    const step = { ArrowDown: 1, ArrowUp: -1 }[key]
    if (!step) return false
    if (at + step < 0) field.focus()
    else buttons[Math.min(at + step, buttons.length - 1)]?.focus()
  }
  root.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    e.stopPropagation()
    if ((e.key === 'Enter' && e.repeat) || press(e.key) !== false) e.preventDefault()
  })
  root.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !root.contains(e.relatedTarget)) close()
  })
  return {
    get open() {
      return !root.hidden
    },
    show(next, prompt = 'Go to a person or place') {
      rows = next
      field.value = ''
      field.placeholder = prompt
      field.setAttribute('aria-label', prompt)
      root.setAttribute('aria-label', prompt)
      root.hidden = false
      draw()
      field.focus({ preventScroll: true })
    },
    close,
    /** The same keys from a controller, which can't click what it rests on. */
    press(key) {
      const { activeElement } = document
      if (key === 'Enter' && list.contains(activeElement)) activeElement.click()
      else press(key)
    },
  }
}
