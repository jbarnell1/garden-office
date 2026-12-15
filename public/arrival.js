// Fix the return window at the instant the office becomes visible. An idle
// hour in the foreground must not turn a two-second tab switch into a tour.
export const minimumAbsence = 5 * 60_000
export function returnWindow(left, returnedAt = Date.now()) {
  const duration = returnedAt - left
  if (!Number.isFinite(left) || left <= 0 || duration < 0) return { returnedAt, morning: false }
  // An observed short absence takes precedence over older review history.
  if (duration < minimumAbsence) return { returnedAt, morning: false, quickReturn: true }
  return { awaySince: left, returnedAt, morning: duration >= 12 * 3600_000 }
}

export function watchAbsence(key, active, receive) {
  let left
  const away = () => {
    if (!active() || left) return
    left = Date.now()
    try {
      localStorage.setItem(key, String(left))
    } catch {}
  }
  const returned = () => {
    if (document.hidden) return
    const switched = !!left
    if (!left)
      try {
        left = Number(localStorage.getItem(key))
      } catch {}
    if (!left) return
    const visit = returnWindow(left)
    left = undefined
    try {
      localStorage.removeItem(key)
    } catch {}
    receive(visit, switched)
  }
  window.addEventListener('pagehide', away)
  window.addEventListener('pageshow', returned)
  document.addEventListener('visibilitychange', () => (document.hidden ? away() : returned()))
  returned()
}
