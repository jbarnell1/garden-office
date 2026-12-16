import { quietHours } from './chimes.js'

// No host names, directory paths, text or URLs cross this boundary. The native
// process is given a short-lived route, not a command or a physical desk.
const opaque = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id)
export function attentionRoutes({ local, project, disconnected, story }) {
  if (!local || !project?.explicit || project.hosted || project.simulation || disconnected || !story)
    return null
  return story.needs
    .filter((row) => !row.stale && opaque(row.id) && opaque(row.personId))
    .map(({ id, personId }) => ({ id, personId }))
}

export function createCompanion({ native, snapshot, change, refresh, visit, busy }) {
  let active = false
  let prior = false
  let generation = 0
  function sync(next) {
    if (next === active) return
    if (next && busy()) {
      // Never close an editor or discard a draft to enter a small window.
      set(false)
      return
    }
    active = next
    if (active) prior = snapshot().quiet
    change(active || prior)
  }

  async function set(next) {
    if (!native?.setCompanion) return
    try {
      await native.setCompanion(next)
    } catch {
      // The project window may have been replaced while awaiting its bounds.
    }
  }

  function leave() {
    if (!active) return
    prior = false
    active = false
    set(false)
  }

  function send(rows, muted) {
    try {
      native.attention(rows, muted)?.catch?.(() => {})
    } catch {
      // Menu updates must never interrupt the activity feed.
    }
  }

  function reset() {
    generation++
    if (native?.attention) send(null, true)
  }

  function publish() {
    if (!native?.attention) return
    const state = snapshot()
    const rows = attentionRoutes(state)
    send(rows, !rows || quietHours(state.options))
  }

  async function open(detail) {
    const { id, personId } = detail ?? {}
    if (!opaque(id) || !opaque(personId) || busy()) return
    const matches = () => attentionRoutes(snapshot())?.some((r) => r.id === id && r.personId === personId)
    if (!matches()) return
    const ticket = ++generation
    await refresh()
    if (ticket === generation && !busy() && matches()) visit(personId)
  }

  function bind(target, root) {
    if (!native?.setCompanion) return
    const apply = () => sync(root.dataset.companion === 'true')
    target.addEventListener('garden-companion-change', apply)
    target.addEventListener('garden-request', (e) => open(e.detail))
    apply()
  }

  return { bind, set, leave, reset, publish, open, sync }
}
