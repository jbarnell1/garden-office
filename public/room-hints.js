import { officeCat } from './contracts-cat.js'

const titles = {
  telescope: 'Stargaze',
  exhibit: 'Visit the desk',
  records: 'Visit the turntable',
  library: 'Read the project’s pages',
  gather: 'Start or resume standup',
  light: 'Light and landscape',
  layout: 'Plan the layout',
  board: 'Planning board',
  lift: 'Choose a floor',
  coffee: 'Watch a coffee break',
  pet: 'Say hello to {cat}',
  marmalade: 'Visit the cat tree',
  tend: 'Tend the garden',
  garden: 'Visit the corner garden',
  seat: 'Take a seat outside',
  windowSeat: 'Visit the window seat',
  campus: 'Walk down to the campus',
  letterbox: 'See what came in',
  sign: 'Your offices',
  review: 'See the pull request',
  cloud: 'Your cloud sessions',
  food: 'Invite {cat} for a snack',
  water: 'Invite {cat} for a drink',
}

// Use the same settled pointer as the desk preview. No permanent pins,
// continuous picking or timer of our own while someone orbits the room.
export function roomHints(canvas, options = {}) {
  const hint = document.createElement('span')
  hint.id = 'roomHint'
  hint.hidden = true
  hint.setAttribute('aria-hidden', 'true')
  canvas.after(hint)
  let origin
  function clear() {
    if (!origin) return
    origin = undefined
    delete canvas.dataset.hover
    hint.hidden = true
  }
  canvas.addEventListener('pointermove', (e) => {
    if (origin && Math.hypot(e.offsetX - origin.x, e.offsetY - origin.y) > 6) clear()
  })
  for (const event of ['pointerdown', 'pointerleave', 'wheel'])
    canvas.addEventListener(event, clear, { passive: true })
  window.addEventListener('keydown', clear, true)
  window.addEventListener('blur', clear)
  window.addEventListener('resize', clear)
  return (action, x, y, silent, label) => {
    // An empty desk answers with its own card. Only the pointer changes here.
    if (action === 'invite') {
      origin = { x, y }
      canvas.dataset.hover = action
      hint.hidden = true
      return
    }
    if (!titles[action]) return clear()
    origin = { x, y }
    canvas.dataset.hover = action
    hint.hidden = silent
    if (silent) return
    if (hint.parentNode !== canvas.parentNode) canvas.after(hint)
    hint.textContent = label?.trim() || titles[action].replace('{cat}', officeCat(options.cat).name)
    const inset = hint.offsetWidth / 2 + 8
    hint.style.left = Math.max(inset, Math.min(canvas.clientWidth - inset, x)) + 'px'
    hint.style.top = (y < 55 ? y + 52 : y - 14) + 'px'
  }
}
