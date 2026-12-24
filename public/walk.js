import {
  besidePerson, edgeArrow, eyeHeight, face, followRoute, groundAhead, look, settle, toward, visitorAt, walkStep,
} from './walk-rules.js'
import { afterCaller, facing, nextCaller, reach } from './walk-focus.js'
import { elbow, walkMoments } from './walk-moment.js'
import { liftRide } from './walk-ride.js'
import { walkSession } from './walk-session.js'
import { walkInput } from './walk-input.js'
import { walkList } from './walk-list.js'
import { walkHud } from './walk-hud.js'
import { walkPace } from './walk-pace.js'

// A visit on foot. It borrows the camera and the keys, reads the office as it
// is, and asks the studio to do anything that matters. It can't message,
// approve or launch, and it keeps nothing about where someone walked.
const glide = 1.05
const fov = 64
const ease = (t) => t * t * (3 - 2 * t)

/**
 * @typedef {{ id: string, name: string, level: number, index: number, detail: string, ask: boolean }} Person
 * @param {{
 *   canvas: HTMLCanvasElement, stage: HTMLElement, engine: any, options: { motion: boolean, keys: boolean },
 *   office: {
 *     available: () => boolean, level: () => number, floors: () => string[], clock: () => string, linked: () => boolean,
 *     people: () => Person[], waiting: () => string[], selected: () => string | null, occupied: () => boolean,
 *     visit: (id: string) => void, focusVisit: (asked: boolean) => boolean, changeFloor: (level: number) => void,
 *     describe: (hit: any) => { title: string, ask?: boolean } | undefined, use: (hit: any) => void,
 *     hands: () => number, setHands: (tone: number) => void, saveView: () => () => void, grounds: (on: boolean) => void, invalidate: () => void,
 *   }
 * }} ports
 */
