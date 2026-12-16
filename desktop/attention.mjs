import { isOpaque } from '../observer/events.mjs'

// Bound the stream to the viewer's retention limit. Names, prompts, paths,
// command lines and provider-specific fields are never part of this contract.
function requests(rows) {
  if (!Array.isArray(rows) || rows.length > 600) return
  const byPerson = new Map()
  for (const row of rows) {
    if (!isOpaque(row?.id) || !isOpaque(row.personId) || Object.keys(row).length !== 2) return
    const { id, personId } = row
    if (!byPerson.has(personId)) byPerson.set(personId, { id, personId })
  }
  return byPerson
}

const maxAge = 90000

// A watcher belongs to one document in one project. Disposing it retires
// both the OS notification and its callback, even if the OS delays a click.
export function watchRequests({ changed, open, canNotify, notify, now = Date.now }) {
  let pending, timer, notice
  let seen = -Infinity
  let lastAlert = -Infinity
  function current(row) {
    const age = now() - seen
    return row && age >= 0 && age < maxAge && pending?.get(row.personId)?.id === row.id
  }

  function cancel() {
    const old = notice
    notice = undefined
    old?.close?.()
  }

  function reset() {
    clearTimeout(timer)
    cancel()
    if (!pending) return
    pending = undefined
    changed()
  }

  function visit(row) {
    if (!current(row)) return false
    cancel()
    open({ ...row })
    return true
  }

  function update(rows, muted) {
    const next = requests(rows)
    if (!next || typeof muted !== 'boolean') {
      reset()
      return false
    }
    const time = now()
    if (time - seen >= maxAge || time < seen) reset()
    const before = pending
    seen = time
    pending = next
    clearTimeout(timer)
    timer = setTimeout(reset, maxAge)
    timer.unref()
    if (before?.size !== next.size) changed()
    if (muted || !current(notice?.row)) cancel()
    // The first connected poll establishes a baseline, including after
    // reconnecting. A host can emit several event IDs for a single wait.
    if (!before || muted || time - lastAlert < 15000 || !canNotify()) return true
    const row = [...next.values()].find((item) => !before.has(item.personId))
    if (!row) return true
    cancel()
    lastAlert = time
    const token = { row }
    notice = token
    token.close = notify(() => {
      if (notice === token) visit(row)
    })
    return true
  }

  return {
    get count() {
      return pending?.size ?? 0
    },
    get connected() {
      return !!pending
    },
    first: () => visit(pending?.values().next().value),
    update,
    cancel,
    reset,
  }
}
