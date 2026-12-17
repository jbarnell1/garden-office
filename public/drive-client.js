import { request } from './api.js'
import { withClaude } from './claude.js'

export const boardPrompt =
  'Please check in at the planning board. Summarize progress, the next step and any decision you need from me. Do not change files for this check-in.'

const problems = {
  disabled: 'Invitations are off. Enable them in Connect a host.',
  missing: 'Claude Code was not found. Check the executable on your PATH.',
  unsupported: 'Use a supported Claude Code CLI and choose a Git checkout for a new worktree.',
  changed: 'The checkout or session changed. Return to Claude Code.',
  copy: 'Claude reported a copy. Check the session in Claude before doing anything else.',
  unverified: 'Could not verify ownership. Check Claude before trying again.',
  expired: 'This preview expired or changed. Review the command again.',
  blocked: 'Please respond to the prompt in Claude Code.',
  busy: 'Still busy. Check the host before trying again.',
  cancelled: 'Request cancelled. Check Claude for any work already in progress.',
  invalid: 'Use one line of plain text without commands or control characters.',
  unavailable: 'No confirmation from Claude. Check the host before trying again.',
}
export const driveProblem = (status) =>
  Object.hasOwn(problems, status) ? problems[status] : problems.unavailable

export async function driveRequest(body, signal) {
  try {
    const response = await request('api/drive', {
      method: 'POST',
      cache: 'no-store',
      signal,
      headers: { 'Content-Type': 'application/json', 'X-Garden': 'drive' },
      body: JSON.stringify(body),
    })
    if (response.ok) return await response.json()
    if (response.status === 400) return { status: 'invalid' }
  } catch {}
  return { status: signal?.aborted ? 'cancelled' : 'unavailable' }
}

// Only owned session metadata enters the existing roster. Captions, launch
// arguments, and the host's command for attaching never enter the activity log.
export function driveClient(refresh, send = driveRequest, now = Date.now) {
  const seats = new Map()
  const departures = new Map()
  let invites = false,
    enabled = false,
    entries = new Map(),
    revision = 0,
    readAt = -Infinity,
    running = false
  const get = (id) => (enabled ? entries.get(id) : undefined)
  function replace(rows) {
    const next = new Map()
    for (const row of rows) {
      const old = entries.get(row.session)
      const same = old && old.type === row.type && old.tree === row.tree
      next.set(row.session, { ...row, at: same && now() - old.at < 90000 ? old.at : now() })
    }
    const changed = JSON.stringify([...entries]) !== JSON.stringify([...next])
    entries = next
    return changed
  }
  // Never let an older status request resurrect a stopped session, or
  // lose a just-confirmed arrival. Poll metadata independently of hooks.
  async function sync(body, signal) {
    const current = ++revision
    running = true
    const result = await send(body, signal)
    if (current !== revision) return { status: 'changed' }
    running = false
    readAt = now()
    if (['connect', 'release'].includes(body.action) && result.status !== 'ok') return result
    const before = invites
    if (result.status === 'ok') {
      invites = result.enabled === true
      enabled = invites || result.sessions.length > 0
      if (!enabled) {
        seats.clear()
        departures.clear()
      }
      const changed = replace(enabled ? result.sessions : [])
      if (changed || before !== invites) refresh()
    } else if (enabled && replace([...entries.values()].map((row) => ({ ...row, type: 'unavailable' }))))
      refresh()
    return result
  }
  function accept(action, result, seat) {
    if (!enabled || result.status !== 'ok' || !result.session) return
    revision++
    running = false
    const id = result.session
    if (action === 'stop') {
      departures.set(id, now())
      seats.delete(id)
      entries.delete(id)
    } else {
      if (action === 'start' && seat) seats.set(id, seat)
      entries.set(id, { ...result, at: now() })
    }
    readAt = -Infinity
    refresh()
  }
  function merge(history, trees) {
    if (!enabled) return history
    let visible = history
    for (const [session, row] of entries) {
      if (!['working', 'idle', 'waiting'].includes(row.type)) continue
      const source = trees.find((t) => t.id === row.tree && !t.missing)
      if (!source && (row.tree !== null || trees.length)) continue
      const item = { session, type: row.type, kind: 'background' }
      // A sustained idle session keeps its desk until explicitly sent home.
      visible = withClaude(visible, { at: row.at, tree: row.tree, rows: [item] }, trees, row.at)
    }
    for (const [session, at] of departures) {
      if (now() - at > 12 * 3600e3) {
        departures.delete(session)
        continue
      }
      const prior = visible.findLast((e) => !e.agent && e.session === session)
      if (prior && prior.at <= at && prior.type !== 'end')
        visible = [...visible, { ...prior, id: session, at, type: 'end' }]
    }
    return visible === history ? history : visible.sort((a, b) => a.at - b.at)
  }
  function mark(rows) {
    for (const p of rows) {
      const owner = get(p.id)
      if (!owner) continue
      p.invited = true
      if (owner.isolated) {
        p.worktreeLabel = 'Claude worktree'
        delete p.ticket
      }
      if (owner.name) p.name = owner.name
      if (seats.has(p.id)) p.invitedDesk = seats.get(p.id)
    }
  }
  return {
    connect: (session, tree, signal) => sync({ action: 'connect', session, tree }, signal),
    release: (session) => sync({ action: 'release', session }),
    get enabled() {
      return invites
    },
    get active() {
      return enabled
    },
    get,
    merge,
    mark,
    accept,
    send,
    tick(force = false) {
      if (!running && (force || readAt === -Infinity || (enabled && now() - readAt >= 10000)))
        return sync({ action: 'status' })
    },
    enable: (value) => sync({ action: 'enable', enabled: value }),
  }
}
