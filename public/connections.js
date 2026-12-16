import { bindClaude } from './claude.js'
import { bindHookCheck } from './hook-check.js'
import { hosts } from './core.js'
import { eventLabel } from './journal.js'

import { hookFiles as targets } from './host-files.js'

// A quiet host is indistinguishable from a removed hook. Report observations,
// never installation, authentication, or permission state.
export function signalHealth(events, host, since, now = Date.now()) {
  if (!events) return { status: 'offline', label: 'Feed unavailable' }
  const latest = events.findLast((e) => e.host === host)
  if (!latest) return { status: 'empty', label: 'No signals yet' }
  const age = now - latest.at
  const recent = age <= 300_000
  return {
    status: recent ? 'recent' : 'quiet',
    label:
      age < 60_000
        ? 'Just now'
        : age < 3_600_000
          ? Math.floor(age / 60_000) + ' min ago'
          : Math.floor(age / 3_600_000) + ' h ago',
    fresh: latest.at > since,
    latest,
  }
}

export function openConnections({
  api,
  sheet,
  project,
  host,
  esc,
  icon,
  worktrees = [],
  getEvents = () => api('events'),
  getDesktop = () => undefined,
  refreshDesktop,
  claude,
  invitations,
}) {
  let opened = Date.now()
  const providers = Object.keys(targets)
  sheet(
    'Connect a host',
    `
  <section id="connections">
    <div class="connection-project">${icon('folder', 15)}<span>${esc(project.name)}</span></div>
    <div class="tree-setup">
      ${worktrees.length > 1 ? `<select aria-label="Hook destination" id="hook-tree">${worktrees.map((t) => `<option value="${esc(t.id)}" ${t.missing && !t.current ? 'disabled' : ''}>${esc(t.label)}${t.missing ? ' · Unavailable' : ''}</option>`).join('')}</select>` : ''}
      <button class="secondary" data-act="trees">${icon('git-branch', 15)} Worktrees &amp; tickets</button>
    </div>
    <div class="connection-hosts" role="group" aria-label="Choose a host">
      ${providers
        .map(
          (key) => `<button data-host="${key}" aria-pressed="false">
        <b>${hosts[key]}</b><span>Checking…</span>
      </button>`,
        )
        .join('')}
    </div>
    <div id="connection-guide"></div>
    <button class="primary" data-act="close">Done</button>
  </section>`,
  )

  const panel = document.querySelector('#connections')
  const dialog = panel.closest('dialog')
  const guide = panel.querySelector('#connection-guide')
  const tabs = [...panel.querySelectorAll('[data-host]')]
  const picker = panel.querySelector('#hook-tree')
  let selected, events, timer
  let tree = worktrees.find((t) => t.current)?.id
  if (
    picker &&
    host === 'claude' &&
    claude?.state.target &&
    worktrees.some((t) => t.id === claude.state.target)
  ) {
    tree = claude.state.target
    picker.value = tree
  }
  if (picker)
    picker.onchange = () => {
      tree = picker.value
      const key = selected
      selected = null
      choose(key)
    }
  const active = () => panel.isConnected && dialog.open

  let registration
  function display() {
    if (!active() || events === undefined) return
    registration?.()
    for (const tab of tabs) {
      const key = tab.dataset.host
      const { status, label, latest, fresh } = signalHealth(
        events?.filter((e) => e.worktree === tree),
        key,
        opened,
      )
      const watching = key === 'claude' && claude?.state.target === (tree ?? null)
      tab.dataset.status = watching ? 'recent' : status
      tab.querySelector('span').textContent = watching ? 'Watching sessions' : label
      if (key !== selected) continue
      const report = guide.querySelector('[role="status"]')
      const time = latest && new Date(latest.at).toLocaleTimeString()
      report.dataset.status = fresh ? 'verified' : status
      const result =
        status === 'offline'
          ? 'Unable to read local activity. Check the Garden Office server. Retrying…'
          : fresh
            ? 'Signal received · ' + eventLabel(latest) + ' · ' + time
            : 'Listening for a new signal…' + (latest ? ' Last seen at ' + time + '.' : '')
      if (report.textContent !== result) report.textContent = result
    }
  }

  async function poll() {
    if (!active()) return
    try {
      events = await getEvents()
    } catch {
      events = null
    }
    if (active()) {
      display()
      timer = setTimeout(poll, 2400)
    }
  }

  function choose(key) {
    if (!Object.hasOwn(targets, key) || selected === key) return
    opened = Date.now()
    selected = key
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.host === key))
    const live = key === 'codex' && refreshDesktop
    const discover = key === 'claude' && claude
    const copilot = key === 'copilot'
    guide.innerHTML = `
      ${
        discover
          ? `<section class="hook-check">
        <b>Watch active sessions</b>
        <p data-watch-hint>See who’s busy or waiting without installing hooks. This tab checks the selected folder about every 20 seconds while visible.</p>
        <div><small aria-live="polite" data-watch-label></small><button data-watch>Watch here</button></div>
      </section>`
          : ''
      }
      ${
        live
          ? `<section class="hook-check">
        <div aria-live="polite"><b></b><p></p></div>
        <details class="hook-events" hidden>
          <summary>Registration by event</summary>
          <ul></ul>
          <p>No match? Compare your configuration first. An entry may use a different command or timeout.</p>
        </details>
        <div><small></small><button data-recheck>Check again</button></div>
      </section>`
          : ''
      }
      <details class="hook-setup" ${live || discover ? '' : 'open'}>
        <summary>${discover ? 'Optional hooks for detailed activity' : 'Review configuration'}</summary>
        <p>${copilot ? 'Local preview for Copilot CLI and compatible VS Code versions. Use one hook file for both. Hooks can add a short delay.' : `Garden Office saves activity labels. Prompts and replies stay in ${hosts[key]}.`}</p>
        <details><summary>View JSON</summary>
          <textarea readonly spellcheck="false" aria-label="Hook configuration" id="connectionText">Loading…</textarea>
        </details>
        <button class="secondary" data-copy-hooks disabled>${icon('copy', 15)} Copy configuration</button>
        <p>Merge only missing entries into <code>${targets[key]}</code>. Preserve other settings and keep local paths out of Git.</p>
      </details>
      ${
        copilot
          ? `<details class="connection-help" data-copilot-editor>
        <summary>Use with VS Code</summary>
        <p>Choose the Copilot session target in a trusted local workspace. Check Agent Customizations → Hooks for this checkout. Your version must support exec and args.</p>
        <p>Copilot can also load repository Claude settings. Check for duplicate entries before connecting. Keep hooks local and out of Git or cloud jobs.</p>
      </details>`
          : ''
      }
      ${discover ? '<details class="connection-help"><summary>Check hook delivery</summary>' : ''}
      <div class="delivery">
        ${discover ? '' : '<b>Check delivery</b>'}
        <p>${copilot ? 'Start a local Copilot session in this checkout. Test one app at a time. The signal identifies the shared host.' : live ? 'After reviewing the hooks, start a turn in this checkout.' : `Review entries in <code>/hooks</code>${key === 'codex' ? ' or Settings → Hooks' : ''}, then start a session in this project.`}</p>
        <div role="status">Checking local activity…</div>
      </div>
      ${discover ? '</details>' : ''}
      <details class="connection-help">
        <summary>${copilot ? 'Return to Copilot CLI' : 'Return to a worker’s terminal'}</summary>
        <p>${project.windows ? 'In a dedicated Windows Terminal window, run the script below from Garden Office before launching your CLI in the watched project. Keep one session per window.' : 'In the first shell of a dedicated tmux pane, run this in your project. Quitting the CLI normally closes the pane.'}</p>
        <code>${project.windows ? '.\\observer\\window.ps1' : 'exec env GARDEN_RETURN=tmux:$$ ' + key}</code>
        <p>When the window or pane is available, select it from the worker profile. To opt out, use another shell. See docs/RETURN.md.</p>
      </details>
      <details class="connection-help">
        <summary>Troubleshooting and removal</summary>
        ${key === 'claude' ? '<p>Still marked waiting after Esc? Claude Code 2.1.335+ has a separate <code>--interrupt</code> preview. It uses private turn fingerprints. See docs/CONNECT.md before replacing entries.</p>' : ''}
        <p>Check that the host allows hooks and opens the same project. If Node or Garden Office moved, regenerate the entries. Both apps must use the same <code>GARDEN_OFFICE_HOME</code> if set.</p>
        ${
          copilot
            ? '<p>Confirm your version supports command hooks with exec and args. Older versions may skip these entries.</p>'
            : `<p>For an isolated CLI check, run this from Garden Office. It ${key === 'codex' ? 'checks registration only' : 'checks session start delivery'}.</p>
        <code>node observer/check-host.mjs ${key}</code>`
        }
        <p>To disconnect, remove only the Garden Office <code>capture.mjs</code> entries and reload the host. See docs/CONNECT.md for clearing history.</p>
      </details>`
    if (discover && invitations) {
      const controls = document.createElement('section')
      controls.className = 'hook-check'
      guide.querySelector('[data-watch]').closest('section').after(controls)
      invitations.setup(controls)
    }
    const setup = guide.querySelector('.hook-setup')
    registration = live
      ? bindHookCheck(guide, tree, getDesktop, refreshDesktop)
      : discover
        ? bindClaude(guide, claude, tree ?? null, worktrees)
        : undefined
    display()
    const json = guide.querySelector('textarea')
    const copy = guide.querySelector('[data-copy-hooks]')
    const details = json.closest('details')
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(json.value)
        copy.textContent = 'Configuration copied'
      } catch {
        setup.open = details.open = true
        json.focus()
        json.select()
        copy.textContent = 'Selected · Copy manually'
      }
    }

    // The preview includes local paths. A registration check alone should
    // return only expected event names and statuses without loading the configuration.
    const path = 'hooks?host=' + key + (tree ? '&tree=' + encodeURIComponent(tree) : '')
    async function preview() {
      if (!active() || !setup.isConnected || !setup.open) return
      setup.ontoggle = null
      try {
        const config = await api(path)
        if (!active() || !json.isConnected) return
        json.value = JSON.stringify(config, null, 2)
        copy.disabled = false
      } catch {
        if (!active() || !json.isConnected) return
        json.value = ['darwin', 'win32'].includes(window.gardenDesktop?.platform)
          ? 'Check File → Node for hooks… in Garden Office. Choose a trusted Node.js executable, then reopen Connect a host.'
          : 'Could not generate the preview. Check the local server or use node observer/setup.mjs as described in docs/CONNECT.md.'
        details.open = true
        copy.textContent = 'Configuration unavailable'
      }
    }
    setup.ontoggle = preview
    preview()
  }

  dialog.addEventListener(
    'close',
    () => {
      clearTimeout(timer)
      panel.remove()
    },
    { once: true },
  )
  for (const tab of tabs) tab.onclick = () => choose(tab.dataset.host)
  choose(Object.hasOwn(targets, host) ? host : 'claude')
  poll()
}
