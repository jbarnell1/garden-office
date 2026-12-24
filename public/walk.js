import { edgeArrow, face, followRoute, look, settle, visitorAt, walkStep, besidePerson, eyeHeight, groundAhead } from './walk-rules.js'
import { walkSession } from './walk-session.js'
import { walkInput } from './walk-input.js'
import { walkHud } from './walk-hud.js'
import { walkPace } from './walk-pace.js'

// A visit on foot. It borrows the camera and the keys, reads the office as it
// is, and asks the studio to do anything that matters. It can't message,
// approve or launch, and it keeps nothing about where someone walked.
const glide = 1.05
const ease = (t) => t * t * (3 - 2 * t)

/**
 * @param {{
 *   canvas: HTMLCanvasElement, stage: HTMLElement, engine: any, options: { motion: boolean, keys: boolean },
 *   office: {
 *     available: () => boolean, level: () => number, floorName: () => string, clock: () => string,
 *     people: () => ({ id: string, name: string, type: string } | null)[],
 *     selected: () => string | null, occupied: () => boolean,
 *     grounds: (on: boolean) => void, invalidate: () => void,
 *   }
 * }} ports
 */
export function walkMode({ canvas, stage, engine, options, office }) {
  let field,
    version,
    level,
    visitor,
    route,
    saved,
    blend = 0,
    last,
    people = [],
    waitCard
  const pace = walkPace()
  const session = walkSession((mode, from) => {
    document.body.classList.toggle('walking', mode !== 'outside')
    if (mode !== 'walking') {
      input.clear()
      route = undefined
      if (visitor) visitor.vx = visitor.vz = 0
    }
    hud.pause(mode === 'paused', {
      hint: waitCard ?? 'The office carries on without you.',
      keys: keyList(),
    })
    waitCard = undefined
    if (mode === 'walking' && from !== 'arriving') canvas.focus({ preventScroll: true })
    office.invalidate()
  })
  const keyList = () => [
    ['W A S D', 'Walk'],
    ['← →', 'Turn'],
    ['Shift', 'Walk faster'],
    [input.drags ? 'Drag' : 'Mouse', 'Look around'],
    ...(input.drags ? [['Click', 'Walk to a spot']] : []),
    ['Esc', 'Pause, then step out'],
  ]
  const hud = walkHud({
    stage,
    act(name) {
      if (name === 'resume') resume()
      if (name === 'leave') leave()
    },
  })
  const input = walkInput({
    stage,
    canvas,
    owns: () =>
      ({ arriving: 'walk', walking: office.occupied() ? 'panel' : 'walk', paused: 'card', busy: 'panel' })[session.mode],
    press(code) {
      if (code === 'Escape') {
        if (session.mode === 'walking') pause()
        else leave()
      }
    },
    look(dx, dy) {
      if (session.mode !== 'walking') return
      look(visitor, dx, dy)
      office.invalidate()
    },
    tap(at) {
      if (session.mode !== 'walking' || !at) return
      const spot = groundAhead(field, visitor, engine.rayThrough(at.x, at.y))
      route = spot && field.route([visitor.x, visitor.z], spot)
      if (!route) hud.say('You can’t stand there.', 2)
      office.invalidate()
    },
    released: () => pause(),
    away: () => pause('Paused while you were away.'),
    changed: () => session.active && office.invalidate(),
  })
  function pause(why) {
    waitCard = why
    if (session.mode !== 'walking') return
    input.release()
    session.send('pause')
  }
  function resume() {
    if (session.send('resume')) input.capture()
  }
  /** Read the room again after anything in it moved. */
  function survey() {
    field = engine.ground()
    version = engine.layoutVersion
    level = office.level()
    field.reach(...door())
  }
  const door = () => {
    const [x, z] = engine.room.lift
    return [x - 1.3, z]
  }
  function place(id) {
    const i = id ? office.people().findIndex((p) => p?.id === id) : -1
    const seat = engine.room.seats[i]
    const spot = seat && besidePerson(field, people[i]?.position ?? seat, people[i]?.yaw ?? 0)
    const [x, z] = door()
    visitor = spot ? visitorAt(field, spot.x, spot.z, spot.yaw) : visitorAt(field, x, z, -Math.PI / 2 - 0.25)
    if (visitor) visitor.pitch = -0.06
    return !!spot
  }
  function enter() {
    if (session.active || !office.available()) return false
    saved = { view: engine.saveView(), level: office.level(), room: engine.room }
    office.grounds(true)
    survey()
    place(office.selected())
    if (!visitor) {
      office.grounds(false)
      return false
    }
    last = undefined
    pace.rest()
    hud.show(true)
    session.send('enter')
    engine.setDetail(pace.level)
    input.capture()
    if (options.motion) blend = 0
    else {
      blend = -1
      hud.veil(() => {
        blend = 1
        office.invalidate()
      })
    }
    return true
  }
  function finish(restore = true) {
    session.send('left')
    input.release()
    hud.show(false)
    blend = 0
    engine.setDetail(0)
    office.grounds(false)
    if (restore && saved.level === office.level() && saved.room === engine.room) saved.view()
    field = visitor = saved = undefined
    office.invalidate()
  }
  function leave() {
    if (!session.send('leave')) return
    input.release()
    if (options.motion && blend === 1) return
    hud.veil(() => finish())
  }
  /** Something else needs the camera now. */
  function abort() {
    if (session.active) finish(false)
  }
  function crowd() {
    const bodies = []
    for (const p of people) if (p.here) bodies.push(p.position)
    for (const p of people) if (p.chair) bodies.push(p.chair)
    return bodies
  }
  function tick(dt) {
    if (version !== engine.layoutVersion || level !== office.level()) {
      const moved = level !== office.level()
      survey()
      if (moved) place(office.selected())
      else settle(visitor, field)
    }
    const { mode } = session
    if (mode === 'arriving' && blend >= 0) {
      blend = Math.min(1, blend + dt / glide)
      if (blend === 1) session.send('arrived')
      return true
    }
    if (mode === 'leaving') {
      blend = Math.max(0, blend - dt / (glide * 0.8))
      if (blend === 0) finish()
      return true
    }
    if (mode !== 'walking') return walkStep(visitor, { forward: 0, side: 0 }, dt, field, crowd())
    const wish = input.intent()
    if (wish.turn) look(visitor, -wish.turn * dt * 820, 0)
    if (wish.forward || wish.side) route = undefined
    const going = route && followRoute(visitor, route, field)
    if (route && !going) route = undefined
    if (going && route[0]) face(visitor, [route[0][0], visitor.y - 0.12, route[0][1]], dt * 0.6, false)
    const moving = walkStep(visitor, going ?? wish, dt, field, crowd())
    return moving || !!going || !!wish.turn || !!wish.forward || !!wish.side
  }
  return {
    moving: false,
    enter,
    leave,
    abort,
    toggle: () => (session.active ? leave() : enter()),
    get active() {
      return session.active
    },
    /** Move the visitor and return the eye for this frame. */
    frame() {
      if (!session.active) return
      const now = performance.now()
      // The first step after standing still starts now, not at the last frame.
      const ms = last === undefined ? 16 : now - last
      const moving = tick(Math.min(this.moving ? 0.25 : 0.034, ms / 1000))
      if (!session.active) return
      if (moving && this.moving) {
        if (pace.feed(ms)) {
          engine.setDetail(pace.level)
          if (pace.struggling) hud.say('This computer is finding the walk heavy. The view from above is lighter.', 8)
        }
      } else pace.rest()
      last = now
      this.moving = moving
      return { x: visitor.x, y: visitor.y, z: visitor.z, yaw: visitor.yaw, pitch: visitor.pitch, blend: ease(Math.max(0, blend)) }
    },
    /** After the room is drawn, with the people where they ended up. */
    after(result, occupied) {
      if (!session.active) return
      people = result.actors.map((p, i) => ({ ...p, here: !!occupied[i] || p.departing }))
      if (session.mode === 'arriving') return
      hud.where(office.floorName(), office.clock())
      hud.keys([['W A S D', 'Walk'], input.drags ? ['Drag', 'Look'] : ['Mouse', 'Look'], ['Esc', 'Pause']])
    },
    /** For checks: where the visitor is and where they can stand. */
    get at() {
      return visitor && { ...visitor, mode: session.mode, level }
    },
  }
}
