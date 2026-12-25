import { request } from './api.js'

async function read(tree, names, match) {
  const res = await request('api/claude', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Garden': 'claude' },
    body: JSON.stringify({ tree, ...(names && { names }), ...(match && { match }) }),
  })
  // The previous checkout's in-flight listing may still be exiting.
  // Leave this target selected and let the next activity poll retry.
  if (res.status === 409) return { status: 'busy' }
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
  // The listing knows a session is waiting, not that a helper is the one asking.
  const helpers = new Map(history.filter((row) => row.agent).map((row) => [row.agent, row]))
  const asking = new Set([...helpers.values()].flatMap((e) => (e.type === 'waiting' && !e.handled ? [e.session] : [])))
  const extra = []
  for (const row of snapshot.rows) {
    if (row.type === 'waiting' && asking.has(row.session)) continue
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

// A slow CLI must never hold up hook polling. A saved desktop choice is
// loaded only on entering Local sessions, after the first checkout feed.
export function claudeWatch(
  refresh,
  query = read,
  clock = Date.now,
  desktop = globalThis.window?.gardenDesktop,
) {
  let target, snapshot, pending, error
  let root = false,
    names = false,
    remembered = false,
    restored = false
  let restoring, saving, match, saveError
  const canRemember = !!desktop?.claudeChoice
  const pulse = (on) => desktop?.watchingClaude?.(on)?.catch(() => {})
  function pause() {
    if (target !== undefined) pulse(false)
    target = snapshot = pending = restoring = match = undefined
    root = names = false
  }
  function stop() {
    pause()
    error = saving = saveError = undefined
    remembered = restored = false
  }
  async function save(on) {
    const job = (saving = {})
    const choice = on ? { tree: root ? null : target, names } : null
    let result
    try {
      result = await desktop.rememberClaude(choice)
    } catch {}
    if (job !== saving) return
    saving = undefined
    if (result) {
      saveError = undefined
      remembered = on
      match = on ? result.match : undefined
      if (!on && target === undefined) error = undefined
    } else {
      saveError = 'Couldn’t change the saved watch. Try again.'
    }
    refresh()
  }
  function choose(tree, current) {
    pause()
    restored = true
    error = undefined
    target = tree
    root = current
    pulse(true)
  }
  async function restore(trees) {
    restored = true
    const job = (restoring = {})
    let choice
    try {
      choice = await desktop.claudeChoice()
    } catch {
      if (job === restoring) error = 'Couldn’t read the saved watch.'
    }
    if (job !== restoring) return
    restoring = undefined
    if (!choice) return
    remembered = !choice.once
    const source = trees.find((t) => !t.missing && (choice.tree === null ? t.current : t.id === choice.tree))
    if (choice.unavailable || (!source && (trees.length || choice.tree !== null))) {
      error = 'Saved watch unavailable. Choose a folder again.'
      refresh()
      return
    }
    choose(source?.id ?? null, choice.tree === null)
    match = choice.match
    names = choice.names === true
    refresh()
    return tick()
  }
  async function tick(trees) {
    if (canRemember && !restored && trees) return restore(trees)
    if (target === undefined || pending || (snapshot && clock() - snapshot.at < 20000)) return
    const job = (pending = {})
    const at = clock()
    const requestedNames = names
    let result
    try {
      result = await query(target, names, match)
    } catch {}
    if (pending !== job) return
    pending = undefined
    if (result?.status === 'busy') return
    if (result?.status === 'ok' && Array.isArray(result.rows)) {
      const prior = new Map(
        snapshot && at - snapshot.at <= 45000 ? snapshot.rows.map((row) => [row.session, row.idleSince]) : [],
      )
      const rows = result.rows.map((row) =>
        row.type === 'idle' ? { ...row, idleSince: prior.get(row.session) ?? at } : row,
      )
      snapshot = { tree: target, rows, at }
      if (requestedNames !== names) {
        snapshot = undefined
        return tick()
      }
    } else {
      pause()
      error = result?.status === 'missing' ? 'Claude CLI not found.' : 'Couldn’t read Claude sessions.'
    }
    refresh()
  }
  if (canRemember)
    globalThis.window?.addEventListener('garden-claude-check', () => {
      if (document.hidden) tick()
    })
  return {
    get state() {
      return {
        target,
        snapshot,
        loading: !!pending,
        error,
        names,
        remembered,
        saving: !!saving,
        saveError,
        canRemember,
      }
    },
    toggle(tree, current = tree === null) {
      const off = target === tree
      if (off) {
        pause()
        if (remembered || saving) save(false)
      } else {
        choose(tree, current)
        if (remembered) save(true)
        tick()
      }
      refresh()
    },
    remember(on) {
      if (!canRemember || (on && target === undefined)) return
      return save(on)
    },
    showNames(on) {
      if (target === undefined || names === on) return
      names = on
      if (remembered) save(true)
      if (on) {
        snapshot = undefined
        tick()
      } else if (snapshot) {
        for (const row of snapshot.rows) delete row.name
      }
      refresh()
    },
    label(people) {
      if (!names || !snapshot || clock() - snapshot.at > 45000) return
      const labels = new Map(snapshot.rows.map((row) => [row.session, row.name]))
      for (const person of people) {
        const label = labels.get(person.id)
        if (label && person.host === 'claude' && !person.parent) person.claudeName = label
      }
    },
    scopeChanged(trees) {
      if (target === undefined || !canRemember) return stop()
      const tree = trees.find((t) => !t.missing && (root ? t.current : t.id === target))
      if (!tree && (trees.length || !root)) return stop()
      const next = tree?.id ?? null
      if (target === next) return
      target = next
      pending = snapshot = undefined
    },
    tick,
    stop,
  }
}

export function bindClaude(panel, watch, tree, trees) {
  const button = panel.querySelector('[data-watch]')
  const label = panel.querySelector('[data-watch-label]')
  const host = label.parentElement
  const hint = panel.querySelector('[data-watch-hint]')
  if (watch.state.canRemember && hint)
    hint.textContent =
      'Check this folder about every 20 seconds, even when minimized. Leaving Local sessions pauses the watch.'
  host.insertAdjacentHTML(
    'beforebegin',
    `<div data-watch-options hidden>
    <label class="formrow">Use session names on tags<input type="checkbox" data-claude-names aria-describedby="name-warning"></label>
    <small id="name-warning">Claude may use a title based on a prompt.</small>
    ${watch.state.canRemember ? '<label class="formrow">Resume for this project<input type="checkbox" data-claude-resume></label>' : ''}
  </div>`,
  )
  const options = panel.querySelector('[data-watch-options]')
  const labels = panel.querySelector('[data-claude-names]')
  const resume = panel.querySelector('[data-claude-resume]')
  labels.onchange = () => {
    watch.showNames(labels.checked)
    render()
  }
  if (resume)
    resume.onchange = async () => {
      resume.disabled = true
      await watch.remember(resume.checked)
      render()
    }
  function render() {
    const { target, snapshot, loading, error, names, remembered, saving, saveError } = watch.state
    const watching = tree === target
    options.hidden = !watching && !(remembered && target === undefined)
    labels.checked = names
    labels.disabled = saving || !watching
    button.disabled = saving
    if (resume) {
      resume.checked = remembered
      resume.disabled = saving
    }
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
    if (label.textContent !== (saveError || summary)) label.textContent = saveError || summary
  }
  button.onclick = () => {
    watch.toggle(tree, tree === null || !!trees.find((t) => t.id === tree)?.current)
    render()
  }
  render()
  return render
}
