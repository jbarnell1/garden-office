import { icon } from './studio-ui.js'

// A small figure on the front steps, for anyone who hasn't walked
// in yet. Pointing at the steps, or reaching it with Tab, says what it does.
// After the first visit the entrance is quiet again.
/** @param {{ stage: Element, enter: () => void }} ports */
export function doorNote({ stage, enter }) {
  const root = document.createElement('button')
  root.id = 'door-note'
  root.hidden = true
  root.setAttribute('aria-label', 'Step inside and walk around')
  root.innerHTML = `<span>${icon('person-standing', 15)}<b>Step inside<kbd>I</kbd></b></span>`
  stage.append(root)
  root.onclick = enter
  return {
    /** @param {{ left: number, top: number } | undefined} spot */
    place(spot) {
      if (root.hidden === !!spot) root.hidden = !spot
      if (spot) root.style.transform = `translate(${spot.left}px, ${spot.top}px)`
    },
    /** The pointer is on the steps themselves. */
    point: (on) => root.classList.toggle('on', on),
  }
}
