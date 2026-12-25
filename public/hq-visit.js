import { namedLook } from './wardrobe.js'
import { shortcut } from './shortcuts.js'
import { departmentLift } from './hq-lift.js'
import { guestAt } from './hq-guest.js'
import { visitMast } from './visit-controls.js'
import { icon } from './studio-ui.js'

// Hosts are characters in an illustrated space. No project identifier, session
// or permission can be derived from these seats.
export const departments = [
  {
    name: 'Reception',
    host: 'Maya',
    role: 'Chief of staff',
    action: 'Talk to Maya',
    look: 0,
    zone: 'intake',
    stations: [
      [-2.53, 1.18],
      [3.01, -2.27],
    ],
    bed: [0, 0.79],
    table: [3.25, 2.34],
  },
  {
    name: 'Planning loft',
    host: 'Ellis',
    role: 'Planning',
    action: 'Open planning board',
    look: namedLook('Ellis'),
    zone: 'planning',
    stations: [[2.96, -2.19]],
    bed: [0.33, -0.6],
    table: [-2.27, 2.2],
    draft: [3.52, 1.91],
  },
  {
    name: 'People & practice',
    host: 'Nell',
    role: 'Librarian',
    action: 'Review specialists',
    look: namedLook('Nell'),
    zone: 'review',
    stations: [[-2.43, -0.77]],
    bed: [0.41, 1.56],
    table: [3.33, -1.85],
    lounge: [3.1, 1.93],
  },
  {
    name: 'Observatory',
    host: 'Iris',
    role: 'Releases and research',
    action: 'Visit Iris’s watch',
    look: 2,
    zone: 'github',
    stations: [[-2.48, 1.25]],
    bed: [-0.24, -0.95],
    table: [2.98, 2.25],
    telescope: [2.89, -1.86],
  },
]
export function departmentPlan(floor) {
  const { zone, look, stations, bed, table, draft, telescope, lounge } = departments[floor]
  return {
    headquarters: true,
    floor,
    width: 10.8,
    depth: 8.2,
    glass: floor === 2,
    garden: true,
    bed,
    table,
    draft,
    telescope,
    lounge,
    stations,
    zones: floor ? [zone] : [zone, 'teams'],
    looks: floor ? [look] : [look, 5],
  }
}
const stops = ['Reception', 'Planning', 'People', 'Observatory']

