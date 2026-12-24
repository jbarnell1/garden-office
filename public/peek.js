import { projectWorker } from './contracts-presence.js'
import { validPortrait } from './studio-ui.js'
import { profileFacts, timeText } from './profile.js'
import { familyMembers, isHelper } from './helpers.js'
import { isActive } from './architect.js'
import { crewCount, crewDetail } from './crew.js'
import { activity } from './core.js'

const join = (...parts) => parts.filter(Boolean).join(' · ')
const percent = (n) => Number.isFinite(n) && n >= 0 && n <= 100

export function usageText(metrics, now) {
  if (!metrics || !Number.isFinite(metrics.at) || metrics.at > now || now - metrics.at >= 300000) return
  const { contextLeft, used, windowHours, resetsAt } = metrics
  const minutes = metrics.windowMinutes ?? (Number.isInteger(windowHours) ? windowHours * 60 : 0)
  const period =
    minutes % 1440 === 0 ? minutes / 1440 + 'd' : minutes % 60 === 0 ? minutes / 60 + 'h' : minutes + 'm'
  const windowValid =
    percent(used) &&
    Number.isInteger(minutes) &&
    minutes > 0 &&
    minutes <= 44640 &&
    (resetsAt === undefined || (Number.isFinite(resetsAt) && resetsAt > now))
  const reset =
    windowValid && resetsAt
      ? new Date(resetsAt).toLocaleString([], {
          ...(new Date(resetsAt).toDateString() !== new Date(now).toDateString() && {
            month: 'short',
            day: 'numeric',
          }),
          hour: 'numeric',
          minute: '2-digit',
        })
      : ''
  return (
    join(
      percent(contextLeft) && 'Context left ' + Math.round(contextLeft) + '%',
      windowValid && 'Shared ' + period + ' limit ' + Math.round(used) + '% used',
      reset && 'Resets ' + reset,
    ) || undefined
  )
}

// Only use the occupant's observed identity. Two desks on different floors may
// share a worktree, while two labels with the same name may be unrelated.
export function peekLinks(rows, office, overview) {
  const family = familyMembers(rows, office).map(({ id, name, floor, seat, relationship, state }) => ({
    id,
    name,
    floor,
    seat,
    relationship,
    state,
  }))
  if (!overview) return family.slice(0, 1)
  return [
    ...family,
    ...rows.filter((q) => q.relationship === 'Same worktree' || q.relationship === 'Handoff'),
  ]
}

export function peekFacts(input, now = Date.now()) {
  const { p, local, stage, office, disconnected, metrics } = input
  const { host, model, state, timeline } = profileFacts(input)
  const facts = {
    name: p.name || 'Desk ' + input.seat,
    source: join(!local && 'Example', host || 'Host unavailable', model, local && p.teammate && 'Teammate'),
    state,
    timeline,
  }
  if (!local) return facts

  if (p.resident) {
    if (!disconnected && p.resident.tag) facts.stage = 'New finding · ' + p.resident.tag
    return facts
  }
  facts.age = timeText(p.at, now)
  facts.timeline = timeline.map(({ title, at }) => ({
    title: title || 'Activity',
    age: timeText(at, now),
  }))
  if (disconnected || p.type === 'stale' || p.type === 'end') return facts
  if (input.activity) facts.state = input.activity.full
  facts.urgent = p.type === 'waiting' || p.type === 'error'
  facts.ticket = p.ticket
  if (
    stage &&
    stage.personId === p.id &&
    stage.worktree === p.worktree &&
    (!stage.ticket || stage.ticket === p.ticket)
  )
    facts.stage = join(stage.label, timeText(stage.at, now))

  const peers = Array.from(office.occupied.values()).filter((q) => projectWorker(q) && isActive(q, now))
  const shared = peers.filter((q) => q.worktree === p.worktree).length
  const children = peers.filter((q) => isHelper(p, q))
  const helpers = children.length
  facts.team = join(
    p.worktreeLabel === 'Current' ? 'Current worktree' : p.worktreeLabel || (shared > 1 && 'This checkout'),
    shared > 1 && shared + ' agents',
    helpers && helpers + ' teammate' + (helpers === 1 ? '' : 's'),
  )
  facts.crew = join(crewCount(p.crew), crewDetail(p.crew, activity))

  // A shared plan limit must never be presented as an agent's own usage.
  facts.usage = usageText(metrics, now)
  return facts
}