export function walkMode({ canvas, stage, engine, options, office }) {
  let field,
    version,
    level,
    visitor,
    route,
    errand,
    saved,
    blend = 0,
    last,
    bodies = [],
    waitCard,
    attending,
    trip = 0,
    ahead,
    looked = 0,
    looking = true,
    stride = 0,
    glance,
    fur = [],
    felt = 0,
    journey,
    steered = false
  const pace = walkPace()
  const moments = walkMoments(() => options.motion)
  const find = (id) => office.people().find((p) => p.id === id)
  const session = walkSession((mode, from) => {
    const { classList } = document.body
    classList.toggle('walking', mode !== 'outside')
    classList.toggle('walk-busy', mode === 'busy')
    classList.toggle('walk-talking', mode === 'busy' && !!office.selected())
    if (mode !== 'walking') {
      input.clear()
      stop()
    }
    hud.pause(mode === 'paused', { hint: waitCard ?? 'The office carries on without you.', keys: keyList(), tone: office.hands() })
    waitCard = undefined
    if (mode === 'walking' && from !== 'arriving') canvas.focus({ preventScroll: true })
    office.invalidate()
  })
  function stop() {
    route = errand = undefined
    if (visitor) visitor.vx = visitor.vz = 0
  }
  const letters = (...codes) => codes.map(input.label).join(' ')
  const keyList = () => [
    [letters('KeyW', 'KeyA', 'KeyS', 'KeyD'), 'Walk'],
    ['← →', 'Turn'],
    ['Shift', 'Walk faster'],
    [input.drags ? 'Drag' : 'Mouse', 'Look around'],
    [letters('KeyE'), 'Use what you’re facing'],
    [letters('KeyN'), 'Go to someone who needs you'],
    [letters('KeyG'), 'Go to a person or place'],
    ...(input.drags ? [['Click', 'Walk to a spot']] : []),
    ['Esc', 'Pause, then step out'],
  ]
  const hud = walkHud({
    stage,
    act(name, value) {
      if (name === 'resume') resume()
      if (name === 'leave') leave()
      if (name === 'next') next()
      if (name === 'list') openList()
      if (name === 'hands') office.setHands(value)
    },
  })
  const list = walkList({
    stage,
    choose({ kind, id, title }) {
      if (kind === 'person') goTo(id, false, title)
      else if (kind === 'floor') takeLift(id)
      else hop(() => stand(places().find((p) => p.id === id)))
    },
    closed: () => reconcile(),
  })
  const occupied = () => office.occupied() || list.open
  const input = walkInput({
    stage,
    canvas,
    owns: () => ({ arriving: 'walk', riding: 'walk', walking: occupied() ? 'panel' : 'walk', paused: 'card', busy: 'panel' })[session.mode],
    press(code) {
      if (session.mode === 'riding') {
        if (['Escape', 'KeyE', 'Enter'].includes(code)) skipRide()
        if (code === 'KeyN') next()
        return
      }
      if (code === 'Escape') {
        if (session.mode === 'walking') pause()
        else leave()
      }
      if (session.mode !== 'walking') return
      if (code === 'KeyE' || code === 'Enter') use(aim())
      if (code === 'KeyN') next()
      if (code === 'KeyG') openList()
    },
    look(dx, dy) {
      if (!['walking', 'riding'].includes(session.mode)) return
      look(visitor, dx, dy)
      steered = true
      looking = true
      office.invalidate()
    },
    tap(at) {
      if (session.mode !== 'walking') return
      if (at) approach(at)
      else use(aim())
    },
    released: () => (journey ? skipRide() : pause()),
    away: () => pause('Paused while you were away.'),
    changed: () => session.active && office.invalidate(),
  })
  function pause(why) {
    if (session.mode !== 'walking' || occupied()) return
    waitCard = why
    input.release()
    session.send('pause')
  }
  function resume() {
    if (session.send('resume')) input.capture()
  }
  /** A panel opened or closed. It has the keyboard for as long as it's there. */
  function reconcile() {
    if (occupied()) {
      if (session.send('busy')) input.release()
    } else if (session.send('free')) input.capture()
    document.body.classList.toggle('walk-talking', session.mode === 'busy' && !!office.selected())
  }

  /** Read the room again after anything in it moved. */
  function survey() {
    moments.leaveSeat()
    field = engine.ground()
    version = engine.layoutVersion
    if (level !== office.level()) bodies = []
    level = office.level()
    field.reach(...door())
  }
  const door = () => {
    const [x, z] = engine.room.lift
    return [x - 1.3, z]
  }
  function stand(spot) {
    const [x, z] = spot ? [spot.x, spot.z] : door()
    const next = visitorAt(field, x, z, spot ? 0 : -Math.PI / 2 - 0.25)
    if (!next) return false
    if (spot) next.yaw = spot.yaw ?? toward([next.x, next.z], spot.look ?? [x, z + 1])
    next.pitch = spot?.high === undefined ? -0.06 : Math.atan2(spot.high - next.y, Math.hypot(spot.look[0] - next.x, spot.look[1] - next.z))
    moments.leaveSeat()
    visitor = next
    stop()
    looking = true
    return true
  }
  /** Everywhere worth walking to, with the first desk somebody could join. */
  function places() {
    const index = engine.room.seats.findIndex((_, i) => !bodies[i]?.here && office.describe({ index: i }))
    const seat = engine.room.seats[index]
    const spot = seat && besidePerson(field, seat, 0)
    return [
      ...engine.places(),
      ...(spot ? [{ id: 'empty', title: 'An empty desk', x: spot.x, z: spot.z, look: seat, high: 0.7 }] : []),
    ]
  }
  function standBeside(person) {
    const { room } = engine
    const body = bodies[person.index]
    const at = body?.here ? body.position : room.seats[person.index]
    if (!at) return stand()
    return stand(besidePerson(field, at, body?.here ? body.yaw : 0))
  }
  function headOf(index) {
    const body = bodies[index]
    if (!body?.here) return
    const [x, z] = body.position
    const near = field.nearest(x, z, 1.5)
    const floor = near ? field.height(...near) : 0
    return [x, floor + (body.elevation ?? 0) + (body.sit > 0.5 ? 1.2 : 1.5), z]
  }

  /** Dark, move, light. Only the latest journey arrives. */
  function hop(move) {
    const mine = ++trip
    stop()
    return hud.veil(() => {
      if (mine !== trip || !session.active) return
      // A jump ends any ride that was under way.
      if (journey) stepOff()
      move()
      if (session.active && (version !== engine.layoutVersion || level !== office.level())) survey()
      office.invalidate()
    })
  }
  function goTo(id, open = false, name = find(id)?.name) {
    if (!find(id)) return hud.say((name ?? 'That person') + ' has left.')
    const asked = office.waiting().includes(id)
    return hop(() => {
      const now = find(id)
      if (!now) return hud.say(name + ' has left.')
      if (now.level !== office.level()) office.changeFloor(now.level)
      if (version !== engine.layoutVersion || level !== office.level()) survey()
      standBeside(now)
      if (open) talk(id)
      if (asked && !office.waiting().includes(id)) hud.say(name + ' no longer needs an answer.')
    })
  }
  /** Open the same panel the view from above opens. Nothing is sent. */
  function talk(id) {
    const asked = office.waiting().includes(id)
    attending = { id, name: find(id)?.name }
    office.visit(id)
    reconcile()
    // The request can take a moment to load. Never land on a button, and
    // never take the keyboard from a field someone already chose.
    const since = performance.now()
    let landed
    const settleFocus = () => {
      const waited = performance.now() - since
      if (!session.active || office.selected() !== id || waited > 5000) return
      const { activeElement } = document
      const free = !activeElement || activeElement === canvas || activeElement === document.body
      if (!free && activeElement !== landed) return
      // Loading the conversation can redraw it, which drops the focus again.
      if (free && office.focusVisit(asked && waited < 3500)) landed = document.activeElement
      if (!landed || waited < 1500) setTimeout(settleFocus, 90)
    }
    settleFocus()
  }
  function next() {
    const ids = office.waiting()
    const id = afterCaller(ids, office.selected() ?? attending?.id)
    if (id) goTo(id, true)
    else hud.say('Nobody needs you right now.', 2.5)
  }
  /** Ride when standing at the lift. From anywhere else, or with less motion, arrive. */
  function takeLift(n) {
    const [x, z] = engine.room.lift
    const near = Math.hypot(visitor.x - x, visitor.z - z) < reach.object + 0.9
    if (!options.motion || !near || n === level || !session.send('ride')) return ride(n)
    stop()
    moments.leaveSeat()
    steered = false
    input.capture()
    journey = liftRide({ from: level, to: n, start: visitor, dock: [x, z] })
    office.invalidate()
  }
  function stepOff() {
    journey = undefined
    session.send('arrived')
    // Esc let go of the mouse on the way, so wait for a click.
    if (!input.locked && !input.drags) pause()
  }
  function skipRide() {
    if (journey) ride(journey.to)
  }
  function riding(dt) {
    const trip = journey
    if (trip.phase !== 'changing' && trip.step(dt) === 'changing')
      // Not in the middle of drawing a frame.
      setTimeout(() => {
        if (journey !== trip || !session.active) return
        office.changeFloor(trip.to)
        survey()
        const out = visitorAt(field, ...door())
        trip.ready(engine.room.lift, [out.x, out.z])
        office.invalidate()
      })
    else if (trip.phase !== 'changing' && level !== office.level()) return ride(office.level())
    const { x, z } = trip.pose()
    const standing = trip.phase === 'leaving' ? field.height(x, z) : 0
    Object.assign(visitor, { x, z, y: visitor.y + ((standing || 0) + eyeHeight - visitor.y) * Math.min(1, dt * 9) })
    // Look at the view on the way and at the doors as they open. The mouse wins.
    if (!steered) {
      const out = trip.phase === 'opening' || trip.phase === 'leaving'
      const yaw = trip.phase === 'boarding' ? Math.PI / 2 : out ? -Math.PI / 2 : 0.35
      face(visitor, [x + Math.sin(yaw), visitor.y - 0.08, z + Math.cos(yaw)], dt * 0.55, false)
    }
    if (trip.done) stepOff()
    return true
  }
  function ride(n) {
    hop(() => {
      if (n === office.level()) return stand()
      office.changeFloor(n)
      survey()
      stand()
    })
  }
  /** Everywhere, or only the floors for someone standing at the lift. */
  function openList(lift = false) {
    if (!['walking', 'paused'].includes(session.mode)) return
    const people = office.people(),
      floors = office.floors()
    const rank = (p) => (p.ask ? 0 : p.level === level ? 1 : 2)
    const storeys = floors.length < 2 ? [] : floors.map((name, i) => ({
      kind: 'floor', id: i, title: 'Floor ' + (i + 1), ask: people.some((p) => p.ask && p.level === i),
      detail: name + (i === level ? ' · You’re here' : people.some((p) => p.ask && p.level === i) ? ' · Needs you' : ''),
    }))
    if (lift) {
      const last = (f) => (f.id === level ? 2 : f.ask ? 0 : 1)
      list.show(storeys.sort((a, b) => last(a) - last(b)), 'Choose a floor')
      return reconcile()
    }
    list.show(
      [
        ...people
          .sort((a, b) => rank(a) - rank(b))
          .map((p) => ({
            kind: 'person', id: p.id, title: p.name, ask: p.ask,
            detail: [p.level === level ? '' : 'Floor ' + (p.level + 1), p.detail].filter(Boolean).join(' · '),
          })),
        ...places().map((p) => ({ kind: 'place', id: p.id, title: p.title })),
        ...storeys,
      ],
    )
    reconcile()
  }

  const standing = () =>
    office.people().flatMap((p) => {
      const head = p.level === level && headOf(p.index)
      return head ? [{ index: p.index, x: head[0], y: head[1], z: head[2] }] : []
    })
  const taken = ({ x, z }) => bodies.find((p) => p.here && Math.hypot(p.position[0] - x, p.position[1] - z) < elbow)
  /** The visitor's own small pleasures come first. The rest is the studio's. */
  function describe(target) {
    if (target.seat) return { title: target.seat === 'sofa' ? 'Sit on the sofa' : 'Take a seat' }
    if (target.action === 'coffee') return { title: moments.holding ? 'Put the cup down' : 'Pour a coffee' }
    return office.describe(target)
  }
  function aim() {
    if (moments.resting) {
      // From a chair, only what the eye rests on. Leaning over people is rude.
      return (ahead = facing(visitor, engine.pickAhead(reach.object), [], describe))
    }
    const spots = engine.seats().filter((seat) => !taken(seat))
    const { cat, hearthside } = engine
    if (cat) spots.push({ ...cat, id: 'cat', action: 'pet' })
    if (hearthside) spots.push({ ...hearthside, id: 'hearthside', action: 'tend' })
    return (ahead = facing(visitor, engine.pickAhead(reach.object), standing(), describe, spots))
  }
  function use(target) {
    if (!target) {
      if (moments.sip()) office.invalidate()
      return
    }
    if (target.action === 'lift') return openList(true)
    // A raised flag leads to whoever raised it.
    if (target.action === 'letterbox' && office.waiting().length) return next()
    if (target.seat) {
      const seat = engine.seats().find((s) => s.id === target.seat)
      if (!seat || taken(seat)) return hud.say('Someone is sitting there.', 2.5)
      stop()
      moments.sit(seat, visitor)
      ahead = undefined
      return office.invalidate()
    }
    if (target.action === 'coffee') {
      if (moments.holding) moments.putDown()
      else moments.pour()
      looking = true
      return office.invalidate()
    }
    if (target.action === 'pet') {
      if (!moments.petting && office.use(target) !== false) {
        fur = engine.fur()
        moments.pet()
      }
      return office.invalidate()
    }
    const person = target.index === undefined ? undefined : office.people().find((p) => p.level === level && p.index === target.index)
    if (person) return talk(person.id)
    const said = office.use(target)
    if (said) hud.say(said, 3)
    looking = true
    reconcile()
    office.invalidate()
  }
  /** A click without pointer capture: use what's near, or walk over there. */
  function approach({ x, y }) {
    const hit = engine.pickAt(x, y)
    const person = hit?.index === undefined ? undefined : office.people().find((p) => p.level === level && p.index === hit.index)
    if (person) {
      const head = headOf(person.index)
      if (head && Math.hypot(head[0] - visitor.x, head[2] - visitor.z) < reach.person) return talk(person.id)
      const spot = besidePerson(field, bodies[person.index]?.position ?? engine.room.seats[person.index], bodies[person.index]?.yaw)
      route = spot && field.route([visitor.x, visitor.z], [spot.x, spot.z])
      errand = route && { id: person.id, name: person.name }
      return office.invalidate()
    }
    const near = engine.pickAt(x, y, reach.object)
    const offered = near && describe(near)
    if (offered) return use({ ...near, ...offered })
    const spot = groundAhead(field, visitor, engine.rayThrough(x, y))
    route = spot && field.route([visitor.x, visitor.z], spot)
    errand = undefined
    if (!route) hud.say('You can’t stand there.', 2)
    office.invalidate()
  }

  function enter() {
    if (session.active || !office.available()) return false
    const { width, depth } = engine.room
    saved = { view: office.saveView(), level: office.level(), width, depth }
    office.grounds(true)
    level = undefined
    survey()
    const chosen = find(office.selected())
    if (chosen) standBeside(chosen)
    else stand()
    if (!visitor) {
      office.grounds(false)
      return false
    }
    attending = chosen && { id: chosen.id, name: chosen.name }
    last = undefined
    moments.clear()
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
        session.send('arrived')
        office.invalidate()
      })
    }
    return true
  }
  function finish(restore = true) {
    trip++
    clearTimeout(glance)
    moments.clear()
    journey = undefined
    list.close(true)
    session.send('left')
    input.release()
    hud.show(false)
    blend = 0
    engine.setDetail(0)
    office.grounds(false)
    const { width, depth } = engine.room
    if (restore && saved.level === office.level() && saved.width === width && saved.depth === depth) saved.view()
    field = visitor = saved = attending = ahead = undefined
    bodies = []
    office.invalidate()
  }
  function leave() {
    if (!session.send('leave')) return
    trip++
    input.release()
    if (options.motion && blend === 1) return
    hud.veil(() => finish())
  }
  /** Something else needs the camera now. */
  function abort() {
    if (session.active) finish(false)
  }
  // Someone walking past has right of way, and so does an empty chair.
  function crowd() {
    return [...bodies.filter((p) => p.here).map((p) => p.position), ...bodies.flatMap((p) => (p.chair ? [p.chair] : []))]
  }
  /** Keep to the same person as the panel, whoever opened it. */
  function keepCompany(dt) {
    const id = office.selected()
    if (!id) {
      if (attending && session.mode === 'walking' && !find(attending.id)) hud.say(attending.name + ' has left.')
      attending = undefined
      return false
    }
    const person = find(id)
    if (!person || person.level !== level) return false
    const head = headOf(person.index)
    if (attending?.id !== id) {
      attending = { id, name: person.name }
      if (!head || Math.hypot(head[0] - visitor.x, head[2] - visitor.z) > 3.2) {
        hud.veil(undefined, true)
        standBeside(person)
      }
    }
    if (!head) return true
    // The panel covers the right of the view, so look a little past them.
    const panel = Math.min(400, canvas.clientWidth * 0.5) / canvas.clientWidth
    const half = Math.tan((fov * Math.PI) / 360) * (canvas.clientWidth / canvas.clientHeight)
    return face(visitor, head, dt, !options.motion, -Math.atan(panel * half))
  }
  function tick(dt) {
    if (session.mode === 'riding') return riding(dt)
    if (version !== engine.layoutVersion || level !== office.level()) {
      const moved = level !== office.level()
      survey()
      if (moved) {
        hud.veil(undefined, true)
        const chosen = find(office.selected())
        if (chosen) standBeside(chosen)
        else stand()
      } else settle(visitor, field)
    }
    if (['walking', 'busy', 'paused'].includes(session.mode)) reconcile()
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
    const turning = keepCompany(dt)
    const busy = moments.step(dt)
    const { cat } = engine
    if (moments.petting && cat) face(visitor, [cat.x, cat.y, cat.z], dt * 0.7, !options.motion)
    if (moments.resting) return sitStill(dt, mode) || busy || turning
    if (mode !== 'walking') return busy || walkStep(visitor, { forward: 0, side: 0 }, dt, field, crowd()) || turning
    const wish = input.intent()
    if (wish.turn) look(visitor, -wish.turn * dt * 820, 0)
    if (wish.forward || wish.side) route = errand = undefined
    if (errand && !find(errand.id)) {
      hud.say(errand.name + ' has left.')
      stop()
    }
    const going = route && followRoute(visitor, route, field)
    if (route && !going) {
      const then = errand
      stop()
      if (then) talk(then.id)
    }
    if (going && route[0]) face(visitor, [route[0][0], visitor.y - 0.12, route[0][1]], dt * 0.6, false)
    const moving = walkStep(visitor, going ?? wish, dt, field, crowd())
    stride += Math.hypot(visitor.vx, visitor.vz) * dt * 4.6
    return moving || busy || !!going || !!wish.turn || !!wish.forward || !!wish.side
  }
  /** In a seat you can look around. Any step, or anyone who needs the place, gets you up. */
  function sitStill(dt, mode) {
    const wish = mode === 'walking' ? input.intent() : { forward: 0, side: 0, turn: 0 }
    if (wish.turn) look(visitor, -wish.turn * dt * 820, 0)
    const seat = engine.seats().find((s) => s.id === moments.seat)
    const visitorHere = seat && taken(seat)
    if (visitorHere && moments.stand()) hud.say('You got up to make room.', 3)
    if (wish.forward || wish.side || route) moments.stand()
    const eyes = moments.eyes()
    if (eyes) Object.assign(visitor, eyes)
    visitor.vx = visitor.vz = 0
    looking = true
    return !!wish.turn || !!wish.forward || !!wish.side || !moments.resting
  }

  /** Lean down to the cat, close enough to reach, without taking a step. */
  function bow() {
    const lean = moments.lean()
    const { cat } = engine
    if (!lean || !cat) return visitor
    const away = Math.hypot(visitor.x - cat.x, visitor.z - cat.z) || 1
    const close = Math.min(1, 0.47 / away)
    const to = (a, b) => a + (b - a) * lean
    const at = { ...visitor, x: to(visitor.x, cat.x + (visitor.x - cat.x) * close), y: to(visitor.y, cat.y + 0.56), z: to(visitor.z, cat.z + (visitor.z - cat.z) * close) }
    at.pitch = to(visitor.pitch, Math.atan2(cat.y + 0.1 - at.y, Math.hypot(at.x - cat.x, at.z - cat.z)))
    return at
  }
  function hands() {
    const pose = moments.hands() ?? { cup: 0, sip: 0, full: 0, reach: 0, press: 0 }
    pose.tone = office.hands()
    // The cat stretches into it, so keep finding their back.
    if (pose.reach && performance.now() - felt > 160) {
      felt = performance.now()
      const now = engine.fur()
      if (now.length === fur.length) fur = fur.map((p, i) => ({ ...now[i], y: p.y + (now[i].y - p.y) * 0.6 }))
    }
    if (pose.reach && fur.length) {
      const at = pose.along * (fur.length - 1), i = Math.min(fur.length - 2, Math.floor(at)), f = at - i
      const a = fur[Math.max(0, i)], b = fur[i + 1] ?? a
      pose.at = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }
    }
    return pose
  }
  function display() {
    const people = office.people()
    const calls = office.waiting()
    const waiting = calls.flatMap((id) => {
      const p = people.find((row) => row.id === id)
      const head = p && p.level === level ? headOf(p.index) : undefined
      return p ? [{ ...p, x: head?.[0], z: head?.[2] }] : []
    })
    const floors = office.floors()
    // The one you're already talking to doesn't need pointing out.
    const others = waiting.filter((p) => p.id !== office.selected())
    const only = others.length === 1 && others[0]
    const going = journey && journey.pose()
    if (going) hud.where(journey.to > journey.from ? 'Going up' : 'Going down', 'Floor ' + (Math.round(going.level) + 1) + ' of ' + floors.length + ' · to ' + (floors[journey.to] ?? 'the top'))
    else hud.where(floors[level], (floors.length > 1 ? 'Floor ' + (level + 1) + ' of ' + floors.length + ' · ' : '') + office.clock())
    hud.needs(others.length, only && only.name + ' needs you' + (only.level === level ? '' : ' · Floor ' + (only.level + 1)), input.label('KeyN'), office.linked())
    const caller = nextCaller(visitor, waiting, level)
    let arrow
    if (caller) {
      const upstairs = caller.level !== level
      const [x, z] = upstairs ? engine.room.lift : [caller.x, caller.z]
      const half = Math.atan(Math.tan((fov * Math.PI) / 360) * (canvas.clientWidth / canvas.clientHeight)) * 0.88
      const at = x === undefined ? undefined : edgeArrow(visitor, x, z, half)
      arrow = at && { ...at, title: upstairs ? 'Floor ' + (caller.level + 1) + ' · ' + caller.name : caller.name }
    }
    hud.arrow(journey ? undefined : arrow)
    if (journey) hud.keys([[letters('KeyE'), 'Skip the ride'], input.drags ? ['Drag', 'Look'] : ['Mouse', 'Look']])
    if (session.mode !== 'walking') return hud.focus()
    const now = performance.now()
    if (looking && now - looked > 90) {
      looked = now
      looking = false
      aim()
    } else if (looking) {
      // A still room may not draw again by itself, so ask for one more look.
      clearTimeout(glance)
      glance = setTimeout(office.invalidate, 95)
    }
    hud.focus(moments.petting ? undefined : ahead, input.label('KeyE'))
    hud.keys([
      ...(moments.holding && moments.left && !ahead ? [[letters('KeyE'), 'Sip']] : []),
      [letters('KeyW', 'KeyA', 'KeyS', 'KeyD'), moments.seat ? 'Get up' : 'Walk'],
      input.drags ? ['Drag', 'Look'] : ['Mouse', 'Look'],
      ...(waiting.length ? [[letters('KeyN'), 'Who needs you']] : []),
      [letters('KeyG'), 'Go to'],
      ['Esc', 'Pause'],
    ])
  }
  return {
    moving: false,
    enter,
    leave,
    abort,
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
      if (moving) looking = true
      if (moving && this.moving) {
        if (pace.feed(ms)) {
          engine.setDetail(pace.level)
          if (pace.struggling) hud.say('This computer is finding the walk heavy. The view from above is lighter.', 8)
        }
      } else pace.rest()
      last = now
      this.moving = moving
      const pose = journey?.pose()
      return {
        ...bow(), blend: ease(Math.max(0, blend)), hands: blend === 1 ? hands() : undefined, stride,
        ride: pose && { level: pose.level, x: pose.car, doors: pose.doors, sign: String(Math.round(pose.level) + 1) },
      }
    },
    /** After the room is drawn, with the people where they ended up. */
    after(result, occupants) {
      if (!session.active) return
      bodies = result.actors.map((p, i) => ({ ...p, here: !!occupants[i] || p.departing }))
      if (bodies.some((p) => p.here && p.walk > 0)) looking = true
      if (session.mode !== 'arriving' && session.mode !== 'leaving') display()
    },
    /** For checks: where the visitor is and what they can use. */
    get at() {
      return visitor && { ...visitor, mode: session.mode, level, facing: ahead, eyeHeight, seat: moments.seat, cup: moments.left }
    },
  }
}
