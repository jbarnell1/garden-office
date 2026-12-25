import { showWorkspace } from './workspace.js'
import { copyPull, createPullWatch, followMinutes, openPull, pullLink } from './pull-watch.js'
import { request } from './api.js'
import { reviewDesk } from './miniature.js'
import { esc, icon } from './studio-ui.js'

const verdicts = {
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REVIEW_REQUIRED: 'Review required',
}
const states = { OPEN: 'Open', DRAFT: 'Draft', MERGED: 'Merged', CLOSED: 'Closed' }
const kinds = [
  ['failed', 'failed'],
  ['attention', 'need action'],
  ['cancelled', 'cancelled'],
  ['pending', 'pending'],
  ['passed', 'passed'],
  ['skipped', 'skipped'],
  ['neutral', 'neutral'],
  ['unknown', 'unknown'],
]

export function checkSummary({ checks, partial }) {
  const counts = kinds.filter(([key]) => checks[key] > 0)
  const detail = counts
    .map(
      ([key, label]) =>
        checks[key] + ' ' + (key === 'attention' && checks[key] === 1 ? 'needs action' : label),
    )
    .join(' · ')
  if (checks.failed || checks.attention) return { tone: 'trouble', title: 'Checks need attention', detail }
  if (partial || checks.unknown) return { tone: 'quiet', title: 'Checks incomplete', detail }
  if (checks.pending) return { tone: 'busy', title: 'Checks in progress', detail }
  if (checks.passed && counts.length === 1) return { tone: 'clear', title: 'Checks passed', detail }
  return { tone: 'quiet', title: detail ? 'Check results' : 'No checks reported', detail }
}

function deskCard({ title, detail, tone }) {
  return `<div class="pull-card ${tone}">
    <div><strong>${esc(title)}</strong><div>${esc(detail)}</div></div>
    ${reviewDesk(tone)}
  </div>`
}

const messages = {
  changed: 'The checkout changed. Reopen Changes to check the new commit.',
  unsupported: 'Choose a connected checkout with a commit and a GitHub.com origin over HTTPS or SSH.',
  unauthenticated: 'Sign in with gh auth login before checking again.',
  cancelled: 'Check cancelled.',
  busy: 'Another PR check is running.',
  network: 'The local connection was interrupted.',
  timeout: 'The check timed out.',
  expired: 'The follow period ended. Check the PR again to restart.',
  MERGED: 'This pull request was merged.',
  CLOSED: 'This pull request was closed.',
  missing: 'Install GitHub CLI and sign in with gh auth login, then try again.',
  unavailable:
    'Couldn’t verify this pull request. Check its number, your connection and your GitHub CLI sign-in.',
}

export function pullResult(data) {
  if (data.status === 'different')
    return deskCard({
      tone: 'quiet',
      title: 'Different commit',
      detail: 'The PR head differs from the local commit. Results are hidden.',
    })
  if (data.status !== 'matched') return messages[data.status] ?? messages.unavailable
  const time = new Date(data.at).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  })
  return `${deskCard(checkSummary(data))}
    <dl>
      <div><dt>Pull request #${esc(data.number)}</dt><dd>${states[data.state]}</dd></div>
      <div><dt>Review</dt><dd>${verdicts[data.review] ?? 'No decision'}</dd></div>
    </dl>
    <div class="pull-stamp">${icon('git-commit-horizontal', 18)} Local commit matched at ${esc(time)}</div>
    ${data.partial ? '<small>GitHub CLI may have returned only part of the check history.</small>' : ''}`
}