// Prefer the space above a name tag, or beside a roster row. In a narrow
// viewport reserve room below the tag for the character's face.
export function placePeek(rect, width, height, vw, vh, tag, actor) {
  const pad = 10
  const center = rect.left + rect.width / 2
  const x = Math.max(pad, Math.min(vw - width - pad, center - width / 2))
  const y = Math.max(pad, Math.min(vh - height - pad, rect.top + (rect.height - height) / 2))
  const above = rect.top - 2 * pad
  const start = rect.bottom + (tag ? 68 : pad)
  const below = vh - start - pad
  if (tag && above >= height) return { left: x, top: rect.top - height - pad }
  const left =
    rect.left >= width + 2 * pad
      ? rect.left - width - pad
      : vw - rect.right >= width + 2 * pad
        ? rect.right + pad
        : null
  if (left !== null) {
    // The roster can be beside the very person we are inspecting. Shift
    // vertically around their projected label instead of hiding their face.
    if (
      actor &&
      left < actor.right &&
      left + width > actor.left &&
      y + height > actor.top &&
      y < actor.bottom + 68
    ) {
      const high = actor.top - height - pad
      const low = actor.bottom + 68
      const fitsBelow = low + height <= vh - pad
      if (high >= pad && (!fitsBelow || y - high <= low - y)) return { left, top: high }
      if (fitsBelow) return { left, top: low }
      return placePeek(actor, width, height, vw, vh, true)
    }
    return { left, top: y }
  }
  if (above >= height || above >= below)
    return { left: x, top: Math.max(pad, rect.top - height - pad), max: above }
  return { left: x, top: start, max: below }
}

function node(tag, container, className, text) {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (text) el.textContent = text
  container.append(el)
  return el
}

function makeCard() {
  const card = node('section', document.body)
  card.id = 'peek'
  card.hidden = true
  card.setAttribute('role', 'dialog')
  const content = node('div', card, 'peek-content')
  const head = node('div', content, 'peek-head')
  const face = node('img', head)
  face.alt = ''
  const identity = node('div', head)
  const name = node('strong', identity)
  name.id = 'peek-name'
  const source = node('small', identity)
  source.id = 'peek-source'
  const dismiss = node('button', head, 'peek-dismiss', '×')
  dismiss.ariaLabel = 'Close preview'
  const brief = node('div', content)
  brief.id = 'peek-brief'
  const line = node('div', brief, 'peek-line')
  const state = node('b', line)
  const age = node('small', line)
  const work = node('div', brief, 'peek-work')
  const ticket = node('b', work)
  const stage = node('span', work)
  const crew = node('div', brief, 'peek-crew')
  const team = node('small', brief)
  const usage = node('small', brief)
  const related = node('div', content, 'peek-related')
  const list = node('ol', content)
  list.id = 'peek-actions'
  list.hidden = true
  const actions = node('div', content, 'peek-buttons')
  const recent = node('button', actions, 'peek-recent', 'Recent actions')
  recent.setAttribute('aria-controls', list.id)
  recent.setAttribute('aria-expanded', 'false')
  const profile = node('button', actions, 'peek-visit', 'View profile')
  return {
    card,
    content,
    label: 'peek-name',
    description: 'peek-source peek-brief',
    recent,
    profile,
    edges: () => [dismiss, profile],
    render(input) {
      const data = peekFacts(input)
      name.textContent = data.name
      source.textContent = data.source
      face.hidden = !validPortrait(input.portrait)
      if (!face.hidden && face.src !== input.portrait) face.src = input.portrait
      state.textContent = data.state
      age.textContent = data.age || ''
      line.classList.toggle('urgent', !!data.urgent)
      ticket.textContent = data.ticket || ''
      stage.textContent = data.stage || ''
      crew.textContent = data.crew || ''
      team.textContent = data.team || ''
      usage.textContent = data.usage || ''
      const rows = input.links?.slice(0, 2) || []
      // Keep focus on an unchanged shortcut when a feed refresh only ages labels.
      const key = JSON.stringify(rows)
      if (related.dataset.rows !== key) {
        related.dataset.rows = key
        related.replaceChildren()
        for (const row of rows) {
          const button = node('button', related)
          button.dataset.desk = row.id
          button.ariaLabel =
            'Visit ' +
            row.name +
            ' · ' +
            join(row.relationship, row.state) +
            ' · Floor ' +
            row.floor +
            ' · Desk ' +
            row.seat
          node('span', button, '', join(row.relationship, row.name, row.state))
          node('small', button, '', 'F' + row.floor + ' ›')
        }
      }
      recent.hidden = !data.timeline.length
      list.replaceChildren()
      for (const event of data.timeline) {
        const row = node('li', list)
        node('span', row, '', event.title)
        if (event.age) node('small', row, '', event.age)
      }
    },
    reset() {
      this.expand(false)
    },
    expand(value) {
      list.hidden = !value
      recent.setAttribute('aria-expanded', String(value))
    },
  }
}

