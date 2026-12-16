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

async function lookUp(body) {
  const response = await request('api/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Garden': 'pull' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error()
  return response.json()
}

export async function mountReview(root, tree, demo, active) {
  root.innerHTML = '<div role="status">Reading the local checkout…</div>'
  const preview = await lookUp({ tree }).catch(() => null)
  if (!active()) return
  if (preview?.status !== 'ready') {
    root.innerHTML = `<p role="status">${preview ? messages.unsupported : 'Couldn’t read the checkout.'}</p>
      <button class="secondary">Try again</button>`
    root.querySelector('button').onclick = () => mountReview(root, tree, demo, active)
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
    <div role="status">${idle}</div>`
  const form = root.querySelector('form')
  const input = form.querySelector('input')
  const button = form.querySelector('button')
  const status = root.querySelector('[role=status]')
  if (demo) input.value = String(preview.number)
  input.oninput = () => {
    status.innerHTML = idle
    button.textContent = demo ? 'Try example' : 'Check PR'
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (button.disabled || !active() || root.hidden) return
    input.readOnly = button.disabled = true
    const number = Number(input.value)
    status.innerHTML = deskCard({
      tone: 'busy',
      title: 'Checking…',
      detail: 'Matching the PR to this commit.',
    })
    const data = await lookUp({ tree, scope: preview.scope, number }).catch(() => ({ status: 'unavailable' }))
    if (!active()) return
    status.innerHTML = pullResult(data)
    if (data.status === 'changed' || data.status === 'unsupported') return
    button.textContent = 'Check again'
    input.readOnly = button.disabled = false
    if (data.status === 'matched' && !demo && !window.gardenDesktop) {
      const link = document.createElement('a')
      link.href = 'https://github.com/' + preview.repo + '/pull/' + number
      link.rel = 'noopener noreferrer'
      link.target = '_blank'
      link.innerHTML = 'View on GitHub ' + icon('arrow-up-right', 15)
      status.append(link)
    }
  }
}
