import { setTimeout as pause } from 'node:timers/promises'

// Notice an updated provider and move the people who are resting onto it, one
// at a time, in place. Nobody is moved while they work, wait for an answer or
// have something running in the background, or when that can't be known.
export function providerRefresh({ people, find, move, everyMs = 60000, now = Date.now }) {
  // An installer can be halfway through. A version counts once it is seen twice.
  const seen = new Map()
  // A version that wouldn't start waits until somebody gets it to work.
  const refused = new Map()
  let running, stopped = false
  async function look() {
    const waiting = people()
    const found = new Map()
    for (const c of waiting) {
      if (stopped) return
      const place = c.provider + '\n' + c.tree
      if (!found.has(place)) found.set(place, await find(c).catch(() => undefined))
      const exe = found.get(place)
      if (!exe || exe.stamp === c.stamp || refused.get(c.provider) === exe.stamp) continue
      const settled = seen.get(place) === exe.stamp
      seen.set(place, exe.stamp)
      if (!settled || now() - c.at < everyMs) continue
      // Only a clear answer counts.
      const occupied = await Promise.race([
        Promise.resolve(c.handle?.occupied?.()).catch(() => undefined),
        pause(4000, undefined, { ref: false }),
      ])
      if (stopped || occupied !== false || !people().includes(c)) continue
      if (!(await move(c, exe))) refused.set(c.provider, exe.stamp)
    }
  }
  const check = () =>
    (running ??= look()
      .catch(() => {})
      .finally(() => (running = undefined)))
  const timer = setInterval(check, everyMs)
  timer.unref?.()
  return {
    check,
    works(c) {
      if (refused.get(c.provider) === c.stamp) refused.delete(c.provider)
    },
    stop() {
      stopped = true
      clearInterval(timer)
    },
  }
}