const trigger = '#people .person, #labels .label, #windows .label, #directory .directoryDesk'

// One card serves the room. It describes whoever is at a desk, or offers an
// empty desk through a second view with the same timing, position and keys.
export function bindPeek({ resolve, open, pick, highlight, desk }) {
  const ui = makeCard()
  const { card, recent, profile } = ui
  let view = ui
  let anchor,
    id,
    timer,
    ageTimer,
    title,
    mode,
    lastPointer,
    touchAnchor,
    pinnedAnchor,
    hoverTimer,
    scope,
    restoring = false
  const inCard = (el) => el instanceof Node && (card.contains(el) || anchor?.contains(el))
  const visible = (button) =>
    button?.isConnected && !button.closest('[hidden]') && !document.querySelector('dialog[open]')

  function position() {
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    if (rect.bottom < 0 || rect.top > innerHeight || rect.left > innerWidth || rect.right < 0) return close()
    const tag = anchor.classList.contains('label')
    const actor =
      !tag &&
      [...document.querySelectorAll('#labels .label, #windows .label')].find(
        (b) =>
          !b.closest('[hidden]') &&
          (anchor.dataset.peer
            ? b.dataset.peer === anchor.dataset.peer
            : b.dataset.person === anchor.dataset.person),
      )
    const { left, top, max } = placePeek(
      rect,
      card.offsetWidth,
      view.content.offsetHeight,
      innerWidth,
      innerHeight,
      tag,
      actor && actor.getBoundingClientRect(),
    )
    card.style.left = left + 'px'
    card.style.top = top + 'px'
    card.style.maxHeight = (max ?? innerHeight - 20) + 'px'
  }

  function attach(button) {
    anchor = button
    scope = button.closest('#directory') || button.parentElement
    title = button.getAttribute('title')
    button.removeAttribute('title')
    button.setAttribute('aria-describedby', view.description)
    button.setAttribute('aria-controls', card.id)
  }

  function restore() {
    restoring = true
    anchor.focus({ preventScroll: true })
    restoring = false
  }

  function close(returnFocus = false) {
    clearTimeout(timer)
    clearTimeout(hoverTimer)
    clearInterval(ageTimer)
    if (!anchor) return
    if (returnFocus && card.contains(document.activeElement)) restore()
    anchor.removeAttribute('aria-describedby')
    anchor.removeAttribute('aria-controls')
    if (title) anchor.title = title
    anchor = null
    card.hidden = true
    highlight?.()
  }

  function show(button, reason) {
    if (!visible(button)) return false
    const input = resolve(button)
    if (!input) return false
    close()
    view = input.desk ? desk : ui
    if (view.content.parentNode !== card) card.replaceChildren(view.content)
    card.setAttribute('aria-labelledby', view.label)
    view.reset()
    attach(button)
    mode = reason
    id = input.p.id
    view.render(input)
    highlight?.(input)
    card.hidden = false
    card.scrollTop = 0
    // Roster changes trigger refresh directly. Age the labels even when
    // a worker is waiting quietly and there are no new signals.
    if (input.local) ageTimer = setInterval(refresh, 5000)
    position()
    return true
  }

  // The live roster is repainted while a card may be open. Find the same
  // session in the same surface rather than trusting a recycled desk index.
  function refresh() {
    if (!anchor) return
    if (!anchor.isConnected) {
      const next = [...scope.querySelectorAll(trigger)].find((b) => visible(b) && resolve(b)?.p.id === id)
      if (!next) return close()
      attach(next)
      if (mode === 'focus' && document.activeElement === document.body) restore()
    }
    const input = visible(anchor) && resolve(anchor)
    if (input?.p?.id !== id || !!input.desk !== (view === desk)) return close()
    view.render(input)
    highlight?.(input)
    position()
  }

  if (desk) desk.resized = position
  recent.onclick = () => {
    ui.expand(recent.getAttribute('aria-expanded') !== 'true')
    position()
  }
  card.addEventListener('click', (event) => {
    if (event.target.closest('.peek-dismiss')) return close(true)
    const peer = event.target.closest('[data-desk]')
    if (!peer || !anchor) return
    const input = resolve(anchor)
    const target = input?.p.id === id && input.links?.find((q) => q.id === peer.dataset.desk)
    close()
    if (target) open(target.id, !event.detail)
  })
  profile.onclick = (event) => {
    close()
    open(id, !event.detail)
  }

  // Raycast once after the pointer settles over an actual character.
  // Orbit, zoom and pan must stay free of picking work on animation frames.
  const canvas = document.getElementById('scene')
  if (pick && canvas) {
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons || card.contains(document.activeElement)) return
      if (anchor && mode === 'pinned') return
      clearTimeout(hoverTimer)
      if (mode === 'hover' && anchor) {
        clearTimeout(timer)
        timer = setTimeout(close, 400)
      }
      const { clientX, clientY } = e
      hoverTimer = setTimeout(() => {
        const target = pick(clientX, clientY)
        if (!target) return
        if (target === anchor) clearTimeout(timer)
        else show(target, 'hover')
      }, 240)
    })
    canvas.addEventListener('pointerleave', (e) => {
      clearTimeout(hoverTimer)
      if (mode === 'hover' && anchor && !inCard(e.relatedTarget)) timer = setTimeout(close, 300)
    })
    canvas.addEventListener('wheel', () => close(), { passive: true })
  }
  function tap(button) {
    if (!button || button === touchAnchor) return false
    return show(button, 'touch')
  }
  // Choosing an empty desk holds its offer open. Choosing it again lets it go.
  function pin(button, focus = false) {
    const again = button === pinnedAnchor
    pinnedAnchor = null
    if (!button || again) return close()
    if ((button === anchor && view === desk) || show(button, 'pinned')) {
      mode = 'pinned'
      if (focus) view.first?.()?.focus({ preventScroll: true })
    }
  }

  // A roster row can appear under a stationary cursor when a standup
  // ends. Wait for the user to move onto it before opening a new card.
  document.addEventListener('pointermove', (e) => {
    if (
      e.target === canvas ||
      e.pointerType !== 'mouse' ||
      e.buttons ||
      card.contains(document.activeElement) ||
      (anchor && mode === 'pinned')
    )
      return
    if (inCard(e.target)) return clearTimeout(timer)
    const b = e.target.closest(trigger)
    if (!b) return
    clearTimeout(timer)
    timer = setTimeout(() => show(b, 'hover'), 240)
  })
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse' || inCard(e.relatedTarget)) return
    const button = e.target.closest(trigger)
    if (button && e.relatedTarget instanceof Node && button.contains(e.relatedTarget)) return
    if (card.contains(e.target) || button) {
      clearTimeout(timer)
      if (mode === 'hover' && !card.contains(document.activeElement)) timer = setTimeout(close, 300)
    }
  })
  document.addEventListener(
    'pointerdown',
    (e) => {
      lastPointer = e.pointerType
      touchAnchor = mode === 'touch' ? anchor : null
      pinnedAnchor = mode === 'pinned' ? anchor : null
      if (!inCard(e.target)) close()
    },
    true,
  )
  document.addEventListener(
    'click',
    (e) => {
      const button = e.target.closest(trigger)
      if (!button) return
      if (button.dataset.free !== undefined) {
        e.preventDefault()
        e.stopPropagation()
        pin(button, !e.detail)
        return
      }
      // Keyboard and mouse activation still go directly to the profile.
      const tapped = e.pointerType === 'touch' || (e.detail && lastPointer === 'touch')
      if (tapped && tap(button)) {
        e.preventDefault()
        e.stopPropagation()
      } else close()
    },
    true,
  )
  document.addEventListener('focusin', (e) => {
    if (restoring || card.contains(e.target)) return
    // A touch on the artwork opens its card on pointerup. The browser may
    // then focus the canvas as part of the same tap, before firing click.
    if (
      e.target === canvas &&
      (mode === 'touch' || mode === 'pinned') &&
      lastPointer === 'touch' &&
      !canvas.matches(':focus-visible')
    )
      return
    const b = e.target.closest(trigger)
    if (b?.matches(':focus-visible')) show(b, 'focus')
    else if (b !== anchor) close()
  })
  document.addEventListener(
    'keydown',
    (e) => {
      if (!anchor) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        close(true)
      } else if (e.key === 'Tab') {
        const [first, last] = view.edges()
        if ((e.target === anchor && !e.shiftKey) || (e.target === first && e.shiftKey)) {
          e.preventDefault()
          if (e.shiftKey) restore()
          else first.focus()
        } else if (e.target === last && !e.shiftKey) {
          restore()
          close()
        }
      }
    },
    true,
  )
  document.addEventListener(
    'scroll',
    (e) => {
      if (anchor && e.target !== card) position()
    },
    true,
  )
  window.addEventListener('resize', position)
  window.addEventListener('blur', () => close())
  const sheet = document.querySelector('#sheet')
  if (sheet)
    new MutationObserver(() => {
      if (sheet.open) close()
    }).observe(sheet, { attributes: true, attributeFilter: ['open'] })
  return {
    refresh,
    close,
    tap,
    pin,
    get worker() {
      return anchor ? id : undefined
    },
    get anchor() {
      return anchor
    },
    get active() {
      return !!anchor
    },
  }
}
