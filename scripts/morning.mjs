// In-memory only. All identifiers, activity and usage in this tour are fictional.
export function morningOffice(now = Date.now()) {
  let serial = 1000
  const next = () => (++serial).toString(16).padStart(24, '0')
  const ago = (minutes) => now - minutes * 60000
  const sessions = new Map()
  const events = [],
    notes = []
  const worktrees = Array.from({ length: 3 }, (_, i) => ({
    id: next(),
    current: i === 0,
    label: i ? 'Worktree ' + i : 'Current',
  }))
  const sources = [0, 1, 1, 2, 2, 0]
  function fields(seat) {
    const i = sources[seat - 1]
    const tree = worktrees[i]
    return { seat, worktree: tree.id, worktreeLabel: tree.label, ticket: 'GARDEN-' + [12, 18, 25][i] }
  }
  function signal(seat, type, minutes) {
    if (!sessions.has(seat)) sessions.set(seat, next())
    const claude = seat % 2 === 1
    events.push({
      id: next(),
      session: sessions.get(seat),
      at: ago(minutes),
      ...fields(seat),
      host: seat === 5 ? 'copilot' : claude ? 'claude' : 'codex',
      ...(seat !== 5 && { model: claude ? 'claude-sonnet-4' : 'gpt-5' }),
      type,
      ...(type === 'waiting' && { request: 'permission' }),
    })
  }
  function note(seat, kind, text, minutes, to) {
    notes.push({ id: next(), at: ago(minutes), ...fields(seat), kind, text, ...(to && { to }) })
  }
  for (const seat of [1, 2, 3, 4, 5, 6]) signal(seat, 'start', 130 - seat)
  signal(2, 'read', 90)
  signal(3, 'test', 80)
  signal(1, 'plan', 60)
  signal(4, 'waiting', 34)
  signal(2, 'write', 3)
  signal(3, 'read', 2)
  signal(5, 'test', 1.5)
  signal(6, 'waiting', 1)
  signal(1, 'plan', 0.5)
  note(2, 'request', 'Could you check the calendar with just a keyboard?', 73, 3)
  note(3, 'reply', 'The focus now follows the date, even across month boundaries.', 48, 2)
  note(3, 'ready', 'Ready for an independent review.', 30)
  note(5, 'blocked', 'Waiting for access to the preview.', 16)
  const metrics = {
    [sessions.get(1)]: { at: ago(0.5), contextLeft: 72, used: 34, windowHours: 5, resetsAt: now + 7200000 },
  }
  return {
    worktrees,
    events,
    notes,
    metrics,
    desktop: {
      threads: [6, 2, 4].map((seat) => ({
        session: sessions.get(seat),
        model: 'gpt-5',
        at: events.findLast((e) => e.seat === seat).at,
        worktree: fields(seat).worktree,
        worktreeLabel: fields(seat).worktreeLabel,
      })),
      usage: { at: ago(0.5), used: 23, windowMinutes: 10080, resetsAt: now + 172800000 },
    },
    awaySince: ago(14 * 60),
    simulation: {
      index: -1,
      total: 1,
      text: 'One approval is waiting upstairs. Visit Finn or take a two-part standup.',
      action: 'Start guided tour',
    },
  }
}
