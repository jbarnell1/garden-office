// Walking captures the pointer. Even a hidden browser can then hold the real
// mouse of whoever is using this computer, so checks only pretend to.
// The page sees the same events, and the browser's own capture is never called.
export const pretendPointer = (page) =>
  page.addInitScript(() => {
    let held = null
    const change = () => document.dispatchEvent(new Event('pointerlockchange'))
    Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held })
    Element.prototype.requestPointerLock = async function () {
      held = this
      queueMicrotask(change)
    }
    Document.prototype.exitPointerLock = () => {
      if (!held) return
      held = null
      queueMicrotask(change)
    }
  })
