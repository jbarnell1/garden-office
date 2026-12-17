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
    look: 13,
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
    look: 22,
    zone: 'review',
    stations: [[-2.43, -0.77]],
    bed: [-0.19, 1.56],
    table: [3.33, -1.85],
    lounge: [3.1, 1.93],
  },
  {
    name: 'Observatory',
    host: 'Iris',
    role: 'Release watch',
    action: 'Visit release watch',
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
}) {
  let visit
  function stop() {
    if (!visit) return
    const { anchor, restore } = visit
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
    if (tag) tag.before(canvas)
    else root.append(canvas)
    visit = { root, anchor, restore: engine.borrowRoom(), time: 0, tag }
  }
  function reception(room) {
    attach(room)
    show(0)
  }
  // A project poll can rearrange real desks during a visit. Briefly
  // return the renderer without replacing the sheet or its unsent text.
  function suspend() {
    if (!visit) return
    const { root, tag, floor, close, sky, blend, restoreOrbit } = visit
    const resumeCamera = engine.saveView()
    stop()
    return () => {
      if (!root.isConnected || !modal.open) return
      attach(root, tag)
      show(floor)
      if (tag && close) focus()
      if (sky) {
        twilight(true)
        visit.blend = blend
        visit.restoreOrbit = restoreOrbit
      }
      resumeCamera()
    }
  }
  function open(floor = 0) {
    sheet(
      'Headquarters',
      `<section id="hq-visit">
      <div class="hq-room"><button data-host></button></div>
      <div class="hq-mast"><button class="pill" data-hq-out>${icon('arrow-left')} Office</button>
        <b>Headquarters</b>
        ${campus ? '<button class="pill" data-hq-campus>Campus ' + icon('arrow-up-right') + '</button>' : ''}
      </div>
      <button class="pill" data-stargaze hidden>Stargaze</button>
      <div class="hq-lens pill">
        <button aria-label="Zoom out" data-lens="out">${icon('minus')}</button>
        <button aria-label="Fit room" data-lens="fit">${icon('scan')}</button>
        <button aria-label="Zoom in" data-lens="in">${icon('plus')}</button>
      </div>
      <div class="hq-directory">
        <nav aria-label="Headquarters lift">${departments.map((d, i) => `<button data-stop="${i}" aria-label="Floor ${i + 1} · ${d.name}" title="${d.name}">${stops[i]}</button>`).join('')}</nav>
        <div class="hq-dept" aria-live="polite"><h2></h2><small></small></div>
        <button class="primary" data-purpose></button>
      </div>
    </section>`,
    )
    const root = modal.querySelector('#hq-visit')
    const find = (selector) => root.querySelector(selector)
    const tag = find('[data-host]')
    attach(root, tag)
    find('[data-hq-out]').onclick = () => modal.close()
    if (campus)
      find('[data-hq-campus]').onclick = () => {
        stop()
        campus()
      }
    find('[data-stargaze]').onclick = () => twilight(!visit.sky)
    find('[data-purpose]').onclick = () => use(visit.floor)
    tag.onclick = focus
    for (const button of root.querySelectorAll('[data-stop]')) {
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
      if (e.key !== 'PageUp' && e.key !== 'PageDown') return
      e.preventDefault()
      ride((visit.floor + (e.key === 'PageUp' ? 1 : 3)) % departments.length)
    }
    show(floor)
    find('[data-hq-out]').focus({ preventScroll: true })
  }
  function twilight(enabled) {
    const wasFollowing = visit.close
    visit.sky = enabled
    visit.close = false
    visit.tag.hidden = enabled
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
    if (visit.sky) twilight(false)
    if (visit.close) return use(visit.floor)
    visit.close = true
    visit.greet = visit.time
    engine.followActor(0)
    refresh()
  }
  function ride(next) {
    if (next === visit.floor) {
      visit.pending = undefined
      return
    }
    visit.pending = next
    refresh()
  }
  function show(floor) {
    const { root, tag } = visit
    const d = departments[floor]
    const plan = departmentPlan(floor)
    visit.restoreOrbit = undefined
    visit.blend = 0
    visit.floor = floor
    visit.seated = plan.stations.map(() => 'idle')
    visit.occupied = plan.stations.map((_, i) => i === 0)
    visit.close = false
    visit.greet = undefined
    visit.pending = undefined
    visit.breakAt = undefined
    engine.rebuild(plan, landscape.air.ground, landscape.air.region, { ...plan, floor: 0 })
    engine.reset()
    if (!tag) {
      engine.followActor(0)
      engine.zoomBy(1.34)
      visit.greet = visit.time
      refresh()
      return
    }
    for (const button of root.querySelectorAll('[data-stop]')) {
      button.setAttribute('aria-current', +button.dataset.stop === floor ? 'location' : 'false')
    }
    twilight(false)
    root.querySelector('[data-stargaze]').hidden = !plan.telescope
    tag.innerHTML = '<i></i>' + d.host
    tag.title = 'Visit ' + d.host
    root.querySelector('h2').textContent = d.name
    root.querySelector('small').textContent = d.host + ' · ' + d.role
    root.querySelector('[data-purpose]').innerHTML = d.action + icon('chevron-right')
    refresh()
  }
  function select(hit) {
    if (!visit.tag) return
    if (visit.sky || hit?.action === 'telescope') return twilight(!visit.sky)
    if (hit?.index === 0) return focus()
    if (hit?.action === 'lift') return ride((visit.floor + 1) % departments.length)
    if (hit?.action === 'board') return use(1)
    if (hit?.action === 'exhibit' || hit?.action === 'gather' || hit?.index === 1) return use(visit.floor)
    if (hit?.action === 'records') return use('records')
    if (hit?.action === 'light') return use('light')
    if (hit?.action === 'pet' && options.motion) engine.pet(visit.time, false)
    if (['coffee', 'windowSeat'].includes(hit?.action) && options.motion) {
      engine.setStory(hit.action === 'coffee' ? 'coffee' : 'read')
      visit.breakAt = visit.time
    }
    if (!hit && visit.close) {
      engine.reset()
      visit.close = false
    }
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
      t: walking ? age : 0,
      player,
      minutes: now + (Math.max(now, 1020) - now) * state.blend,
      stargazing: state.sky,
      air: { ...landscape.atmosphere(time), skyWatch: state.blend },
      level: state.floor,
      setting: 'hillside',
      weather: options.weather,
      occupied: state.occupied,
      observed: walking ? null : state.seated,
      visitAge: time - state.greet,
      instant: !options.motion,
      quiet: !options.motion,
    })
    const p = frame.labels[0]
    if (state.tag) {
      state.tag.style.left = p.left + 'px'
      state.tag.style.top = p.top + 'px'
    }
    if (state.pending !== undefined) {
      // Capture while the outgoing WebGL frame is valid. The lift keeps the
      // previous room in view until the new floor has actually been drawn.
      const next = state.pending
      if (options.motion) {
        const print = document.createElement('canvas')
        print.width = canvas.width
        print.height = canvas.height
        print.getContext('2d').drawImage(canvas, 0, 0)
        print.className = 'hq-depart'
        state.root.querySelector('.hq-depart')?.remove()
        canvas.after(print)
        state.trip = { print, dir: next > state.floor ? 1 : -1 }
      }
      show(next)
      return 60
    }
    if (state.trip) {
      const { print, dir } = state.trip
      state.trip = undefined
      const move = (s) => 'translateY(' + dir * s + '%)'
      const timing = { duration: 600, easing: 'cubic-bezier(.23,.7,.25,1)' }
      print.animate([{ opacity: 1 }, { opacity: 0, transform: move(12) }], timing).onfinish = () =>
        print.remove()
      canvas.animate(
        [
          { opacity: 0, transform: move(-12) },
          { opacity: 1, transform: 'none' },
        ],
        timing,
      )
    }
    return options.motion ? (frame.cameraMoving || walking || frame.greeting ? 60 : 24) : 0
  }
  return {
    open,
    stop,
    suspend,
    reception,
    select,
    draw,
    get active() {
      return !!visit
    },
  }
}
