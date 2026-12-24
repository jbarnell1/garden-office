import { esc, icon } from './studio-ui.js'

const near = 6

// The floors beside this one, highest first as they stand in the building. A
// tall building offers its nearest storeys and a way to see all of them.
export function liftStops(count, level) {
  const start = Math.max(0, Math.min(count - near, level - near / 2))
  const stops = []
  for (let i = Math.min(count, start + near) - 1; i >= start; i--) stops.push(i)
  return stops
}

// The call buttons on the glass lift. One lamp shows where you are. The other
// floors bubble up when someone points at the lift, tabs to it or taps it.
/** @param {{ stage: Element, choose: (level: number, animate: boolean) => void, all: () => void, greet: () => void }} ports */
export function liftPanel({ stage, choose, all, greet }) {
  const root = document.createElement('div')
  root.id = 'lift-panel'
  root.hidden = true
  root.innerHTML = '<div class="lift-floors" id="lift-floors" role="group" aria-label="Choose a floor"></div><button class="lift-here" aria-controls="lift-floors" aria-expanded="false"></button>'
  stage.append(root)
  const [list, here] = root.children
  let timer,
    pinned = false,
    drawn
  const isOpen = () => root.classList.contains('open')
  function open(on) {
    clearTimeout(timer)
    if (!on) pinned = false
    if (on === isOpen()) return
    root.classList.toggle('open', on)
    here.setAttribute('aria-expanded', String(on))
    if (on) greet()
  }
  // Leave a moment to cross the gap between the lift and its buttons.
  function hover(on) {
    clearTimeout(timer)
    if (on) return open(true)
    if (!pinned) timer = setTimeout(() => !root.matches(':hover, :focus-within') && open(false), 380)
  }
  root.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && hover(true))
  root.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && hover(false))
  root.addEventListener('focusout', (e) => {
    if (!root.contains(e.relatedTarget)) hover(false)
  })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) {
      e.stopPropagation()
      open(false)
      here.focus({ preventScroll: true })
    }
    if (!['ArrowUp', 'ArrowDown'].includes(e.key) || !isOpen()) return
    e.preventDefault()
    e.stopPropagation()
    const buttons = [...root.querySelectorAll('button')]
    const at = buttons.indexOf(document.activeElement) + (e.key === 'ArrowUp' ? -1 : 1)
    buttons[Math.max(0, Math.min(buttons.length - 1, at))].focus({ preventScroll: true })
  })
  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !root.contains(e.target) && e.target.id !== 'scene') open(false)
  })
  function toggle() {
    const next = !(isOpen() && pinned)
    open(next)
    pinned = next
  }
  root.addEventListener('click', (e) => {
    const button = e.target.closest('button')
    if (!button) return
    if (button === here) return toggle()
    const focused = button.matches(':focus')
    open(false)
    if (button.dataset.lift === undefined) return all()
    choose(+button.dataset.lift, !!e.detail)
    if (focused && !root.hidden) here.focus({ preventScroll: true })
  })
  return {
    hover,
    toggle,
    get shown() {
      return !root.hidden
    },
    close: () => open(false),
    /** @param {Array<{ name: string, waiting: boolean }>} floors */
    update(floors, level) {
      const key = JSON.stringify([floors, level])
      if (key === drawn) return
      drawn = key
      const stops = liftStops(floors.length, level)
      const held = list.contains(document.activeElement) && document.activeElement.dataset.lift
      list.innerHTML =
        (floors.length > stops.length
          ? `<button><i>${icon('ellipsis', 14)}</i><span>All ${floors.length} floors</span></button>`
          : '') +
        stops
          .filter((i) => i !== level)
          .map(
            (i) =>
              `<button data-lift="${i}" class="${floors[i].waiting ? 'ask' : ''}"><i>${i + 1}</i><span dir="auto">${esc(floors[i].name)}</span>${floors[i].waiting ? '<small>Needs you</small>' : ''}</button>`,
          )
          .join('')
      // The nearest bubble leaves first, whichever way the list is long.
      ;[...list.children].reverse().forEach((el, i) => el.style.setProperty('--wait', i * 35 + 'ms'))
      here.innerHTML = `<i>${level + 1}</i>`
      here.setAttribute('aria-label', `Lift · Floor ${level + 1} of ${floors.length}`)
      const other = floors.some((f, i) => f.waiting && i !== level)
      here.classList.toggle('ask', other)
      if (held !== false) (list.querySelector(`[data-lift="${held}"]`) ?? here).focus({ preventScroll: true })
    },
    /** @param {{ left: number, top: number, width: number } | undefined} spot */
    place(spot) {
      const shown = !!spot
      if (root.hidden === shown) {
        if (!shown) {
          open(false)
          if (root.contains(document.activeElement)) document.activeElement.blur()
        }
        root.hidden = !shown
      }
      if (!spot) return
      root.style.transform = `translate(${spot.left}px, ${spot.top}px)`
      root.classList.toggle('inward', spot.left > spot.width - 110)
    },
  }
}
