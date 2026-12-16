// The directory describes the project root. A linked checkout must have its
// own observation, even when the same command appears in a different folder.
export function checkoutHooks(desktop, tree) {
  if (desktop?.hooks?.worktree === tree) return desktop?.hooks
  return desktop?.linkedHooks?.find((entry) => entry.worktree === tree)
}

export function hookCheck(hooks) {
  if (!hooks) return
  const { found, expected, pending, disabled, repeated } = hooks
  const details = []
  if (pending) details.push(pending + ' awaiting review')
  if (disabled) details.push(disabled + ' disabled')
  if (repeated) details.push(repeated + ' with multiple entries')
  const complete = found === expected
  return {
    title: found + ' of ' + expected + ' project hooks found',
    detail: details.length
      ? details.join(' · ') + ' in Codex Settings → Hooks.'
      : complete
        ? 'Check for a new activity signal after starting a turn.'
        : 'Compare the configuration before adding any missing hooks.',
    complete,
  }
}

export function connectionHint(desktop, shortcut) {
  if (shortcut) return `Connect a host for live activity. To see recent Codex chats, press ${shortcut}.`
  const fallback = 'Connect Claude Code or Codex, then start a session in your usual app.'
  const hooks = desktop?.hooks
  if (!hooks) return fallback
  if (hooks.pending || hooks.repeated || hooks.disabled)
    return 'Review the project hooks in Codex Settings → Hooks.'
  if (hooks.found !== hooks.expected) return 'Open Connect a host to compare the project’s Codex hooks.'
  return 'Start a turn in this project to see a worker at a desk.'
}

// Hook registration and delivery are independent observations. Never infer
// either from a saved conversation, and never change a host setting.
export function bindHookCheck(guide, tree, getDesktop, refreshDesktop) {
  const card = guide.querySelector('.hook-check')
  const button = card.querySelector('button')
  const setup = guide.querySelector('.hook-setup')
  function update() {
    const desktop = getDesktop()
    const info = hookCheck(checkoutHooks(desktop, tree))
    const fallback = desktop?.loading ? 'Checking Codex…' : 'Hook count unavailable'
    const title = info?.title ?? fallback
    const detail = info?.detail ?? 'Check existing entries in Codex Settings → Hooks before adding any.'
    const action = info && !info.complete ? 'Compare configuration' : 'Review configuration'
    const summary = setup.querySelector('summary')
    if (summary.textContent !== action) summary.textContent = action
    const checked = desktop?.at && new Date(desktop.at).toLocaleTimeString()
    const set = (selector, text) => {
      const field = card.querySelector(selector)
      if (field.textContent !== text) field.textContent = text
    }
    set('b', title)
    set('p', detail)
    set('small', checked ? 'Checked at ' + checked : '')
  }
  button.onclick = async () => {
    const at = getDesktop()?.at
    button.disabled = true
    button.textContent = 'Checking…'
    try {
      const latest = await refreshDesktop()
      if (!button.isConnected) return
      update()
      if (latest?.at && latest.at === at) {
        button.textContent = 'Recently checked'
        // Codex snapshots are cached for ten seconds after a manual check.
        await new Promise((resolve) => setTimeout(resolve, 1600))
      }
      button.textContent = 'Check again'
    } catch {
      button.textContent = 'Retry check'
    } finally {
      button.disabled = false
    }
  }
  update()
  return update
}
