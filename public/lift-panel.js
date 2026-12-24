import { esc, icon } from './studio-ui.js'

/** @typedef {{ name: string, waiting?: boolean, news?: string }} Floor */

// The other floors to offer, highest first as they stand in the building. When
// they don't all fit, one place goes to the full list. Whoever is waiting comes
// first, then the floors next door, then anything new, then the nearest others.
/** @param {Floor[]} floors @param {number} level @param {number} room how many buttons fit */
export function liftStops(floors, level, room) {
  const others = floors.map((_, i) => i).filter((i) => i !== level)
  const rank = (i) =>
    floors[i].waiting ? 0 : Math.abs(i - level) === 1 ? 1 : floors[i].news ? 2 : 3
  const all = others.length <= room
  return others
    .sort((a, b) => rank(a) - rank(b) || Math.abs(a - level) - Math.abs(b - level))
    .slice(0, all ? others.length : Math.max(1, room - 1))
    .sort((a, b) => b - a)
}

const signal = ({ waiting, news }) => (waiting ? 'Needs you' : (news ?? ''))
const tone = ({ waiting, news }) => (waiting ? 'ask' : news ? 'fresh' : '')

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
    drawn,
    floors = [],
    level = 0,
    room = 6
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
  function draw() {
    const key = JSON.stringify([floors, level, room])
    if (key === drawn || !floors.length) return
    drawn = key
    const stops = liftStops(floors, level, room)
    // Whatever is happening on a floor that didn't fit still shows on the list.
    const rest = floors.filter((_, i) => i !== level && !stops.includes(i))
    const more = rest.some((f) => f.waiting)
      ? { name: '', waiting: true }
      : rest.some((f) => f.news) && { name: '', news: 'More news' }
    const held = list.contains(document.activeElement) && document.activeElement.dataset.lift
    const row = (attribute, mark, name, floor) => {
      const text = floor && signal(floor)
      return `<button ${attribute} class="${floor ? tone(floor) : ''}"><i>${mark}</i><span><b dir="auto">${name}</b>${text ? `<small>${esc(text)}</small>` : ''}</span></button>`
    }
    list.innerHTML =
      (rest.length ? row('data-all', icon('ellipsis', 14), `All ${floors.length} floors`, more) : '') +
      stops.map((i) => row(`data-lift="${i}"`, i + 1, esc(floors[i].name), floors[i])).join('')
    // The nearest bubble leaves first, whichever way the list is long.
    ;[...list.children].reverse().forEach((el, i) => el.style.setProperty('--wait', i * 35 + 'ms'))
    const elsewhere = floors.map((f, i) => ({ ...f, i })).filter((f) => f.i !== level && signal(f))
    const urgent = elsewhere.filter((f) => f.waiting)
    here.innerHTML = `<i>${level + 1}</i>`
    here.className = 'lift-here' + (urgent.length ? ' ask' : elsewhere.length ? ' fresh' : '')
    here.setAttribute(
      'aria-label',
      [
        `Lift · Floor ${level + 1} of ${floors.length}`,
        ...[...urgent, ...elsewhere.filter((f) => !f.waiting)]
          .slice(0, 3)
          .map((f) => `Floor ${f.i + 1} · ${signal(f)}`),
      ].join('. '),
    )
    if (held !== false) (list.querySelector(`[data-lift="${held}"]`) ?? here).focus({ preventScroll: true })
  }
  return {
    hover,
    toggle,
    get shown() {
      return !root.hidden
    },
    close: () => open(false),
    /** @param {Floor[]} next */
    update(next, at) {
      floors = next
      level = at
      draw()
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
      const inward = spot.left > spot.width - 150
      root.classList.toggle('inward', inward)
      root.style.setProperty('--space', Math.floor(inward ? spot.left : spot.width - spot.left) + 5 + 'px')
      // Keep every button below the bar at the top of the scene. An open list
      // holds still while the room moves.
      if (isOpen()) return
      const [clear, height] = matchMedia('(max-width:800px)').matches ? [80, 42] : [96, 41]
      const fits = Math.max(2, Math.min(7, Math.floor((spot.top - clear) / height)))
      if (fits !== room) {
        room = fits
        draw()
      }
    },
  }
}
