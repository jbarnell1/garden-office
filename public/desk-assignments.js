import { zoneNames } from './architect.js'
import { activity, hosts } from './core.js'
import { esc, icon } from './studio-ui.js'
import { preferredDesks } from './preferred-desks.js'

const keyOf = (tree) => (tree.current ? 'current' : tree.id)
const selection = (trees) => JSON.stringify(trees.map((t) => [keyOf(t), !!t.missing]))

export function saveAssignments(settings, rows, sessions, homes) {
  const pins = { ...settings.pins }
  const chosen = new Set()
  for (const [desk, id] of rows) {
    delete pins[desk]
    if (!id) continue
    if (chosen.has(id)) throw Error('Choose one desk per session.')
    if (settings.pins?.[desk] !== id && !sessions.some((p) => p.id === id))
      throw Error('A session left the office. Reopen Assign desks.')
    chosen.add(id)
    for (const [n, other] of Object.entries(pins)) if (other === id) delete pins[n]
    pins[desk] = id
  }
  const result = { ...settings, pins }
  const saved = preferredDesks(homes)
  if (Object.keys(saved).length !== Object.keys(homes).length)
    throw Error('Choose a different preferred desk for each checkout.')
  if (Object.keys(saved).length) result.homes = saved
  else delete result.homes
  return result
}

function pinSelector(select, selected, sessions, observedType) {
  const name = (p) =>
    [p.name, p.ticket, p.worktreeLabel, hosts[p.host], p.seat && '#' + p.seat, activity[observedType(p)]]
      .filter(Boolean)
      .join(' · ')
  const existing = sessions.find((p) => p.id === selected)
  if (selected)
    select.add(new Option(existing ? name(existing) : 'Previous pin · unavailable', selected, true, true))
  // A busy office can retain hundreds of sessions. Only populate the native
  // menu when opened. Keep an absent prior pin until explicitly released.
  function expand() {
    select.removeEventListener('focus', expand)
    select.removeEventListener('pointerdown', expand)
    const options = document.createDocumentFragment()
    for (const p of sessions)
      if (p.id !== selected) options.append(new Option(name(p) + ' · ' + p.id.slice(-5), p.id))
    select.append(options)
  }
  select.addEventListener('focus', expand)
  select.addEventListener('pointerdown', expand)
}

function bindHomes(section, office, trees, homes, reviewSeat) {
  const checkout = section.querySelector('[data-checkout]')
  const preferred = section.querySelector('[data-preferred]')
  const count = section.querySelector('[data-count]')
  const choices = trees.length ? [...trees] : [{ current: true, label: 'Current' }]
  for (const key of Object.keys(homes)) {
    if (!choices.some((t) => keyOf(t) === key))
      choices.push({ id: key, label: 'Disconnected checkout', missing: true })
  }
  const desks = office.floors
    .flatMap((f, i) =>
      f.people.map((_, index) => ({
        number: f.base + index + 1,
        label: 'Floor ' + (i + 1) + ' · ' + zoneNames[f.plan.zones[index]],
      })),
    )
    .filter((d) => d.number <= 50)
  function update() {
    const total = Object.keys(homes).length
    count.textContent = total ? total + ' set' : ''
    const index = Math.max(0, checkout.selectedIndex)
    checkout.replaceChildren()
    for (const tree of choices) {
      const desk = homes[keyOf(tree)]
      checkout.add(
        new Option(
          tree.label + (tree.missing ? ' · unavailable' : '') + (desk ? ' · Desk ' + desk : ''),
          keyOf(tree),
        ),
      )
    }
    checkout.selectedIndex = index
    const key = checkout.value
    const selected = homes[key]
    const missing = choices[index].missing
    preferred.replaceChildren(new Option('Automatic', ''))
    for (const { number, label } of desks) {
      const review = number === reviewSeat
      const other = choices.find((t) => keyOf(t) !== key && homes[keyOf(t)] === number)
      const caption = review ? 'Reserved for review' : other ? 'Preferred by ' + other.label : label
      const option = new Option('Desk ' + number + ' · ' + caption, String(number))
      option.disabled = !!(review || other || missing)
      preferred.add(option)
    }
    if (selected && !desks.some((d) => d.number === selected))
      preferred.add(new Option('Desk ' + selected + ' · Floor closed', String(selected)))
    preferred.value = selected ? String(selected) : ''
    preferred.disabled = !!missing && !selected
  }
  checkout.onchange = update
  preferred.onchange = () => {
    if (preferred.value) homes[checkout.value] = Number(preferred.value)
    else delete homes[checkout.value]
    update()
  }
  update()
}

export function assignDesks({ sheet, floor, office, config, sessions, worktrees, observedType, save }) {
  const room = floor()
  const settings = config()
  const homes = preferredDesks(settings.homes)
  const trees = worktrees()
  const recent = sessions()
  const showHomes = trees.length > 1 || Object.keys(homes).length
  const pins = room.people
    .map((p, i) => {
      const desk = room.base + i + 1
      const auto = settings.reviewSeat === desk ? 'Open for review' : 'Automatic'
      return `<label>Desk ${desk} · ${zoneNames[room.plan.zones[i]]}
      <select data-desk="${desk}"><option value="">${auto}${p ? ' · ' + esc(p.name) : ''}</option></select>
    </label>`
    })
    .join('')
  sheet(
    'Assign desks',
    `<form id="desk-assignments">
    <p>Pins keep a desk after a session ends. Automatic desks reopen after two idle minutes.${showHomes ? '' : ' Host seat numbers come before automatic placement.'}</p>
    ${
      showHomes
        ? `<details><summary>${icon('git-branch', 16)}Preferred desks<span data-count></span>${icon('chevron-down', 15)}</summary>
      <p>New sessions try this desk, then its floor. Pins, host seat numbers and seated workers come first.</p>
      <label>Checkout<select data-checkout></select></label>
      <label>Preferred desk<select data-preferred></select></label>
      <small>Choose Automatic to clear a preference.</small>
    </details>`
        : ''
    }
    ${pins}
    <div class="desk-actions"><div role="status"></div>
    <button type="submit" class="primary">Save assignments</button></div>
  </form>`,
  )
  const root = document.getElementById('desk-assignments')
  const selects = [...root.querySelectorAll('[data-desk]')]
  for (const select of selects)
    pinSelector(select, settings.pins?.[select.dataset.desk], recent, observedType)
  if (showHomes) bindHomes(root.querySelector('details'), office(), trees, homes, settings.reviewSeat)
  root.onsubmit = (e) => {
    e.preventDefault()
    const status = root.querySelector('[role=status]')
    if (selection(trees) !== selection(worktrees())) {
      status.textContent = 'Connections changed. Reopen Assign desks.'
      return
    }
    const rows = selects.map((el) => [el.dataset.desk, el.value])
    try {
      save(saveAssignments(config(), rows, sessions(), homes))
    } catch (error) {
      status.textContent = error.message
    }
  }
}