async function lookUp(body, signal) {
  const timeout = AbortSignal.timeout(20000)
  const response = await request('api/pull', {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'Content-Type': 'application/json', 'X-Garden': 'pull' },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (timeout.aborted) return { status: 'timeout' }
  if (!response) return { status: 'network' }
  if (response.status === 409) return { status: 'busy' }
  if (!response.ok) return { status: 'unavailable' }
  return response.json().catch(() => ({ status: 'unavailable' }))
}

export const followedPull = createPullWatch({
  read: lookUp,
  active: () => !document.hidden && document.hasFocus(),
})

let profileTree
export function refreshPullWatch(tree) {
  profileTree = tree
  const slot = document.querySelector('#profile [data-pull-watch]')
  if (slot) pullLine(slot, tree)
}

if (typeof window !== 'undefined') {
  window.addEventListener('blur', followedPull.visibility)
  window.addEventListener('focus', followedPull.visibility)
  document.addEventListener('visibilitychange', followedPull.visibility)
  followedPull.subscribe(() => refreshPullWatch(profileTree))
}

const cadence = `Every minute while active, up to ${followMinutes} min.`

function progress({ mode, reason, result, minutes }) {
  if (result) return checkSummary(result)
  if (mode === 'stopped')
    return {
      tone: 'quiet',
      title: 'Following stopped',
      detail:
        reason === 'different'
          ? 'The PR head no longer matches the local commit.'
          : (messages[reason] ?? messages.unavailable),
    }
  if (mode === 'retry')
    return {
      tone: 'quiet',
      title: 'Check interrupted',
      detail: 'Trying again in ' + minutes + ' minutes.',
    }
  if (mode === 'reading')
    return { tone: 'busy', title: 'Checking…', detail: 'Verifying the PR and local commit.' }
  return {
    tone: 'quiet',
    title: mode === 'paused' ? 'Checks paused' : 'Awaiting next check',
    detail: 'Results are hidden until the commit is verified again.',
  }
}

// The lantern by the front steps. It names the pull request and never a
// person. A routine check each minute keeps the light the last one earned,
// because that result is about a minute old and this one is on its way.
/** @returns {{ target: object, tone: 'clear'|'trouble'|'busy'|'quiet', title: string } | undefined} */
export function pullCue(watch, last) {
  if (!watch) return
  const { target, mode, result } = watch
  const { tone, title } = progress(watch)
  const verdict = verdicts[result?.review]
  const say = (...words) => ['PR #' + target.number, ...words].filter(Boolean).join(' · ')
  if (mode === 'reading' && last?.target === target) return { ...last, title: say(title) }
  return {
    target,
    tone: result?.review === 'CHANGES_REQUESTED' ? 'trouble' : tone,
    title: say(title, verdict),
  }
}

// One compact row per matching profile. Every Changes sheet can also stop
// the watch, even if the original worker has left the office.
function pullLine(slot, tree, onStop) {
  const watch = followedPull.current
  slot.hidden = !watch || (!onStop && watch.target.tree !== tree)
  if (slot.hidden) {
    slot.replaceChildren()
    return
  }
  if (!slot.hasChildNodes()) {
    slot.innerHTML = `${icon('git-pull-request', 16)}<span></span><button data-stop-pull></button>`
    slot.querySelector('button').onclick = () => {
      const anchor = slot.closest('#profile,#changes').querySelector('.change-link,[aria-pressed="true"]')
      followedPull.clear()
      onStop?.()
      anchor?.focus({ preventScroll: true })
    }
  }
  const { target, mode } = watch
  const { title, detail, tone } = progress(watch)
  const stopped = mode === 'stopped'
  const same = target.tree === tree
  const text = slot.querySelector('span')
  slot.dataset.tone = same ? tone : 'quiet'
  const expanded = onStop && !slot.closest('#changes').querySelector('#pull-review').hidden
  const label = same ? title : stopped ? 'Stopped on another checkout' : 'Following on another checkout'
  text.textContent =
    same && expanded ? target.repo + ' #' + target.number : '#' + target.number + ' · ' + label
  text.title = same ? [detail, verdicts[watch.result?.review]].filter(Boolean).join(' · ') : target.repo
  const button = slot.querySelector('button')
  button.textContent = stopped ? 'Dismiss' : 'Stop'
  button.setAttribute('aria-label', (stopped ? 'Dismiss PR #' : 'Stop following PR #') + target.number)
}

function showResult(slot, data, target) {
  slot.innerHTML = pullResult(data)
  const href = pullLink(target, data)
  if (!href) return
  if (!window.gardenDesktop) {
    const link = document.createElement('a')
    link.href = href + '/files'
    link.rel = 'noopener noreferrer'
    link.target = '_blank'
    link.innerHTML = 'Review files on GitHub ' + icon('arrow-up-right', 15)
    slot.append(link)
    return
  }
  const button = document.createElement('button')
  button.type = 'button'
  button.innerHTML = icon('copy', 15) + ' Copy PR link'
  button.title = href
  button.setAttribute('aria-label', 'Copy PR link for ' + target.repo + ' #' + target.number)
  const note = document.createElement('small')
  if (data.ticket && window.gardenDesktop.surface) {
    const files = document.createElement('button')
    files.type = 'button'
    files.innerHTML = 'Review files on GitHub ' + icon('expand', 15)
    files.onclick = () => showWorkspace(files, href + '/files', data.ticket)
    slot.append(files)
  }
  slot.append(button, note)
  button.onclick = async () => {
    button.disabled = true
    const active = () =>
      button.isConnected &&
      button.closest('dialog[open]') &&
      !button.closest('[hidden]') &&
      !document.hidden &&
      document.hasFocus()
    const outcome = await copyPull(target, data, {
      read: lookUp,
      active,
      write: (text) => navigator.clipboard.writeText(text),
    })
    if (!button.isConnected) return
    note.textContent = {
      copied: 'PR link copied.',
      denied: 'Clipboard unavailable.',
      changed: messages.changed,
      unavailable: 'Couldn’t recheck the local checkout.',
      expired: 'Check the PR again before copying.',
    }[outcome]
    button.disabled = outcome === 'changed' || outcome === 'expired'
  }
}

function renderFollow(root, watch) {
  const { target, result, mode } = watch
  if (!root.querySelector('[data-followed]')) {
    root.innerHTML = `<div role="status" data-followed></div>
      ${target.demo ? '<button class="secondary" data-next-pull>Next example update</button>' : ''}
      <small>${target.demo ? 'Fictional updates only. No connection to GitHub.' : cadence}</small>`
    const next = root.querySelector('[data-next-pull]')
    if (next) next.onclick = followedPull.step
  }
  const status = root.querySelector('[data-followed]')
  root.querySelector(':scope > small').hidden = mode === 'stopped'
  if (result) showResult(status, result, target)
  else status.innerHTML = deskCard(progress(watch))
  if (watch.beat) {
    const note = document.createElement('small')
    note.className = 'pull-update'
    note.textContent = 'Last change · ' + watch.beat.text
    status.append(note)
  }
}

// Closing Changes ends only its manual request. Following continues while
// the window is active. A project disconnect must never start a new read.
export function bindPullReview(panel, tree, demo, active, guide) {
  const root = panel.querySelector('#pull-review')
  const line = panel.querySelector('[data-pull-watch]')
  const session = new AbortController()
  function select() {
    pullLine(line, tree, select)
    if (!root.hidden && !root.hasChildNodes() && active())
      mountReview(root, tree, demo, active, session.signal, guide)
  }
  select()
  const unsubscribe = followedPull.subscribe((watch) => {
    if (!active()) return
    pullLine(line, tree, select)
    if (watch?.target.tree === tree && root.hasChildNodes()) renderFollow(root, watch)
    if (!watch && root.querySelector('[data-followed]')) root.replaceChildren()
  })
  panel.closest('dialog').addEventListener(
    'close',
    () => {
      unsubscribe()
      session.abort()
    },
    { once: true },
  )
  return select
}

async function mountReview(root, tree, demo, active, signal, guide) {
  const watch = followedPull.current
  if (watch?.target.tree === tree && !watch.result) return renderFollow(root, watch)
  root.innerHTML = '<div role="status">Reading the local checkout…</div>'
  const preview = await lookUp({ tree }, signal)
  if (!active()) return
  if (followedPull.current?.target.tree === tree) {
    // A foreground refresh may already own the server's single CLI slot.
    if (preview?.status !== 'busy' || followedPull.current.mode !== 'reading') {
      const valid = preview?.status === 'ready'
      followedPull.checkScope(tree, valid ? preview.scope : undefined, valid ? 'changed' : preview?.status)
    }
    return renderFollow(root, followedPull.current)
  }
  if (preview?.status !== 'ready') {
    root.innerHTML = `<p role="status">${messages[preview?.status] ?? 'Couldn’t read the checkout.'}</p>
      <button class="secondary">Try again</button>`
    root.querySelector('button').onclick = () => mountReview(root, tree, demo, active, signal)
    return
  }
  const idle = deskCard({
    tone: 'quiet',
    title: 'Review desk',
    detail: 'Compare a PR with the local commit.',
  })
  root.innerHTML = `<div class="pull-origin">${icon('git-fork', 16)} ${esc(preview.repo)}</div>
    <form>
      <label for="pull-number">Pull request number</label>
      <div class="pull-input">
        <input type="text" id="pull-number" inputmode="numeric" autocomplete="off" required
          maxlength="9" pattern="[1-9][0-9]{0,8}" placeholder="#" aria-describedby="pull-about">
        <button type="submit" class="primary">${demo ? 'Try example' : 'Check PR'}</button>
      </div>
    </form>
    <div id="pull-about">${
      demo
        ? 'Fictional data only. Try another number for a mismatched commit.'
        : 'Check PR contacts GitHub.com through your signed-in GitHub CLI. Nothing is posted.'
    }</div>
    <div role="status">${idle}</div>
    <div class="follow-offer" hidden>
      <button class="secondary" data-follow></button>
      <small>${demo ? 'Step through fictional updates.' : cadence}</small>
      <small class="follow-limit">Stop or dismiss the other PR first.</small>
    </div>`
  const form = root.querySelector('form')
  const input = form.querySelector('input')
  const button = form.querySelector('button')
  const status = root.querySelector('[role=status]')
  const offer = root.querySelector('.follow-offer')
  const follow = offer.querySelector('button')
  if (demo) input.value = String(preview.number)
  input.oninput = () => {
    offer.hidden = true
    status.innerHTML = idle
    button.textContent = demo ? 'Try example' : 'Check PR'
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (button.disabled || !active() || root.hidden) return
    offer.hidden = true
    input.readOnly = button.disabled = true
    const number = Number(input.value)
    status.innerHTML = deskCard({
      tone: 'busy',
      title: 'Checking…',
      detail: 'Matching the PR to this commit.',
    })
    const target = { tree, scope: preview.scope, number, demo, repo: preview.repo }
    const data = await lookUp({ tree, scope: preview.scope, number }, signal)
    if (!active()) return
    showResult(status, data, target)
    if (!root.hidden) guide?.('github', data)
    if (data.status === 'changed' || data.status === 'unsupported') return
    button.textContent = 'Check again'
    input.readOnly = button.disabled = false
    if (!openPull(data)) return
    offer.hidden = false
    follow.textContent = demo ? 'Follow example' : 'Follow #' + number
    follow.onclick = () => {
      if (!active() || root.hidden) return
      if (followedPull.current) {
        root.closest('#changes').querySelector('[data-stop-pull]')?.focus()
        return
      }
      if (!followedPull.start(target, data)) {
        offer.hidden = true
        status.innerHTML = deskCard({
          tone: 'quiet',
          title: 'Check again',
          detail: 'Confirm the latest commit before following.',
        })
        button.focus()
        return
      }
      root.closest('#changes').querySelector('[data-stop-pull]')?.focus({ preventScroll: true })
    }
  }
}
