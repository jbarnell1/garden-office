import { icon } from './studio-ui.js'

// A small bubble over the meeting table while there is something to go
// through together. With nothing new, the table is only a table.
/** @param {{ stage: Element, start: () => void }} ports */
export function tableNote({ stage, start }) {
  const root = document.createElement('button')
  root.id = 'table-note'
  root.hidden = true
  stage.append(root)
  root.onclick = start
  let words = ''
  return {
    /** @param {string} text what is waiting, or nothing */
    say(text) {
      if (text === words) return
      words = text
      root.innerHTML = `<span>${icon('messages-square', 14)}<b></b></span>`
      root.querySelector('b').textContent = text
      root.setAttribute('aria-label', 'Start standup · ' + text)
    },
    /** @param {{ left: number, top: number } | undefined} spot */
    place(spot) {
      const shown = !!(spot && words)
      if (root.hidden === shown) root.hidden = !shown
      if (shown) root.style.transform = `translate(${spot.left}px, ${spot.top}px)`
    },
  }
}
