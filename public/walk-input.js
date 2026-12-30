// Keys and pointer for a visit on foot. Physical key positions, so the same
// fingers walk on every keyboard layout. Nothing here knows about the office.
const directions = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
  ShiftLeft: 'fast', ShiftRight: 'fast',
}
const writes = (el) =>
  el?.isContentEditable || el?.matches?.('input,textarea,select,[role=textbox],[role=combobox],[role=slider]')

/**
 * @param {{
 *   stage: HTMLElement, canvas: HTMLElement,
 *   owns: () => 'walk'|'card'|'panel'|undefined, keep: () => boolean,
 *   press: (code: string, event: KeyboardEvent) => void,
 *   look: (dx: number, dy: number) => void,
 *   tap: (at?: {x: number, y: number}) => void,
 *   released: () => void, away: () => void, changed: () => void
 * }} ports
 */
export function walkInput({ stage, canvas, owns, keep, press, look, tap, released, away, changed }) {
  const held = new Set()
  // One press to set off and another to stop, for hands that can't hold a key.
  const kept = new Set()
  const opposite = { forward: 'back', back: 'forward', left: 'right', right: 'left' }
  let drag,
    refused = !canvas.requestPointerLock,
    letGo = -Infinity,
    expected = false,
    touch = !matchMedia('(any-pointer: fine)').matches && navigator.maxTouchPoints > 0
  const locked = () => document.pointerLockElement === canvas
  const on = (name) => kept.has(name) || (!(keep() && opposite[name]) && [...held].some((code) => directions[code] === name))
  function toggle(name) {
    if (!keep() || !opposite[name]) return
    kept.delete(opposite[name])
    if (!kept.delete(name)) kept.add(name)
  }
  function clear() {
    held.clear()
    kept.clear()
  }
  function capture() {
    if (refused || touch || locked()) return
    const failed = () => {
      // Browsers wait a moment after Esc. Any other refusal is final, and
      // dragging takes over.
      if (performance.now() - letGo > 1600) refused = true
      changed()
    }
    try {
      canvas.requestPointerLock()?.catch?.(failed)
    } catch {
      failed()
    }
  }
  function release() {
    clear()
    drag = undefined
    if (!locked()) return
    expected = true
    document.exitPointerLock()
  }
  document.addEventListener('pointerlockchange', () => {
    if (!locked() && !expected && owns()) {
      letGo = performance.now()
      released()
    }
    expected = false
    changed()
  })
  document.addEventListener('pointerlockerror', () => {
    if (performance.now() - letGo > 1600) refused = true
    changed()
  })
  window.addEventListener('blur', () => {
    clear()
    drag = undefined
    if (owns()) away()
  })
  const swallow = (e) => {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.target.closest?.('#terminal-drawer')) return
      const state = owns()
      if (!state) return
      // A key that was already down can't act on whatever has just opened.
      if (held.has(e.code)) return swallow(e)
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      if (state === 'panel') return
      const button = e.target.closest?.('button,a,input')
      // Esc still leaves the card from its slider. Tab belongs to the card there.
      if (writes(e.target) && e.key !== 'Escape') return
      if ((e.key === 'Tab' && state === 'card') || /^F\d+$/.test(e.key)) return
      if (button && ['Enter', ' '].includes(e.key)) return
      if (state === 'walk') held.add(e.code)
      swallow(e)
      if (e.repeat) return
      if (state === 'walk') toggle(directions[e.code])
      if (state === 'card' || !directions[e.code]) press(e.code, e)
      changed()
    },
    true,
  )
  window.addEventListener(
    'keyup',
    (e) => {
      if (!held.delete(e.code)) return
      if (owns()) swallow(e)
      changed()
    },
    true,
  )
  const mine = (e) => owns() && e.target === canvas
  stage.addEventListener(
    'pointerdown',
    (e) => {
      if (!mine(e)) return
      e.stopPropagation()
      if (owns() !== 'walk' || e.button !== 0) return
      if (locked()) return tap()
      // A second finger is a slip, not another drag.
      if (drag) return
      if (touch !== (e.pointerType === 'touch')) {
        touch = !touch
        changed()
      }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
      canvas.setPointerCapture(e.pointerId)
      canvas.focus({ preventScroll: true })
    },
    true,
  )
  stage.addEventListener(
    'pointermove',
    (e) => {
      if (!mine(e)) return
      e.stopPropagation()
      if (owns() !== 'walk') return
      if (locked()) {
        // Some mice report one huge jump when the pointer is captured.
        if (Math.abs(e.movementX) < 260 && Math.abs(e.movementY) < 260) look(e.movementX, e.movementY)
        return
      }
      if (!drag || drag.id !== e.pointerId) return
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) < (touch ? 10 : 4)) return
      Object.assign(drag, { x: e.clientX, y: e.clientY, moved: true })
      // Dragging takes hold of the room, as it does from above.
      look(-dx * 1.7, -dy * 1.7)
    },
    true,
  )
  stage.addEventListener(
    'pointerup',
    (e) => {
      if (!mine(e)) return
      e.stopPropagation()
      if (!drag || drag.id !== e.pointerId) return
      const done = drag
      drag = undefined
      if (done.moved || owns() !== 'walk') return
      if (!refused && !touch) return capture()
      const box = canvas.getBoundingClientRect()
      tap({ x: e.clientX - box.left, y: e.clientY - box.top })
    },
    true,
  )
  stage.addEventListener('pointercancel', () => (drag = undefined), true)
  for (const type of ['wheel', 'contextmenu'])
    stage.addEventListener(
      type,
      (e) => {
        if (!mine(e)) return
        e.preventDefault()
        e.stopPropagation()
      },
      { capture: true, passive: false },
    )
  // The letter printed on this keyboard, where the browser can say.
  let printed
  navigator.keyboard?.getLayoutMap?.().then((map) => (printed = map)).catch(() => {})
  return {
    capture,
    label: (code) => (printed?.get(code) ?? code.replace('Key', '')).toUpperCase(),
    release,
    clear,
    get locked() {
      return locked()
    },
    /** The pointer can't be captured here, so dragging looks around. */
    get drags() {
      return refused || touch
    },
    /** Fingers, so what is in reach has to be something to press. */
    get touch() {
      return touch
    },
    intent: () => ({
      forward: +on('forward') - +on('back'),
      side: +on('right') - +on('left'),
      turn: +on('turnLeft') - +on('turnRight'),
      fast: on('fast'),
    }),
  }
}
