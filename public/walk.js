import {
  besidePerson, edgeArrow, eyeHeight, face, followRoute, groundAhead, look, settle, sightline, strideAhead, toward, visitorAt, walkStep, wrap,
} from './walk-rules.js'
import { afterCaller, facing, nextCaller, reach } from './walk-focus.js'
import { elbow, walkMoments } from './walk-moment.js'
import { liftRide } from './walk-ride.js'
import { aboard, buttonAhead, buttons, callers, liftCall } from './walk-lift.js'
import { walkSession } from './walk-session.js'
import { comfort, lens } from './contracts-walk.js'
import { walkGaze } from './walk-gaze.js'
import { walkInput } from './walk-input.js'
import { walkPad } from './walk-pad.js'
import { walkThumb } from './walk-thumb.js'
import { repeated, walkList } from './walk-list.js'
import { walkHud } from './walk-hud.js'
import { walkPace } from './walk-pace.js'
import { floorOf, walkTrail } from './walk-trail.js'

// A visit on foot. It borrows the camera and the keys, reads the office as it
// is, and asks the studio to do anything that matters. It can't message,
// approve or launch, and it keeps nothing about where someone walked.
const glide = 1.05
const [turnBy, turnEvery, hopEvery] = [Math.PI / 6, 0.42, 0.6]
const ease = (t) => t * t * (3 - 2 * t)

