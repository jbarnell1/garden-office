import { morningOffice } from './morning.mjs'
import { walkthrough } from './walkthrough.mjs'

const morningCounts = [
  { staged: 3, both: 1, unstaged: 2, untracked: 1, conflicts: 0 },
  { staged: 2, both: 0, unstaged: 1, untracked: 0, conflicts: 0 },
  { staged: 0, both: 0, unstaged: 0, untracked: 0, conflicts: 0 },
]
const morningOverlap = (i, j) => (i < 2 && j < 2 && i !== j ? 2 : 0)

// Reuse the three example checkouts and the same pairwise comparison as
// Morning. The replay has no inherited approvals, usage, notes or accounts.
function insideOffice(now = Date.now()) {
  const { worktrees } = morningOffice(now)
  const events = worktrees.map(({ id, label }, i) => ({
    id: (3000 + i).toString(16).padStart(24, '0'),
    session: (4000 + i).toString(16).padStart(24, '0'),
    seat: i + 1,
    at: now - (3 - i) * 1000,
    worktree: id,
    worktreeLabel: label,
    ticket: 'GARDEN-' + [12, 18, 25][i],
    host: ['claude', 'codex', 'copilot'][i],
    type: ['read', 'plan', 'test'][i],
  }))
  return {
    worktrees,
    events,
    notes: [],
    simulation: {
      index: -2,
      total: 3,
      text: 'Three fictional desks trace a change from the first question to the review.',
      action: 'Replay the story',
    },
  }
}

