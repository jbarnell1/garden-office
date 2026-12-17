import { dist } from './blocking.js'

const angles = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }

/**
 * All motion goes to the camera that owns the frame at event time. A gesture
 * can switch to the building midway through a pinch. Furniture editing uses
 * the room camera even if the viewer entered the editor from the building.
 * @typedef {{ orbit: (dx:number, dy:number) => void, pan: (dx:number, dy:number) => void,
 *             zoomBy: (factor:number) => void, pick: (x:number,y:number) => unknown }} Camera
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   engine: Camera & { building: Camera, reset: () => void, followActor: (index: number) => void },
 *   options: { motion: boolean, keys: boolean },
 *   editing: () => boolean, overview: () => boolean,
 *   showBuilding: () => void, invalidate: () => void
 * }} ports
 */
export function cameraController({ canvas, engine, options, editing, overview, showBuilding, invalidate }) {
  const $ = (selector) => document.querySelector(selector)
  const target = () => (overview() && !editing() ? engine.building : engine)
  let person = -1,
    byWindow = false,
    director = false
  const roomDescription = canvas.getAttribute('aria-label')
  function windowView(enabled) {
    byWindow = enabled
    const invite = enabled && options.motion && options.keys
    canvas.setAttribute(
      'aria-label',
      enabled
        ? 'Window seat. ' +
            (invite ? 'Press Enter to invite Marmalade. ' : '') +
            'Escape returns to the room.'
        : roomDescription,
    )
  }
  function direct(enabled) {
    if (byWindow) windowView(false)
    director = enabled
    $('button[data-act=director]').setAttribute('aria-pressed', String(enabled))
    invalidate()
  }
  function follow(who) {
    direct(false)
    person = who
    if (who < 0) engine.reset()
    else engine.followActor(who)
    document
      .querySelectorAll('[data-person]')
      .forEach((b) => b.classList.toggle('on', +b.dataset.person === who))
    invalidate()
  }
  function zoom(factor) {
    if (!editing() && !overview() && factor < 1 && $('#percent').textContent === '75%') showBuilding()
    else target().zoomBy(factor)
  }

  function toggleWindow() {
    const enter = !byWindow
    direct(false)
    if (enter) windowView(true)
    canvas.focus({ preventScroll: true })
  }
  function manual() {
    if (!editing()) direct(false)
  }
  const pick = (x, y) => target().pick(x, y)
  return {
    get person() {
      return person
    },
    get byWindow() {
      return byWindow
    },
    get director() {
      return director
    },
    follow,
    direct,
    zoom,
    pick,
    toggleWindow,
    refreshHints() {
      if (byWindow) windowView(true)
    },
    bind({ modal, inviteCat, select }) {
      bindCameraInput(canvas, {
        target,
        manual,
        zoom,
        invalidate,
        blocked: () => modal.open && !editing(),
        invite() {
          if (!byWindow || !options.motion || !options.keys) return false
          inviteCat()
          return true
        },
        tap(x, y, touch) {
          select(pick(x, y), touch)
        },
      })
    },
  }
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   target: () => Pick<Camera, 'orbit' | 'pan'>,
 *   manual: () => void, zoom: (factor:number) => void, invalidate: () => void,
 *   blocked: () => boolean, invite: () => boolean, tap: (x:number,y:number,touch:boolean) => void
 * }} controls
 */
export function bindCameraInput(canvas, { target, manual, zoom, invalidate, blocked, invite, tap }) {
  const pointers = new Map()
  let moved = false
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    moved = pointers.size > 1
  }
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const q = [e.clientX, e.clientY]
    if (!moved && dist(p, q) < 3) return
    manual()
    moved = true
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((v) => v !== p)
      zoom(Math.max(1, dist(q, other)) / Math.max(1, dist(p, other)))
    } else (e.shiftKey ? target().pan : target().orbit)(q[0] - p[0], q[1] - p[1])
    pointers.set(e.pointerId, q)
    invalidate()
  }
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return
    if (moved || e.button !== 0) return
    const r = canvas.getBoundingClientRect()
    const x = e.clientX - r.left,
      y = e.clientY - r.top
    tap(x, y, e.pointerType === 'touch')
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      manual()
      zoom(Math.exp(-e.deltaY * 0.0014))
      invalidate()
    },
    { passive: false },
  )
  canvas.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || blocked()) return
    if (!e.repeat && !e.shiftKey && e.key === 'Enter' && invite()) {
      e.preventDefault()
      return
    }
    if (Object.hasOwn(angles, e.key)) target().orbit(...angles[e.key])
    else if (['=', '+', '-'].includes(e.key)) zoom(e.key === '-' ? 1 / 1.2 : 1.2)
    else return
    manual()
    e.preventDefault()
    invalidate()
  })
}
