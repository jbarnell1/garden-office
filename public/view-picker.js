// A disclosure beside the one-click floor/building toggle. Route through
// the same camera and visit controllers as the existing shortcuts.
export function viewPicker({ toggleBuilding, changeFloor, headquarters, campus, inside }) {
  const toggle = document.getElementById('building')
  const button = document.getElementById('view-picker')
  const list = document.getElementById('view-list')
  const floors = document.getElementById('view-floors')
  const exterior = list.querySelector('[data-destination="building"]')
  list.querySelector('[data-destination="campus"]').hidden = !campus
  const stepIn = list.querySelector('[data-destination="inside"]')
  const shortcut = window.gardenDesktop?.platform === 'darwin' ? '⌘K' : 'Ctrl+K / ⌘K'
  const current = el => el.hasAttribute('aria-current')
  function mark(el, here) {
    if (here === current(el)) return
    if (here) el.setAttribute('aria-current', 'location')
    else el.removeAttribute('aria-current')
  }
  function refresh(rooms, level, overview) {
    const name = overview ? 'Back to floor' : 'All floors'
    if (toggle.lastElementChild.textContent !== name) toggle.lastElementChild.textContent = name
    toggle.setAttribute('aria-pressed', String(overview))
    toggle.title = name + ' · Find a desk (' + shortcut + ')'
    mark(exterior, overview)
    // Reconcile in place so polling doesn't move keyboard focus or scroll.
    for (const [i, room] of rooms.entries()) {
      let item = floors.children[i]
      if (!item) {
        item = document.createElement('button')
        item.dataset.floorView = i
        item.innerHTML = '<span aria-hidden="true">' + String(i + 1).padStart(2, '0') + '</span><b dir="auto"></b>'
        floors.append(item)
      }
      const label = room.plan.name
      if (item.lastElementChild.textContent !== label) {
        item.lastElementChild.textContent = label
        item.setAttribute('aria-label', 'Floor ' + (i + 1) + ', ' + label)
        item.title = label
      }
      mark(item, !overview && level === i)
    }
    while (floors.children.length > rooms.length) {
      if (document.activeElement === floors.lastElementChild) exterior.focus()
      floors.lastElementChild.remove()
    }
  }
  function close(restore = false) {
    if (list.hidden) return
    list.hidden = true
    button.setAttribute('aria-expanded', 'false')
    if (restore) button.focus({ preventScroll: true })
  }
  const items = () => [...list.querySelectorAll('button:not([hidden])')]
  function show() {
    stepIn.hidden = !inside?.available()
    list.hidden = false
    button.setAttribute('aria-expanded', 'true')
    const active = list.querySelector('[aria-current]') ?? exterior
    active.focus({ preventScroll: true })
    active.scrollIntoView({ block: 'nearest' })
  }
  button.onclick = () => list.hidden ? show() : close(true)
  button.onkeydown = event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    show()
  }
  list.onkeydown = event => {
    const choices = items()
    const index = choices.indexOf(event.target)
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: -1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    choices.at(next % choices.length)?.focus()
  }
  list.onclick = event => {
    const selected = event.target.closest('button')
    if (!selected) return
    close(true)
    if (current(selected)) return
    if (selected === exterior) toggleBuilding()
    else if (selected === stepIn) inside.enter()
    else if (selected.dataset.destination === 'hq') headquarters()
    else if (selected.dataset.destination === 'campus') campus?.()
    else if (selected.dataset.floorView !== undefined) changeFloor(Number(selected.dataset.floorView))
  }
  function outside(event) {
    if (!list.hidden && !button.contains(event.target) && !list.contains(event.target)) close()
  }
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
  document.addEventListener('keydown', event => {
    if (list.hidden || event.defaultPrevented) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    } else if (event.key.length === 1 && event.key !== ' ') close(true)
  })
  return { refresh }
}
