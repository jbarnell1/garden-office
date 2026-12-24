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
 *   owns: () => 'walk'|'card'|'panel'|undefined,
 *   press: (code: string, event: KeyboardEvent) => void,
 *   look: (dx: number, dy: number) => void,
 *   tap: (at?: {x: number, y: number}) => void,
 *   released: () => void, away: () => void, changed: () => void
 * }} ports
 */
export function walkInput({ stage, canvas, owns, press, look, tap, released, away, changed }) {
  const held = new Set()
  let drag,
    refused = !canvas.requestPointerLock,
    letGo = -Infinity,
    expected = false
  const locked = () => document.pointerLockElement === canvas
  const on = (name) => [...held].some((code) => directions[code] === name)
  function capture() {
    if (refused || locked()) return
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
    held.clear()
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
    held.clear()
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
      const state = owns()
      if (!state) return
      // A key that was already down can't act on whatever has just opened.
      if (held.has(e.code)) return swallow(e)
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      if (state === 'panel') return
      const button = e.target.closest?.('button,a,input')
      if (writes(e.target) || e.key === 'Tab' || /^F\d+$/.test(e.key)) return
      if (button && ['Enter', ' '].includes(e.key)) return
      if (state === 'walk') held.add(e.code)
      swallow(e)
      if (e.repeat) return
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
      if (!drag.moved && Math.hypot(dx, dy) < 4) return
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
      const done = drag
      drag = undefined
      if (!done || done.moved || owns() !== 'walk') return
      if (!refused) return capture()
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
    clear: () => held.clear(),
    get locked() {
      return locked()
    },
    /** The pointer can't be captured here, so dragging looks around. */
    get drags() {
      return refused
    },
    intent: () => ({
      forward: +on('forward') - +on('back'),
      side: +on('right') - +on('left'),
      turn: +on('turnLeft') - +on('turnRight'),
      fast: on('fast'),
    }),
  }
}
