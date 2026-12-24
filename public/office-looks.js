import { locations } from './climate.js'
import { esc, icon } from './studio-ui.js'

// Postcards of your other offices, beside the landscapes they stand in.
// Choosing one dresses this office to match at once, and one step puts it
// back. The people, desks and conversations here never move.
/**
 * @param {HTMLElement | null} root
 * @param {{ read: () => Promise<Array<{key: string, name: string, look: any}>>, wear: (look: any) => any }} ports
 */
export async function lookShelf(root, { read, wear }) {
  const rows = await read().catch(() => [])
  if (!root?.isConnected || !rows.length) return
  root.innerHTML = `<div class="between"><h2>Match another office</h2>
      <button type="button" class="look-back" hidden>${icon('rotate-ccw', 14)} Put it back</button></div>
    <div class="look-row">${rows
      .map(
        ({ name, look }, i) => `<button type="button" data-look="${i}" aria-pressed="false">
        <img loading="lazy" alt="" src="card-${look.light.region}.webp"><b dir="auto">${esc(name)}</b>
      </button>`,
      )
      .join('')}</div>
    <small role="status">Copies the landscape, light, room shape and furnishings.</small>`
  root.hidden = false
  const back = root.querySelector('.look-back')
  const status = root.querySelector('[role=status]')
  let before
  function mark(chosen) {
    for (const button of root.querySelectorAll('[data-look]'))
      button.setAttribute('aria-pressed', String(button === chosen))
    back.hidden = !before
  }
  root.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button === back) {
      wear(before)
      before = undefined
      mark()
      status.textContent = 'Back to how it was.'
      root.querySelector('[data-look]').focus({ preventScroll: true })
      return
    }
    const { name, look } = rows[+button.dataset.look]
    // Trying several in a row still returns to the look you came in with.
    const previous = wear(look)
    before ??= previous
    mark(button)
    status.textContent = 'Matches ' + name + ' in ' + locations[look.light.region] + '. Your desks and people stay as they were.'
  }
}