export function headquartersVisit({
  canvas,
  modal,
  sheet,
  engine,
  refresh,
  options,
  landscape,
  use,
  campus,
  visitor,
  followVisitor,
  stepIn,
}) {
  let visit, returnFromCampus
  function stop() {
    if (!visit) return
    const { anchor, restore } = visit
    visit.lift?.stop()
    visit = undefined
    anchor.replaceWith(canvas)
    restore()
    refresh()
  }
  modal.addEventListener('close', () => {
    if (!modal.open) stop()
  })

  function attach(root, tag) {
    const anchor = document.createComment('project room')
    canvas.before(anchor)
    tag.before(canvas)
    visit = {
      root,
      anchor,
      restore: engine.borrowRoom(),
      time: 0,
      tag,
      guestTag: root.querySelector('[data-hq-guest]'),
    }
  }
  function dismiss() {
    const { root, previous, resumeOrbit } = visit
    root.querySelector('.hq-panel').replaceChildren()
    refreshVisitor()
    root.classList.remove('in-conversation')
    visit.close = false
    engine.reset()
    resumeOrbit?.()
    visit.resumeOrbit = undefined
    if (previous?.isConnected) previous.focus({ preventScroll: true })
    else root.querySelector('[data-purpose]').focus({ preventScroll: true })
    refresh()
  }
  function panel(title, html) {
    // Returning from a native conversation setup can reopen the draft.
    if (!visit) open()
    visit.pending = undefined
    visit.root.querySelector('.bound')?.classList.remove('bound')
    const { root } = visit
    if (!visit.close) {
      visit.previous = document.activeElement
      if (visit.sky) twilight(false)
      visit.resumeOrbit = engine.saveView()
      focus()
    }
    root.classList.add('in-conversation')
    const side = root.querySelector('.hq-panel')
    side.innerHTML =
      '<div class="hq-panel-head"><h2></h2><button data-interior aria-label="Back to floor">' +
      icon('x') +
      '</button></div>' +
      html
    side.querySelector('h2').textContent = title
    refreshVisitor()
    const back = side.querySelector('[data-interior]')
    back.onclick = dismiss
    side.scrollTop = 0
    back.focus({ preventScroll: true })
    refresh()
  }
  modal.addEventListener('cancel', (e) => {
    if (!visit) return
    if (visit.garden) {
      e.preventDefault()
      visit.garden = false
      refresh()
      return
    }
    if (visit.close || visit.sky) {
      e.preventDefault()
      if (visit.close) dismiss()
      else twilight(false)
    }
  })
  // A project poll can rearrange real desks during a visit. Briefly
  // return the renderer without replacing the sheet or its unsent text.
  function suspend() {
    if (!visit) return
    const {
      root,
      tag,
      floor,
      close,
      sky,
      blend,
      restoreOrbit,
      resumeOrbit,
      previous,
      guest,
      time,
      arrival,
      greet,
    } = visit
    const resumeCamera = engine.saveView()
    stop()
    return () => {
      if (!root.isConnected || !modal.open) return
      attach(root, tag)
      visit.time = time
      show(floor)
      if (guest && visit.guest?.id === guest.id) visit.arrival = arrival
      if (close) {
        focus()
        Object.assign(visit, { resumeOrbit, previous, greet })
      }
      if (sky) {
        twilight(true)
        visit.blend = blend
        visit.restoreOrbit = restoreOrbit
      }
      resumeCamera()
    }
  }
  function open(floor = 0) {
    returnFromCampus = undefined
    sheet(
      'Headquarters',
      `<section id="hq-visit">
      <div class="hq-scene">
        <div class="hq-room">
          <button data-host></button>
          <button data-hq-guest hidden><span dir="auto"></span><small>Visiting</small></button>
        </div>
        ${visitMast('Headquarters', !!campus)}
        <div class="hq-lens pill tools">
          <button aria-label="Zoom out" data-lens="out">${icon('minus')}</button>
          <button aria-label="Reset camera" data-lens="fit">100%</button>
          <button aria-label="Zoom in" data-lens="in">${icon('plus')}</button>
          <i></i><button aria-label="Fit room" data-lens="fit">${icon('scan')}</button>
          <button aria-label="Step inside" title="Step inside (I)" data-hq-inside>${icon('person-standing')}</button>
        </div>
      </div>
      <div class="hq-directory">
        <div class="hq-dept" aria-live="polite"><div class="eyebrow"></div><h2></h2></div>
        <nav aria-label="Headquarters lift">${departments.map((d, i) => `<button data-stop="${i}" aria-label="Floor ${i + 1} · ${d.name}" title="${d.name}">${stops[i]}</button>`).join('')}</nav>
        <div class="hq-actions">
          <button class="person" data-purpose></button>
          <button class="secondary" data-stargaze hidden>Stargaze</button>
        </div>
      </div>
      <section class="hq-panel" aria-label="At the desk"></section>
    </section>`,
    )
    const root = modal.querySelector('#hq-visit')
    const find = (selector) => root.querySelector(selector)
    const tag = find('[data-host]')
    engine.preparePortraits(departments.map(({ look }) => ({ plan: { looks: [look] } })))
    attach(root, tag)
    find('[data-hq-out]').onclick = () => modal.close()
    if (campus)
      find('[data-hq-campus]').onclick = () => {
        returnFromCampus = {
          floor: visit.floor,
          camera: visit.resumeOrbit ?? visit.restoreOrbit ?? engine.saveView(),
        }
        campus()
      }
    find('[data-hq-inside]').onclick = walkIn
    find('[data-stargaze]').onclick = () => twilight(!visit.sky)
    find('[data-purpose]').onclick = () => use(visit.floor)
    tag.onclick = () => use(visit.floor)
    visit.guestTag.onclick = followGuest
    for (const button of root.querySelectorAll('nav [data-stop]')) {
      button.onclick = () => ride(+button.dataset.stop)
    }
    for (const button of root.querySelectorAll('[data-lens]'))
      button.onclick = () => {
        const key = button.dataset.lens
        if (key === 'fit') {
          visit.restoreOrbit = undefined
          twilight(false)
        } else engine.zoomBy(key === 'in' ? 1.22 : 1 / 1.22)
        refresh()
      }
    root.onkeydown = (e) => {
      if (!visit || visit.close || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
      const key = options.keys && shortcut(e)
      const step =
        key === 'nextFloor' || e.key === 'PageUp' ? 1 : key === 'prevFloor' || e.key === 'PageDown' ? -1 : 0
      if (step) ride(((visit.pending ?? visit.floor) + step + departments.length) % departments.length)
      else if (key === 'reset') find('[data-lens="fit"]').click()
      else if (key === 'inside') walkIn()
      else if (key === 'board') use(1)
      else if (key === 'records' || key === 'light') visitUtility(key)
      else return
      e.preventDefault()
    }
    show(floor)
    find('[data-hq-out]').focus({ preventScroll: true })
  }
  /** Same floor, on foot. The room goes home first and is borrowed again. */
  function walkIn() {
    const { floor } = visit
    stop()
    modal.close()
    stepIn(floor)
  }
  function twilight(enabled) {
    const wasFollowing = visit.close
    visit.garden = false
    visit.sky = enabled
    visit.close = false
    visit.tag.hidden = enabled
    visit.guestTag.hidden = enabled || !visit.guest
    const button = visit.root.querySelector('[data-stargaze]')
    button.textContent = enabled ? 'Return to terrace' : 'Stargaze'
    if (enabled) {
      if (wasFollowing) engine.reset()
      visit.restoreOrbit = engine.saveView()
      engine.lookAtSky()
    } else {
      engine.reset()
      visit.restoreOrbit?.()
      visit.restoreOrbit = undefined
    }
    refresh()
  }
  function focus() {
    visit.garden = false
    if (visit.sky) twilight(false)
    if (visit.close) return
    visit.close = true
    visit.greet = visit.time
    engine.followActor(0)
    refresh()
  }
  function ride(next) {
    visit.garden = false
    visit.root
      .querySelectorAll('nav [data-stop]')
      .forEach((button, i) => button.classList.toggle('bound', next === i && next !== visit.floor))
    if (next === visit.floor) {
      visit.pending = undefined
      return
    }
    visit.pending = next
    refresh()
  }
  function currentGuest() {
    if (followVisitor) return guestAt(visitor?.(), visit.floor)
  }
  function followGuest() {
    if (!visit?.guest || visit.sky || visit.pending !== undefined) return
    // Never retarget a click to the next person in a changing project feed.
    const { id } = visit.guest
    if (currentGuest()?.id !== id) return refreshVisitor()
    followVisitor(id)
  }
  // A step can replace the story and immediately invite the same worker
  // to present the next page. Resolve once to avoid rebuilding twice.
  function refreshVisitor() {
    if (!visit || visit.resampling) return
    const room = visit
    room.resampling = true
    queueMicrotask(() => {
      if (room !== visit) return
      room.resampling = false
      seatVisitor()
    })
  }
  function seatVisitor(plan) {
    const guest = currentGuest()
    const { guestTag, guest: last, floor } = visit
    if (guest) {
      guestTag.querySelector('span').textContent = guest.name
      guestTag.title = guest.title
      guestTag.setAttribute('aria-label', guest.title)
    }
    guestTag.hidden = visit.sky || !guest
    visit.guest = guest
    if (plan || guest?.id !== last?.id) visit.arrival = visit.time
    if (!plan && guest?.look === last?.look) return
    plan ??= departmentPlan(floor)
    visit.occupied = plan.stations.map((_, i) => i === 0)
    if (guest) {
      plan.guest = guest.look
      visit.occupied.push(true)
    }
    visit.breakAt = undefined
    engine.rebuild(plan, landscape.air.ground, landscape.air.region, { ...plan, floor: 0 })
    refresh()
  }
  function show(floor) {
    const { root, tag } = visit
    const d = departments[floor]
    const plan = departmentPlan(floor)
    const restore = visit.sky
      ? visit.restoreOrbit
      : visit.floor === undefined || visit.close
        ? null
        : engine.saveView()
    visit.restoreOrbit = undefined
    visit.blend = 0
    visit.floor = floor
    visit.seated = plan.stations.map(() => 'idle')
    visit.close = false
    visit.greet = undefined
    visit.pending = undefined
    seatVisitor(plan)
    visit.lift ??= departmentLift(
      canvas,
      root,
      engine.warmDepartment,
      departments.map((_, i) => departmentPlan(i)),
      floor,
    )
    for (const button of root.querySelectorAll('nav [data-stop]')) {
      button.classList.remove('bound')
      button.setAttribute('aria-current', +button.dataset.stop === floor ? 'location' : 'false')
    }
    twilight(false)
    restore?.()
    root.querySelector('[data-stargaze]').hidden = !plan.telescope
    tag.innerHTML = '<i></i>' + d.host
    tag.title = 'Visit ' + d.host
    root.querySelector('.hq-dept h2').textContent = d.name
    root.querySelector('.eyebrow').textContent = 'Floor 0' + (floor + 1) + ' of 0' + departments.length
    const purpose = root.querySelector('[data-purpose]')
    purpose.innerHTML =
      '<img class="portrait" alt=""><span><b>' +
      d.host +
      '<span class="hq-role"> · ' +
      d.role +
      '</span></b><small>' +
      d.action +
      '</small></span>' +
      icon('chevron-right')
    purpose.querySelector('img').src = engine.castPortraits[d.look]
    refresh()
  }
  // Utilities borrow the host dialog. Only return if that exact utility is
  // still current on close, never from a later conversation or permission.
  function visitUtility(action) {
    const level = visit.floor
    const restore = visit.restoreOrbit ?? engine.saveView()
    use(action)
    const utility = modal.querySelector(action === 'records' ? '#recordDeck' : '#landscapes')
    if (!utility) return
    modal.addEventListener(
      'close',
      () => {
        if (!utility.isConnected || modal.open || visit) return
        open(level)
        restore()
      },
      { once: true },
    )
  }
  function affordance(hit) {
    if (!visit || visit.pending !== undefined) return {}
    if (visit.sky) return hit ? { action: 'telescope', title: 'Return to terrace' } : {}
    if (visit.guest && (hit?.index === visit.seated.length || hit?.action === 'gather'))
      return { action: 'gather', title: visit.guest.title }
    if (visit.close) return {}
    if (hit?.index != null || ['exhibit', 'gather'].includes(hit?.action))
      return { action: 'exhibit', title: departments[visit.floor].action }
    if (hit?.action === 'lift') {
      const stop = (visit.floor + 1) % departments.length
      return { action: 'lift', title: 'Lift to ' + departments[stop].name, stop }
    }
    if (
      !options.motion &&
      ['coffee', 'windowSeat', 'food', 'water', 'pet', 'marmalade'].includes(hit?.action)
    )
      return {}
    return { action: hit?.action }
  }
  function select(hit) {
    if (visit.sky) return twilight(false)
    const { action, stop } = affordance(hit)
    if (!action) return
    if (action === 'gather') return followGuest()
    if (action === 'telescope') return twilight(true)
    if (action === 'lift') return ride(stop)
    if (action === 'board') return use(1)
    if (action === 'exhibit') return use(visit.floor)
    if (action === 'records' || action === 'light') return visitUtility(action)
    if (action === 'garden') {
      visit.garden = !visit.garden
      refresh()
      return
    }
    if (action === 'pet') engine.pet(visit.time, false)
    if (action === 'coffee' || action === 'windowSeat') {
      engine.setStory(action === 'coffee' ? 'coffee' : 'read')
      visit.breakAt = visit.time
    }
    if (['food', 'water', 'marmalade'].includes(action)) engine.inviteCat(visit.time, action === 'food')
    refresh()
  }
  function draw(dt, player) {
    if (!visit) return
    if (!visit.root.isConnected || !modal.open) return stop()
    const state = visit
    if (options.motion) state.time += dt
    const time = state.time
    const age = time - state.breakAt
    const walking = age >= 0 && age < engine.sequence.duration
    // The sky preview is local to this visit. Preserve office weather
    // and clock preferences, including a user who already chose night.
    const now = landscape.minutes()
    const target = state.sky ? 1 : 0
    state.blend = options.motion ? target + ((state.blend ?? 0) - target) * Math.exp(-dt * 3) : target
    if (Math.abs(state.blend - target) < 0.001) state.blend = target
    const frame = engine.render({
      dt,
      now: walking ? age : time,
      ambientTime: time,
      frameWidth: state.tag.closest('.hq-scene').clientWidth,
      t: walking ? age : 0,
      player,
      minutes: now + (Math.max(now, 1020) - now) * state.blend,
      byWindow: state.garden ? 'garden' : false,
      stargazing: state.sky,
      air: { ...landscape.atmosphere(time), skyWatch: state.blend },
      level: state.floor,
      setting: 'hillside',
      weather: options.weather,
      occupied: state.occupied,
      observed: walking ? null : state.seated,
      visitAge: time - state.greet,
      guestAge: time - state.arrival,
      instant: !options.motion,
      quiet: !options.motion,
    })
    const p = frame.labels[0]
    state.tag.style.left = p.left + 'px'
    state.tag.style.top = p.top + 'px'
    if (state.guest) {
      const q = frame.labels[state.seated.length]
      state.guestTag.style.left = q.left + 'px'
      state.guestTag.style.top = q.top + 'px'
    }
    const percent = state.root.querySelector('[data-lens="fit"]')
    const value = Math.round(frame.zoom * 100) + '%'
    if (percent.textContent !== value) percent.textContent = value
    if (state.pending !== undefined) {
      const next = state.pending
      state.lift.depart(next > state.floor, options.motion)
      show(next)
      return 60
    }
    state.lift.land(state.tag, options.motion)
    return options.motion ? (frame.cameraMoving || walking || frame.greeting ? 60 : 24) : 0
  }
  return {
    open,
    fromCampus() {
      const resume = returnFromCampus
      open(resume?.floor)
      resume?.camera()
    },
    stop,
    suspend,
    refreshVisitor,
    panel,
    dismiss,
    select,
    affordance,
    draw,
    get active() {
      return !!visit
    },
  }
}