/**
 * Someone who is `away` is in the office while you visit another building.
 * @typedef {{ id: string, name: string, level: number, index: number, detail: string, ask: boolean, away?: boolean }} Person
 * @param {{
 *   canvas: HTMLCanvasElement, stage: HTMLElement, engine: any, options: { motion: boolean, keys: boolean },
 *   office: {
 *     available: () => boolean, level: () => number, floors: () => string[], clock: () => string, linked: () => boolean,
 *     people: () => Person[], waiting: () => string[], selected: () => string | null, occupied: () => boolean,
 *     visit: (id: string) => void, focusVisit: (asked: boolean) => boolean, changeFloor: (level: number) => void,
 *     building: () => string, ways: () => { id?: string, title: string, verb: string }[], travel: (id?: string, floor?: number) => void,
 *     describe: (hit: any) => { title: string, ask?: boolean } | undefined, use: (hit: any) => void,
 *     hands: () => number, prefs: () => object, prefer: (patch: object) => void, saveView: () => () => void, grounds: (on: boolean) => void, invalidate: () => void,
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
    called,
    trip = 0,
    ahead,
    looked = 0,
    looking = true,
    stride = 0,
    glance,
    fur = [],
    felt = 0,
    journey,
    steered = false,
    stayed = false,
    gaze,
    choice,
    toured,
    turnWait = 0,
    hopWait = 0,
    toldLevel,
    toldNeeds = '',
    crossing,
    fading = false
  const pace = walkPace()
  const trail = walkTrail()
  const moments = walkMoments(() => options.motion)
  const wants = () => comfort(office.prefs(), options.motion)
  const angle = () => lens(wants().view, canvas.clientWidth / canvas.clientHeight)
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
    hud.pause(mode === 'paused', { hint: waitCard ?? 'The office carries on without you.', keys: keyList(), tone: office.hands(), comfort: wants(), back: key('Escape') })
    waitCard = undefined
    if (mode === 'walking' && from !== 'arriving') canvas.focus({ preventScroll: true })
    office.invalidate()
  })
  function stop() {
    route = errand = gaze = choice = undefined
    thumb.drop()
    if (visitor) visitor.vx = visitor.vz = 0
  }
  const letters = (...codes) => codes.map(input.label).join(' ')
  /** What this control is called on whatever is in someone's hands. */
  const key = (code) => (pad.using ? pad.label(code) : code === 'Escape' ? 'Esc' : input.label(code))
  const keyList = () => pad.using ? [
    ['Left stick', 'Walk'],
    ['Right stick', 'Look around'],
    [key('KeyE'), 'Use what you’re facing'],
    [key('KeyN'), 'Go to someone who needs you'],
    [key('KeyG'), 'Go to a person or place'],
    [key('KeyB'), 'Back to where you were'],
    ['← →', 'Turn to the next thing'],
    [key('Escape'), 'Pause, then step out'],
  ] : input.touch ? [
    ['Drag', 'Look around'],
    ['Tap', 'Walk to a spot, or to a person to talk'],
  ] : [
    [letters('KeyW', 'KeyA', 'KeyS', 'KeyD'), 'Walk'],
    ['← →', 'Turn'],
    ['Shift', 'Walk faster'],
    [input.drags ? 'Drag' : 'Mouse', 'Look around'],
    [letters('KeyE'), 'Use what you’re facing'],
    [letters('KeyN'), 'Go to someone who needs you'],
    [letters('KeyG'), 'Go to a person or place'],
    [letters('KeyB'), 'Back to where you were'],
    ['Tab', 'Turn to the next thing. Enter goes there'],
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
      if (name === 'back') goBack()
      if (name === 'pause') pause()
      if (name === 'use') session.mode === 'riding' ? skipRide() : act()
      if (name === 'hands') office.prefer({ hands: value })
      if (name === 'comfort') office.prefer(value)
    },
  })
  const thumb = walkThumb(hud.thumb, { changed: () => session.active && office.invalidate() })
  const pad = walkPad({
    active: () => session.active,
    lost: () => pause('The controller isn’t connected.'),
    changed: () => office.invalidate(),
    press(code) {
      if (list.open) return list.press({ KeyE: 'Enter', Escape: 'Escape', up: 'ArrowUp', down: 'ArrowDown' }[code])
      if (session.mode === 'paused') return onCard(code)
      // A request is answered on the screen, never with a button in passing.
      if (session.mode === 'busy') return code === 'Escape' && office.selected() ? office.dismiss() : undefined
      if (code === 'left' || code === 'right') tour(code === 'right' ? 1 : -1)
      else press(code)
    },
  })
  function onCard(code) {
    const { activeElement } = document
    if (code === 'up' || code === 'down') hud.step(code === 'up' ? -1 : 1)
    if (code === 'KeyE') activeElement?.click?.()
    if (code === 'Escape') leave()
    if ((code === 'left' || code === 'right') && activeElement?.type === 'range') {
      activeElement[code === 'left' ? 'stepDown' : 'stepUp']()
      activeElement.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }
  const list = walkList({
    stage,
    choose({ kind, id, title }) {
      if (kind === 'person') goTo(id, false, title)
      else if (kind === 'floor') takeLift(id)
      else if (kind === 'way') travel(id)
      else if (kind === 'back') goBack()
      else hop(() => stand(places().find((p) => p.id === id)))
    },
    closed: () => reconcile(),
  })
  const occupied = () => office.occupied() || list.open
  const input = walkInput({
    stage,
    canvas,
    owns: () => ({ arriving: 'walk', riding: 'walk', walking: occupied() ? 'panel' : 'walk', paused: 'card', busy: 'panel' })[session.mode],
    keep: () => wants().keep,
    press(code, e) {
      pad.rest()
      if (code === 'Tab') tour(e.shiftKey ? -1 : 1)
      else press(code)
    },
    look(dx, dy) {
      if (!['walking', 'riding'].includes(session.mode)) return
      look(visitor, dx, dy)
      pad.rest()
      gaze = choice = undefined
      steered = true
      looking = true
      office.invalidate()
    },
    tap(at) {
      if (session.mode !== 'walking') return
      if (at) approach(at)
      else act()
    },
    released: () => (journey ? skipRide() : pause()),
    away: () => pause('Paused while you were away.'),
    changed: () => session.active && office.invalidate(),
  })
  function press(code) {
    if (session.mode === 'riding') {
      // The last press of a button often lands just after the doors begin to shut.
      if (code === 'Escape' || (['KeyE', 'Enter'].includes(code) && !(stayed && journey?.phase === 'shutting'))) skipRide()
      if (code === 'KeyN') next()
      return
    }
    if (code === 'Escape') {
      if (session.mode === 'walking') pause()
      else leave()
    }
    if (session.mode !== 'walking') return
    if (code === 'KeyE' || code === 'Enter') act()
    if (code === 'KeyN') next()
    if (code === 'KeyG') openList()
    if (code === 'KeyB') goBack()
  }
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
    field = engine.ground()
    version = engine.layoutVersion
    // Somebody new two desks along is no reason to be stood up. The seat you
    // are in may have moved with the room, and you with it.
    const seat = moments.seat && level === office.level() && engine.seats().find((s) => s.id === moments.seat)
    if (seat) moments.keepSeat(seat, (x, z) => field.nearest(x, z))
    else moments.leaveSeat()
    if (level !== office.level()) bodies = []
    level = office.level()
    choice = toured = ahead = undefined
    // Standing still, nothing else would ask what is in front.
    looking = true
    field.reach(...door())
    const way = office.ways()[0]
    const spot = way && (way.id ? engine.places().find((p) => p.id === 'shore') : engine.gate())
    // The water's edge leads away from the office, and the front steps back to it.
    crossing = spot && { x: spot.x + (way.id ? -0.9 : 0), y: field.height(...(field.nearest(spot.x, spot.z) ?? [0, 0])) + 0.7, z: spot.z + (way.id ? 0 : 0.9) }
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
    // The scene already stands everyone on their own level.
    return [x, (body.elevation ?? 0) + 1.5 - 0.3 * (body.sit ?? 0), z]
  }

  const here = () => ({ building: office.building(), floor: office.floors()[level], level, x: visitor.x, z: visitor.z, yaw: visitor.yaw, pitch: visitor.pitch })
  /** Back to where you stood before you went to see someone. */
  function goBack() {
    const mark = trail.from(here())
    if (!mark) return hud.say('You haven’t jumped away from anywhere.', 2.5)
    trail.clear()
    hop(() => {
      if (mark.building !== office.building()) {
        office.travel(mark.building ? 'hq' : undefined, mark.level)
        attending = undefined
      }
      const to = floorOf(mark, office.floors())
      if (to >= 0 && to !== office.level()) office.changeFloor(to)
      survey()
      const next = to >= 0 && visitorAt(field, mark.x, mark.z, mark.yaw)
      if (!next) {
        hud.say(mark.floor + ' has closed.')
        return stand()
      }
      moments.leaveSeat()
      visitor = Object.assign(next, { pitch: mark.pitch })
      looking = true
    }, { keep: false })
  }
  /** Dark, move, light. Only the latest journey arrives. */
  function hop(move, { keep = true } = {}) {
    const mine = ++trip
    if (keep) trail.leaving(here())
    stop()
    return hud.veil(() => {
      if (mine !== trip || !session.active) return
      // A jump ends any ride that was under way.
      if (journey) stepOff()
      move()
      if (session.active && (version !== engine.layoutVersion || level !== office.level())) survey()
      if (keep) trail.landed(here())
      office.invalidate()
    })
  }
  function goTo(id, open = false, name = find(id)?.name) {
    if (!find(id)) return hud.say((name ?? 'That person') + ' has left.')
    const asked = office.waiting().includes(id)
    return hop(() => {
      const now = find(id)
      if (!now) return hud.say(name + ' has left.')
      if (now.away) office.travel()
      const there = find(id)
      if (!there) return stand()
      if (there.level !== office.level()) office.changeFloor(there.level)
      if (version !== engine.layoutVersion || level !== office.level()) survey()
      standBeside(there)
      if (open) talk(id)
      if (asked && !office.waiting().includes(id)) hud.say(name + ' no longer needs an answer.')
    })
  }
  /** Go to another building, or home again, and arrive outside it. */
  function travel(id) {
    return hop(() => {
      office.travel(id)
      attending = undefined
      survey()
      stand(id ? engine.gate() : places().find((p) => p.id === 'shore'))
      // Home from upstairs has no garden to arrive in.
      if (!visitor) stand()
    })
  }
  /** Open the same panel the view from above opens. Nothing is sent. */
  function talk(id) {
    const asked = office.waiting().includes(id)
    attending = { id, name: find(id)?.name }
    called = id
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
    // Closing the panel ends the visit, not the round.
    const id = afterCaller(ids, office.selected() ?? called)
    if (id) goTo(id, true)
    else hud.say('Nobody needs you right now.', 2.5)
  }
  /** Ride when standing at the lift. From anywhere else, or with less motion, arrive. */
  function takeLift(n) {
    const [x, z] = engine.room.lift
    const near = Math.hypot(visitor.x - x, visitor.z - z) < reach.object + 0.9
    if (n === level && inCar()) return hud.say('You’re already here.', 2)
    if (!options.motion || wants().hop || !near || n === level || !session.send('ride')) return ride(n)
    stop()
    moments.leaveSeat()
    steered = false
    input.capture()
    stayed = inCar()
    journey = liftRide({ from: level, to: n, start: { x: visitor.x, z: visitor.z }, dock: [x, z], aboard: inCar() })
    office.invalidate()
  }
  function stepOff() {
    journey = undefined
    stayed = false
    call.clear()
    looking = true
    session.send('arrived')
    // Esc let go of the mouse on the way, so wait for a click.
    if (!input.locked && !input.drags) pause()
  }
  function skipRide() {
    if (journey) ride(journey.to)
  }
  const call = liftCall()
  let pressed,
    lift = 0
  const inCar = () => !!visitor && engine.lifts && aboard(engine.room.lift, visitor)
  /** One press is one floor. The car waits a moment for the next. */
  function pressButton(id) {
    if (id === 'list') return openList(true)
    pressed = id
    lift = 0.22
    looking = true
    if (!call.press(id === 'up' ? 1 : -1, level, office.floors().length)) hud.say(id === 'up' ? 'This is the top floor.' : 'This is the ground floor.', 2)
    office.invalidate()
  }
  function buttonTitle(id) {
    const floors = office.floors()
    if (id === 'list') return 'Choose a floor'
    const to = (call.goal ?? level) + (id === 'up' ? 1 : -1)
    return floors[to] ? (id === 'up' ? 'Up to floor ' : 'Down to floor ') + (to + 1) + ' · ' + floors[to] : id === 'up' ? 'Top floor' : 'Ground floor'
  }
  /** Buttons come back up and a chosen floor is left for. True while either is pending. */
  function waitForCar(dt) {
    if (pressed && (lift -= dt) <= 0) pressed = undefined
    if (!inCar() || session.mode === 'paused') call.clear()
    const to = call.step(dt)
    if (to !== undefined) takeLift(to)
    return !!pressed || call.goal !== undefined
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
      if (!stayed || out) face(visitor, [x + Math.sin(yaw), visitor.y - 0.08, z + Math.cos(yaw)], dt * 0.55, false)
    }
    if (trip.done) stepOff()
    return true
  }
  /** Riding is walking there. Only a floor chosen from across the room is a jump. */
  function ride(n) {
    const [x, z] = engine.room.lift
    const at = inCar() || stayed ? [visitor.x - (journey?.pose().car ?? x), visitor.z - z] : undefined
    hop(() => {
      if (n !== office.level()) {
        office.changeFloor(n)
        survey()
      }
      if (!at) return stand()
      const [cx, cz] = engine.room.lift
      visitor = visitorAt(field, cx + at[0], cz + at[1], visitor.yaw) ?? visitor
      looking = true
    }, { keep: !at })
  }
  /** Everywhere, or only the floors for someone standing at the lift. */
  function openList(lift = false) {
    if (!['walking', 'paused'].includes(session.mode)) return
    const people = office.people(),
      floors = office.floors()
    const same = repeated(people)
    const rank = (p) => (p.ask ? 0 : p.away ? 3 : p.level === level ? 1 : 2)
    const asked = (i) => people.some((p) => p.ask && !p.away && p.level === i)
    const storeys = floors.length < 2 ? [] : floors.map((name, i) => ({
      kind: 'floor', id: i, title: 'Floor ' + (i + 1), ask: asked(i),
      detail: name + (i === level ? ' · You’re here' : asked(i) ? ' · Needs you' : ''),
    }))
    if (lift) {
      const last = (f) => (f.id === level ? 2 : f.ask ? 0 : 1)
      list.show(storeys.sort((a, b) => last(a) - last(b)), 'Choose a floor')
      return reconcile()
    }
    const mark = trail.from(here())
    list.show(
      [
        ...(mark ? [{ kind: 'back', id: 'back', title: 'Where you were', detail: mark.building + mark.floor }] : []),
        ...people
          .sort((a, b) => rank(a) - rank(b))
          .map((p) => ({
            kind: 'person', id: p.id, title: p.name, ask: p.ask,
            detail: [p.away ? 'At your office' : p.level === level ? '' : 'Floor ' + (p.level + 1), !p.ask && p.usual && p.detail === same ? '' : p.detail].filter(Boolean).join(' · '),
          })),
        ...places().map((p) => ({ kind: 'place', id: p.id, title: p.title })),
        ...office.ways().map((w) => ({ kind: 'way', id: w.id, title: w.title })),
        ...storeys,
      ],
    )
    reconcile()
  }

  const standing = () =>
    office.people().flatMap((p) => {
      const head = !p.away && p.level === level && headOf(p.index)
      return head ? [{ index: p.index, x: head[0], y: head[1], z: head[2] }] : []
    })
  const neighbour = (index) => office.people().find((p) => !p.away && p.level === level && p.index === index)
  const taken = ({ x, z }) => bodies.find((p) => p.here && Math.hypot(p.position[0] - x, p.position[1] - z) < elbow)
  /** The visitor's own small pleasures come first. The rest is the studio's. */
  function describe(target) {
    if (target.seat) return { title: target.seat === 'sofa' ? 'Sit on the sofa' : 'Take a seat' }
    if (target.action === 'cross') return { title: office.ways()[0].verb }
    if (target.action === 'coffee') return { title: moments.holding ? 'Put the cup down' : 'Pour a coffee' }
    return office.describe(target)
  }
  function aim() {
    if (inCar()) {
      const button = buttonAhead(engine.room.lift, visitor, sightline(visitor))
      return (ahead = button && { button, title: buttonTitle(button) })
    }
    if (moments.resting) {
      // From a chair, only what the eye rests on. Leaning over people is rude.
      return (ahead = facing(visitor, engine.pickAhead(reach.object), [], describe))
    }
    const spots = engine.seats().filter((seat) => !taken(seat))
    const { cat, hearthside } = engine
    if (cat) spots.push({ ...cat, id: 'cat', action: 'pet' })
    if (hearthside) spots.push({ ...hearthside, id: 'hearthside', action: 'tend' })
    if (crossing) spots.push({ ...crossing, id: 'crossing', action: 'cross' })
    return (ahead = facing(visitor, engine.pickAhead(reach.object), standing(), describe, spots))
  }
  function use(target) {
    if (!target) {
      if (moments.sip()) office.invalidate()
      return
    }
    if (target.button) return pressButton(target.button)
    if (target.action === 'lift') {
      const [x, z] = engine.room.lift
      const { down } = carPanel()
      const first = buttons[level && (down || level === office.floors().length - 1) ? 1 : 0]
      return walkTo([x, z], { at: [x + first.x, first.y, z + first.z] }) ? office.invalidate() : openList(true)
    }
    if (target.action === 'cross') {
      const [way] = office.ways()
      return way && travel(way.id)
    }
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
    const person = target.index === undefined ? undefined : neighbour(target.index)
    if (person) return talk(person.id)
    const said = office.use(target)
    if (said) hud.say(said, 3)
    looking = true
    reconcile()
    office.invalidate()
  }
  /** A click without pointer capture: use what's near, or walk over there. */
  function approach({ x, y }) {
    const button = inCar() && buttonAhead(engine.room.lift, visitor, engine.rayThrough(x, y))
    if (button) return pressButton(button)
    const hit = engine.pickAt(x, y)
    const person = hit?.index === undefined ? undefined : neighbour(hit.index)
    if (person) {
      const head = headOf(person.index)
      if (head && Math.hypot(head[0] - visitor.x, head[2] - visitor.z) < reach.person) return talk(person.id)
      const spot = besidePerson(field, bodies[person.index]?.position ?? engine.room.seats[person.index], bodies[person.index]?.yaw)
      walkTo(spot && [spot.x, spot.z], { then: person })
      return office.invalidate()
    }
    const near = engine.pickAt(x, y, reach.object)
    const offered = near && describe(near)
    if (offered) return use({ ...near, ...offered })
    const spot = groundAhead(field, visitor, engine.rayThrough(x, y))
    if (!walkTo(spot)) hud.say('You can’t stand there.', 2)
    office.invalidate()
  }

  /** Step in where you are, or into another building by its own way in. */
  function enter(way) {
    if (session.active || !office.available()) return false
    const { width, depth } = engine.room
    saved = { view: office.saveView(), level: office.level(), width, depth }
    office.grounds(true)
    level = undefined
    if (way) office.travel(way.id, way.floor)
    survey()
    const chosen = !way && find(office.selected())
    if (way) stand(way.id && engine.gate())
    else if (chosen) standBeside(chosen)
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
    toldLevel = undefined
    toldNeeds = ''
    session.send('enter')
    pad.start()
    engine.setDetail(pace.level)
    input.capture()
    if (!wants().been) office.prefer({ been: true })
    if (options.motion && !way) blend = 0
    else {
      blend = -1
      hud.veil(() => {
        blend = 1
        session.send('arrived')
        office.invalidate()
      }, !!way)
    }
    return true
  }
  function finish(restore = true) {
    trip++
    trail.clear()
    clearTimeout(glance)
    moments.clear()
    journey = undefined
    list.close(true)
    session.send('left')
    input.release()
    hud.show(false)
    blend = 0
    fading = false
    engine.setDetail(0)
    if (office.building()) office.travel()
    office.grounds(false)
    const { width, depth } = engine.room
    if (restore && saved.level === office.level() && saved.width === width && saved.depth === depth) saved.view()
    field = visitor = saved = attending = called = ahead = undefined
    bodies = []
    office.invalidate()
  }
  function leave() {
    if (!session.send('leave')) return
    trip++
    input.release()
    fading = !options.motion || blend !== 1 || !!office.building()
    if (fading) hud.veil(() => finish())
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
  const gazing = walkGaze()
  function keepCompany(dt) {
    const id = office.selected()
    if (!id) {
      if (attending && session.mode === 'walking' && !find(attending.id)) hud.say(attending.name + ' has left.')
      attending = undefined
      return false
    }
    const person = find(id)
    // Someone from the office wants the floor. Go to them.
    if (person?.away) {
      hud.veil(undefined, true)
      attending = undefined
      trail.leaving(here())
      office.travel()
      survey()
      const there = find(id)
      if (there && there.level !== office.level()) {
        office.changeFloor(there.level)
        survey()
      }
      if (there) standBeside(there)
      else stand()
      trail.landed(here())
      return true
    }
    if (!person || person.level !== level) return false
    const head = headOf(person.index)
    if (attending?.id !== id) {
      attending = { id, name: person.name }
      called = id
      gazing.start()
      if (!head || Math.hypot(head[0] - visitor.x, head[2] - visitor.z) > 3.2) {
        hud.veil(undefined, true)
        standBeside(person)
      }
    }
    if (!head) return true
    const near = Math.hypot(head[0] - visitor.x, head[2] - visitor.z)
    const close = gazing.follow(bodies[person.index].walk > 0, near, dt, !!options.motion)
    if (!close) return false
    // The panel covers the right of the view, so look a little past them.
    const panel = Math.min(400, canvas.clientWidth * 0.5) / canvas.clientWidth
    const up = Math.tan((angle() * Math.PI) / 360)
    // On a phone it covers the bottom instead, so look a little below.
    if (canvas.clientWidth <= 800 && canvas.clientHeight > 570) return face(visitor, head, dt * close, !options.motion, 0, Math.atan(0.56 * up))
    return face(visitor, head, dt * close, !options.motion, -Math.atan(panel * up * (canvas.clientWidth / canvas.clientHeight)))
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
      if (fading) return true
      blend = Math.max(0, blend - dt / (glide * 0.8))
      if (blend === 0) finish()
      return true
    }
    const turning = keepCompany(dt)
    const waiting = waitForCar(dt)
    if (session.mode === 'riding') return riding(dt)
    const busy = moments.step(dt) || waiting
    const { cat } = engine
    if (moments.petting && cat) face(visitor, [cat.x, cat.y, cat.z], dt * 0.7, !options.motion)
    if (moments.resting) return sitStill(dt, mode) || busy || turning
    if (mode !== 'walking') return busy || walkStep(visitor, { forward: 0, side: 0 }, dt, field, crowd()) || turning
    const wish = intent()
    const spun = spin(wish, dt)
    const { hop: hops } = wants()
    if (wish.forward || wish.side) route = errand = gaze = choice = undefined
    if (hops && jump(wish, dt)) return true
    if (errand && !find(errand.id)) {
      hud.say(errand.name + ' has left.')
      stop()
    }
    const going = route && followRoute(visitor, route, field)
    if (route && !going) {
      const then = errand, at = gaze
      stop()
      gaze = at
      if (then) talk(then.id)
    }
    const settling = !route && gaze && face(visitor, gaze, dt * 1.6, wants().steps)
    if (!route && !settling) gaze = undefined
    if (going && route[0]) face(visitor, [route[0][0], visitor.y - 0.12, route[0][1]], dt * 0.6, false)
    const moving = walkStep(visitor, going ?? wish, dt, field, crowd())
    stride += Math.hypot(visitor.vx, visitor.vz) * dt * 4.6
    return moving || busy || !!going || spun || !!settling || !!wish.forward || !!wish.side
  }
  /** Keys, a controller and the glass all say the same thing. */
  function intent() {
    const all = [input.intent(), pad.intent(), thumb.intent()]
    const sum = (name) => Math.max(-1, Math.min(1, all.reduce((n, i) => n + (i[name] ?? 0), 0)))
    return { forward: sum('forward'), side: sum('side'), turn: sum('turn'), tilt: sum('tilt'), fast: all.some((i) => i.fast) }
  }
  /** Turn smoothly, or a step at a time for anyone a spinning room upsets. */
  function spin({ turn, tilt }, dt) {
    if (turn || tilt) gaze = choice = undefined
    if (tilt) look(visitor, 0, -tilt * dt * 620)
    if (!wants().steps) {
      if (turn) look(visitor, -turn * dt * 820, 0)
      return !!(turn || tilt)
    }
    if (Math.abs(turn) < 0.5) {
      turnWait = 0
      return !!(turn || tilt)
    }
    turnWait -= dt
    if (turnWait <= 0) {
      visitor.yaw = wrap(visitor.yaw + Math.sign(turn) * turnBy)
      turnWait = turnEvery
    }
    return true
  }
  /** A stride at a time, arriving instead of gliding. */
  function jump(wish, dt) {
    if (Math.hypot(wish.forward, wish.side) < 0.3) {
      hopWait = 0
      return false
    }
    hopWait -= dt
    if (hopWait > 0) return true
    hopWait = hopEvery
    const mine = ++trip
    hud.veil(() => {
      if (mine !== trip || session.mode !== 'walking') return
      const spot = strideAhead(visitor, wish, field, crowd())
      if (spot) Object.assign(visitor, spot, { vx: 0, vz: 0 })
      looking = true
      office.invalidate()
    }, false, true)
    return true
  }
  /** Walk to a spot, then look at something or speak to someone. */
  function walkTo(spot, { then, at } = {}) {
    const way = spot && field.route([visitor.x, visitor.z], spot)
    if (!way) return false
    if (!wants().hop) {
      stop()
      route = way
      errand = then && { id: then.id, name: then.name }
      gaze = at
      return true
    }
    hop(() => {
      const next = visitorAt(field, ...spot, visitor.yaw)
      if (!next) return
      moments.leaveSeat()
      visitor = next
      looking = true
      if (at) face(visitor, at, 0, true)
      if (then && find(then.id)) talk(then.id)
    }, { keep: false })
    return true
  }
  /** Turn to the next thing on this floor, going round to the right. */
  function tour(by) {
    if (session.mode !== 'walking' || moments.resting) return
    const here = [visitor.x, visitor.z]
    if (!toured || Math.hypot(toured.x - here[0], toured.z - here[1]) > 0.3) {
      const people = office.people().flatMap((p) => {
        const head = !p.away && p.level === level && headOf(p.index)
        return head ? [{ person: p, title: p.name, at: head, spot: besidePerson(field, bodies[p.index].position, bodies[p.index].yaw) }] : []
      })
      const things = places().filter((p) => p.look).map((p) => ({ title: p.title, at: [p.look[0], p.high ?? 1.2, p.look[1]], spot: p }))
      const round = (t) => (visitor.yaw - toward(here, [t.at[0], t.at[2]]) + 0.05 + Math.PI * 4) % (Math.PI * 2)
      const stops = [...people, ...things].filter((t) => t.spot).map((t) => [round(t), t]).sort((a, b) => a[0] - b[0])
      toured = { x: here[0], z: here[1], stops: inCar() ? carStops() : stops.map(([, t]) => t), index: by > 0 ? -1 : 0 }
    }
    const { stops } = toured
    if (!stops.length) return hud.say('Nothing here to go to.', 2)
    stop()
    toured.index = (toured.index + by + stops.length) % stops.length
    const { person, title, at, spot } = stops[toured.index]
    gaze = at
    // What's already in reach is offered as itself.
    const near = person ? Math.hypot(at[0] - here[0], at[2] - here[1]) < reach.person : Math.hypot(spot.x - here[0], spot.z - here[1]) < 0.6
    const asks = person && office.waiting().includes(person.id)
    choice = {
      person, at, spot, near, ask: asks,
      title: near && person ? insideName(person, asks) : person ? 'Go to ' + title : spot.id === 'shore' ? 'Go down to the water' : 'Go to the ' + title.toLowerCase(),
    }
    if (near && !person) choice = undefined
    if (stops[toured.index].button) choice = { ...stops[toured.index], near: true, title: buttonTitle(stops[toured.index].button) }
    looking = true
    office.invalidate()
  }
  /** In the car, the buttons and then the way out. */
  function carStops() {
    const [x, z] = engine.room.lift, out = door()
    const spot = { x: visitor.x, z: visitor.z }
    return [
      ...buttons.map((b) => ({ button: b.id, title: b.id, at: [x + b.x, b.y, z + b.z], spot })),
      { title: 'way out', at: [out[0], 1.3, out[1]], spot: { x: out[0], z: out[1] } },
    ]
  }
  const insideName = (person, asks) => (asks ? 'See what ' + person.name + ' needs' : 'Talk to ' + person.name)
  /** The one button: go to what was chosen, or use what is ahead. */
  function act() {
    const to = choice
    if (!to) return use(aim())
    if (to.button) {
      pressButton(to.button)
      choice = list.open ? undefined : { ...to, title: buttonTitle(to.button) }
      return
    }
    choice = undefined
    if (to.person && !find(to.person.id)) return hud.say(to.person.name + ' has left.')
    if (to.near) return talk(to.person.id)
    moments.stand()
    if (!walkTo([to.spot.x, to.spot.z], { then: to.person, at: to.at })) hud.say('There’s no way through from here.', 2.5)
    office.invalidate()
  }
  /** In a seat you can look around. Any step, or anyone who needs the place, gets you up. */
  function sitStill(dt, mode) {
    const wish = mode === 'walking' ? intent() : { forward: 0, side: 0, turn: 0, tilt: 0 }
    const spun = spin(wish, dt)
    const seat = engine.seats().find((s) => s.id === moments.seat)
    const visitorHere = seat && taken(seat)
    if (visitorHere && moments.stand()) hud.say('You got up to make room.', 3)
    if (wish.forward || wish.side || route) moments.stand()
    const eyes = moments.eyes()
    if (eyes) Object.assign(visitor, eyes)
    visitor.vx = visitor.vz = 0
    looking = true
    return spun || !!wish.forward || !!wish.side || !moments.resting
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
  /** Say what changed: where this is, and who has started waiting. */
  function tell(floors, others) {
    const needs = others.length === 1 ? others[0].name + ' needs you' : others.length ? others.length + ' people need you' : ''
    const news = [
      toldLevel !== office.building() + level && 'You’re in ' + floors[level] + (office.building() && ', headquarters') + (floors.length > 1 ? ', floor ' + (level + 1) + ' of ' + floors.length : ''),
      needs !== toldNeeds && needs,
      toldLevel === undefined && !input.touch && key('KeyG') + ' lists people and places. Tab turns to the next thing. ' + key('Escape') + ' pauses',
    ].filter(Boolean)
    if (news.length) hud.tell(news.join('. ') + '.')
    toldLevel = office.building() + level
    toldNeeds = needs
  }
  /** What the panel in the car shows. It's lit even for someone walking by. */
  function carPanel(pose) {
    const calls = office.waiting()
    const at = pose ? Math.round(pose.level) : level
    return {
      level: at, goal: journey ? journey.to : call.goal, pressed, aim: choice?.button ?? ahead?.button,
      ...callers(office.people().filter((p) => !p.away && calls.includes(p.id)), at),
    }
  }
  function display() {
    hud.held(input.touch && !pad.using, wants().stick, pad.using)
    const people = office.people()
    const calls = office.waiting()
    const waiting = calls.flatMap((id) => {
      const p = people.find((row) => row.id === id)
      const head = p && !p.away && p.level === level ? headOf(p.index) : undefined
      return p ? [{ ...p, x: head?.[0], z: head?.[2] }] : []
    })
    const floors = office.floors()
    // The one you're already talking to doesn't need pointing out.
    const others = waiting.filter((p) => p.id !== office.selected())
    const only = others.length === 1 && others[0]
    const going = journey && journey.pose()
    if (going) hud.where(journey.to > journey.from ? 'Going up' : 'Going down', 'Floor ' + (Math.round(going.level) + 1) + ' of ' + floors.length + ' · to ' + (floors[journey.to] ?? 'the top'))
    else hud.where(floors[level], office.building() + (floors.length > 1 ? 'Floor ' + (level + 1) + ' of ' + floors.length + ' · ' : '') + office.clock())
    hud.needs(others.length, only && only.name + ' needs you' + (only.away ? ' · At your office' : only.level === level ? '' : ' · Floor ' + (only.level + 1)), key('KeyN'), office.linked())
    const caller = nextCaller(visitor, waiting.filter((p) => !p.away), level)
    let arrow
    if (caller) {
      const upstairs = caller.level !== level
      const [x, z] = upstairs ? engine.room.lift : [caller.x, caller.z]
      const half = Math.atan(Math.tan((angle() * Math.PI) / 360) * (canvas.clientWidth / canvas.clientHeight)) * 0.88
      const at = x === undefined ? undefined : edgeArrow(visitor, x, z, half)
      arrow = at && { ...at, title: upstairs ? 'Floor ' + (caller.level + 1) + ' · ' + caller.name : caller.name }
    }
    hud.arrow(journey ? undefined : arrow)
    hud.back(!journey && !!trail.from(here()))
    const by = pad.using ? 'Right stick' : input.drags ? 'Drag' : 'Mouse'
    if (journey) hud.keys([[input.touch ? 'Tap' : key('KeyE'), 'Skip the ride'], [by, 'Look']])
    tell(floors, others)
    if (session.mode !== 'walking') return hud.focus(journey && input.touch ? { title: 'Skip the ride' } : undefined)
    const now = performance.now()
    // The lift, the cat or a door can move while the visitor stands still, so
    // any new picture earns another look. A still room may not draw again by
    // itself, so ask for one more.
    const wait = looking ? 90 : 250
    clearTimeout(glance)
    if (now - looked > wait) {
      looked = now
      looking = false
      aim()
    } else glance = setTimeout(office.invalidate, wait + 5)
    const sip = moments.holding && moments.left && !ahead
    if (choice) hud.focus(choice, pad.using ? key('KeyE') : 'Enter')
    else hud.focus(moments.petting ? undefined : ahead ?? (sip && input.touch ? { title: 'Take a sip' } : undefined), key('KeyE'))
    if (input.touch && !pad.using) return hud.keys([['Drag', 'Look'], ['Tap', moments.seat ? 'Get up' : 'Walk there']])
    hud.keys([
      ...(sip ? [[key('KeyE'), 'Sip']] : []),
      [pad.using ? 'Left stick' : letters('KeyW', 'KeyA', 'KeyS', 'KeyD'), moments.seat ? 'Get up' : 'Walk'],
      [by, 'Look'],
      ...(waiting.length ? [[key('KeyN'), 'Who needs you']] : []),
      ...(trail.from(here()) ? [[key('KeyB'), 'Back']] : []),
      [key('KeyG'), 'Go to'],
      [key('Escape'), 'Pause'],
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
        ...bow(), fov: angle(), blend: ease(Math.max(0, blend)), hands: blend === 1 ? hands() : undefined, stride, car: carPanel(pose),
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
