import { request } from './api.js'

async function read(tree) {
  const res = await request('api/claude', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Garden': 'claude' },
    body: JSON.stringify({ tree }),
  })
  if (!res.ok) throw Error()
  return res.json()
}

// Observations are a separate, short-lived input to seating. Never append them
// to the hook log, infer tool use, or record a synthetic completion on exit.
export function withClaude(history, snapshot, trees, now = Date.now()) {
  if (!snapshot?.rows?.length || now < snapshot.at || now - snapshot.at > 45000) return history
  const source = trees.find((t) => !t.missing && t.id === snapshot.tree)
  if (!source && (snapshot.tree !== null || trees.length)) return history
  const last = new Map(history.filter((row) => !row.agent).map((row) => [row.session, row]))
  const extra = []
  for (const row of snapshot.rows) {
    const prev = last.get(row.session)
    if (prev) {
      if (prev.at >= snapshot.at || prev.host !== 'claude' || (prev.worktree ?? null) !== snapshot.tree)
        continue
      if (row.type === 'idle' && prev.type === 'idle') continue
      // Hooks know the specific tool. Keep that detail while the CLI agrees
      // the worker is busy. Prefer a precise question over an unspecified wait.
      if (
        snapshot.at - prev.at < 240000 &&
        ((row.type === 'working' && !['waiting', 'end', 'idle', 'error'].includes(prev.type)) ||
          (row.type === prev.type &&
            (row.type !== 'waiting' || !row.request || prev.request === row.request)))
      )
        continue
    }
    extra.push({
      id: row.session,
      session: row.session,
      host: 'claude',
      type: row.type,
      presence: row.kind,
      // Polling a quiet session is not evidence of a new stopped turn.
      at: row.idleSince !== undefined ? Math.max(row.idleSince, prev?.at ?? 0) : snapshot.at,
      ...(row.request && { request: row.request }),
      ...(source && {
        worktree: source.id,
        worktreeLabel: source.label,
        ...(!source.current && { linked: true }),
      }),
      ...(prev?.ticket && !prev.branchChanged && { ticket: prev.ticket }),
    })
  }
  return extra.length ? [...history, ...extra].sort((a, b) => a.at - b.at) : history
}

// One explicit subscription per tab. A slow CLI must never hold up hook polling.
// Stop on an error, a changed checkout, or a user leaving Local sessions.
export function claudeWatch(refresh, query = read, clock = Date.now) {
  let target, snapshot, pending, error
  function stop() {
    target = snapshot = pending = error = undefined
  }
  async function tick() {
    if (target === undefined || pending || (snapshot && clock() - snapshot.at < 20000)) return
    const job = (pending = {})
    const at = clock()
    let result
    try {
      result = await query(target)
    } catch {}
    if (pending !== job) return
    pending = undefined
    if (result?.status === 'ok' && Array.isArray(result.rows)) {
      const prior = new Map(
        snapshot && at - snapshot.at <= 45000 ? snapshot.rows.map((row) => [row.session, row.idleSince]) : [],
      )
      const rows = result.rows.map((row) =>
        row.type === 'idle' ? { ...row, idleSince: prior.get(row.session) ?? at } : row,
      )
      snapshot = { tree: target, rows, at }
    } else {
      stop()
      error = result?.status === 'missing' ? 'Claude CLI not found.' : 'Couldn’t read Claude sessions.'
    }
    refresh()
  }
  return {
    get state() {
      return { target, snapshot, loading: !!pending, error }
    },
    toggle(tree) {
      const off = target === tree
      stop()
      if (!off) {
        target = tree
        tick()
      }
      refresh()
    },
    tick,
    stop,
  }
}

export function bindClaude(panel, watch, tree, trees) {
  const button = panel.querySelector('[data-watch]')
  const label = panel.querySelector('[data-watch-label]')
  function render() {
    const { target, snapshot, loading, error } = watch.state
    const watching = tree === target
    const action = watching ? 'Disconnect' : target === undefined ? 'Watch here' : 'Switch here'
    if (button.textContent !== action) button.textContent = action
    button.setAttribute(
      'title',
      watching ? 'Stop the Claude status check' : 'Run claude agents --json --cwd for this checkout',
    )
    const name = trees.find((t) => t.id === target)?.label ?? 'Current'
    const count = snapshot?.rows.length
    const summary = snapshot
      ? name +
        ' · ' +
        count +
        (count === 1 ? ' session' : ' sessions') +
        ' · ' +
        new Date(snapshot.at).toLocaleTimeString()
      : loading
        ? 'Checking ' + name + '…'
        : error || 'Off'
    if (label.textContent !== summary) label.textContent = summary
  }
  button.onclick = () => {
    watch.toggle(tree)
    render()
  }
  render()
  return render
}