// No server, storage, hook installer or credentials. Each tab gets its own story.
export async function createDemo(planFor, guided = false, preview = false, inside = false) {
  let morning = inside ? insideOffice() : preview ? morningOffice() : null
  let events = [],
    notes = [],
    reviewed = { ids: [], at: 0 },
    studio = inside ? { roles: ['intake', 'planning', 'review'] } : {},
    serial = 0
  const id = () => (++serial).toString(16).padStart(24, '0')
  const actor = (host, seat, model) => {
    const session = id()
    const children = new Map()
    return (name, tool, child) => {
      if (child && !children.has(child)) children.set(child, id())
      const agent = children.get(child)
      const type =
        {
          SessionStart: 'start',
          SubagentStart: 'start',
          SubagentStop: 'end',
          SessionEnd: 'end',
          PermissionRequest: 'waiting',
          Stop: 'idle',
        }[name] ??
        { Read: 'read', TodoWrite: 'plan', apply_patch: 'write', run_tests: 'test', RunTests: 'test' }[tool]
      if (!type) throw Error('Unknown demo step')
      events.push({
        id: id(),
        at: Date.now(),
        host,
        model,
        session,
        ticket: 'GARDEN-12',
        worktree: 'example-feature',
        worktreeLabel: 'Worktree 1',
        type,
        ...(agent ? { agent, parent: session } : { seat }),
        ...(type === 'waiting' ? { request: 'permission' } : {}),
      })
    }
  }
  const note = (kind, seat, to, text, result) => {
    const entry = {
      kind,
      seat,
      to,
      text,
      ...(result && { result }),
      id: id(),
      at: Date.now(),
      worktree: 'example-feature',
      worktreeLabel: 'Worktree 1',
      ticket: 'GARDEN-12',
    }
    notes = [...notes, entry].slice(-120)
    return entry
  }
  const story = await walkthrough({
    lead: actor('claude', 1, 'claude-sonnet-4'),
    coder: actor('codex', 6, 'gpt-5'),
    note,
    reset: () => {
      events = []
      notes = []
      reviewed = { ids: [], at: 0 }
    },
  })
  return async (path, options = {}) => {
    const [route, query] = path.split('?')
    const params = new URLSearchParams(query)
    const body = options.body ? JSON.parse(options.body) : null
    const json = (value, status = 200) =>
      new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
    switch (route) {
      case 'api/project':
        return json({
          id: inside ? 'garden-inside-demo' : 'canopy-public-demo',
          name: inside ? 'Behind the build' : 'Canopy',
          explicit: inside || guided,
          simulation: true,
          hosted: true,
          morning: !inside && !!morning,
          ...(inside && { inside: true, git: true }),
        })
      case 'api/preferences':
        return json({ studio, minute: 955, season: 'Spring' })
      case 'api/studio':
        studio = body
        return json({ saved: true })
      case 'api/activity':
        if (morning) return json({ ...morning, reviewed })
        return json({ events, notes, reviewed, simulation: story.status() })
      case 'api/chat-label': {
        if (!morning?.desktop || options.method !== 'POST') return json({}, 404)
        const { desktop } = morning
        if (body?.clear === true) {
          for (const chat of desktop.threads) delete chat.label
        } else {
          const chat = desktop.threads.find((t) => t.session === body?.key)
          if (!chat || typeof body.label !== 'string' || body.label.length > 32) return json({}, 400)
          chat.label = body.label.trim()
        }
        desktop.hasLabels = desktop.threads.some((t) => t.label)
        return json(desktop)
      }
      case 'api/events':
        return json([])
      case 'api/pull': {
        if (!morning || options.method !== 'POST') return json({}, 404)
        const i = morning.worktrees.findIndex((t) => t.id === body?.tree)
        if (i < 0) return json({}, 400)
        const number = [42, 48, 51][i]
        if (!body.number) return json({ status: 'ready', repo: 'canopy/calendar', scope: body.tree, number })
        if (body.scope !== body.tree) return json({}, 400)
        const example = [
          { state: 'OPEN', review: 'REVIEW_REQUIRED', checks: { passed: 6, pending: 1 } },
          { state: 'OPEN', review: 'APPROVED', checks: { passed: 8 } },
          { state: 'DRAFT', review: null, checks: { passed: 4, failed: 1, skipped: 2 } },
        ][i]
        return json(
          body.number === number
            ? { status: 'matched', ...example, at: Date.now(), number }
            : { status: 'different', number: body.number, at: Date.now() },
        )
      }
      case 'api/worktree-overview': {
        if (!morning || options.method !== 'POST') return json({}, 404)
        if (body?.tracking === true && Object.keys(body).length === 1) {
          const at = Date.now()
          return json({
            at,
            rows: morning.worktrees.map(({ id: tree }, i) => ({
              tree,
              status: 'ready',
              behind: i === 1 ? 2 : 0,
              fetchedAt: at - 35 * 60000,
            })),
          })
        }
        if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length)
          return json({}, 400)
        const rows = morning.worktrees.map(({ id: tree }, i) => {
          const matches = morning.worktrees
            .map((other, j) => ({ tree: other.id, count: morningOverlap(i, j) }))
            .filter((other) => other.count)
          return { tree, status: 'ready', counts: morningCounts[i], shared: matches[0]?.count || 0, matches }
        })
        return json({ rows, at: Date.now() })
      }
      case 'api/changes': {
        if (!morning) return json({}, 404)
        const index = (id) => morning.worktrees.findIndex((t) => t.id === id)
        const i = index(body?.tree)
        const j = index(body?.compare)
        if (i === -1 || (body.compare && (j === -1 || i === j))) return json({}, 400)
        return json({
          counts: morningCounts[i],
          at: Date.now(),
          ...(body.compare && { overlap: morningOverlap(i, j) }),
        })
      }
      case 'api/return':
        return json({ sessions: [] })
      case 'api/advance':
        if (inside) return json({}, 404)
        if (params.get('from') === 'morning') {
          morning = morningOffice()
          reviewed = { ids: [], at: 0 }
          return json(morning.simulation)
        }
        if (morning && params.get('from') === '-1') {
          morning = null
          reviewed = { ids: [], at: 0 }
          return json(story.status())
        }
        if (params.get('from') !== String(story.status().index)) return json({}, 409)
        await story.advance()
        return json(story.status())
      case 'api/plan':
        return json(await planFor(params.get('size') || 'auto'))
      case 'api/review':
        reviewed = { ids: [...new Set([...reviewed.ids, ...body])], at: Date.now() }
        return json(reviewed)
      case 'api/handled': {
        const open = (morning?.events ?? events).filter((e) => body.includes(e.id) && e.type === 'waiting')
        for (const event of open) event.handled = true
        return json({ settled: open.length })
      }
      case 'api/updates':
        return json(note(body.kind, body.seat, body.to, body.text))
      default:
        return json({}, 404)
    }
  }
}
