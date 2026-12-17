import { request } from './api.js'
import { esc, icon } from './studio-ui.js'

const focuses = {
  docs: {
    name: 'Documentation',
    note: 'Rowan found code changes and no updated docs.',
    question: 'Do these changes need a documentation update?',
  },
  tests: {
    name: 'Test coverage',
    note: 'Rowan found code changes and no updated tests.',
    question: 'Do these changes need additional tests?',
  },
  architecture: {
    name: 'Architecture',
    note: 'Two or more code files changed together.',
    question: 'Do these changes affect responsibilities or module boundaries?',
  },
}
const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const interval = (hours) => (hours === 1 ? 'Every hour' : `Every ${hours} hours`)
const short = (hash) => `<code>${esc(hash.slice(0, 8))}</code>`
const button = (action, text, kind = 'secondary') =>
  `<button type="button" class="${kind}" data-duty="${action}">${text}</button>`
const counts = (f) =>
  `${f.files} ${f.files === 1 ? 'file' : 'files'} · ${f.code} code · ${f.docs} docs · ${f.tests} tests`

function setup() {
  return `<p>Rowan can check new commits on this branch while this office is open.</p>
    <form>
      <label>Look for<select name="focus">
        <option value="docs">Code changes without docs</option>
        <option value="tests">Code changes without tests</option>
        <option value="architecture">Architecture review · 2+ code files</option>
      </select></label>
      <label>Check<select name="hours">${[1, 4, 24]
        .map((n) => `<option value="${n}" ${n === 4 ? 'selected' : ''}>${interval(n)}</option>`)
        .join('')}</select></label>
      <small>Starts at the current commit. Up to 8 checks per 24 hours, including manual checks. Rowan counts added or modified files locally by name. No AI calls or edits.</small>
      <button class="primary" type="submit">Start project review</button>
    </form>`
}

function finding(duty, canDraft) {
  const f = duty.finding
  if (duty.paused) return '<p>Checks are paused. Resume to see any current finding.</p>'
  if (duty.issue === 'changed')
    return '<p>The commits changed. Check again or restart the review if the branch history changed.</p>'
  if (duty.issue) return '<p>Rowan couldn’t compare commits. Check the original branch and folder.</p>'
  if (!f)
    return `<p>${duty.lastCheck ? 'No open finding' : 'Watching for new commits'} · Baseline ${short(duty.baseline)}</p>`
  return `<div class="duty-note">
    <b>${focuses[duty.focus].question}</b>
    <small>${focuses[duty.focus].note}<br>${short(f.from)} → ${short(f.to)}<br>${esc(counts(f))}</small>
    ${
      canDraft
        ? button('verify', 'Verify &amp; draft review', 'primary') +
          '<small>Opens an editable team plan. Nothing is sent.</small>'
        : ''
    }
    ${button('dismiss', 'Dismiss and start from ' + short(f.to))}
  </div>`
}

function overview(duty, canDraft) {
  const { paused, focus, hours, lastCheck, nextCheck, remaining } = duty
  return `<b>${icon('sprout')} ${focuses[focus].name} · ${paused ? 'Paused' : interval(hours)}</b>
    ${finding(duty, canDraft)}
    <small>Last check · ${lastCheck ? esc(when.format(lastCheck)) : 'None yet'}<br>
      ${paused ? '' : 'Next check · ' + esc(when.format(nextCheck)) + '<br>'}
      ${esc(remaining)} of 8 checks left this 24-hour period</small>
    <div class="duty-row">
      ${
        paused
          ? button('resume', 'Resume')
          : (remaining ? button('check', 'Check now') : '') + button('pause', 'Pause')
      }
      ${button('stop', 'Stop…')}
    </div>`
}

async function send(body, signal) {
  try {
    const response = await request('api/project-duty', {
      method: 'POST',
      cache: 'no-store',
      signal,
      headers: { 'Content-Type': 'application/json', 'X-Garden': 'project-duty' },
      body: JSON.stringify(body),
    })
    if (response.ok) return await response.json()
  } catch {}
  return { status: 'unavailable' }
}

// Hint only. Entering the desk and drafting each check freshness again.
export async function dutyHint(button) {
  const { duty } = await send({ action: 'status' })
  if (!button.isConnected || !duty) return
  if (duty.finding) button.textContent = 'Rowan · One review question'
  else if (duty.paused) button.textContent = 'Project review · Paused'
  else if (duty.issue) button.textContent = 'Rowan · Check the branch'
}

export function projectDutyDesk({ sheet, team, back }) {
  sheet(
    'Rowan · Project review',
    `<section id="project-duty" class="drive-sheet">
    <small role="status"></small><div class="duty-body" tabindex="-1"></div>
    <button type="button" class="secondary" data-back>${icon('arrow-left')} Planning board</button>
  </section>`,
  )
  const root = document.getElementById('project-duty')
  const modal = root.closest('dialog')
  const body = root.querySelector('.duty-body')
  const note = root.querySelector('[role=status]')
  const controller = new AbortController()
  const active = () => root.isConnected && modal.open && !controller.signal.aborted
  modal.addEventListener('close', () => controller.abort(), { once: true, signal: controller.signal })
  root.querySelector('[data-back]').onclick = () => {
    controller.abort()
    back()
    modal.querySelector('#planning-board [data-duty]')?.focus()
  }
  let duty
  function render(html, message = '') {
    body.innerHTML = html
    body.removeAttribute('aria-busy')
    note.textContent = message
    modal.scrollTop = 0
    if (!root.contains(document.activeElement)) body.focus({ preventScroll: true })
  }
  function show(message) {
    render(duty ? overview(duty, !!team?.draft) : setup(), message)
  }
  async function run(action, options = {}) {
    if (!active() || body.hasAttribute('aria-busy')) return
    body.setAttribute('aria-busy', 'true')
    for (const el of body.querySelectorAll('button,select')) el.disabled = true
    note.textContent = action === 'verify' ? 'Verifying commits…' : 'Checking with Rowan…'
    const payload = action === 'status' || action === 'start' ? options : { version: duty.version }
    const result = await send({ action, ...payload }, controller.signal)
    if (!active()) return
    if (result.status !== 'ok') {
      const message =
        result.status === 'changed'
          ? 'This review changed. Refresh to see the latest.'
          : result.status === 'limited'
            ? 'All 8 checks are used for this 24-hour period.'
            : 'Couldn’t confirm the review. Check the Git branch and folder, then refresh.'
      return render(button('status', 'Refresh'), message)
    }
    if (action === 'verify') {
      const f = result.duty?.finding
      if (!f || result.duty.version !== duty.version || f.to !== duty.finding?.to)
        return render(button('status', 'Refresh'), 'The finding changed. Nothing was sent.')
      const opened = await team.draft({
        goal: `${focuses[duty.focus].question} Arrange an independent review. Report findings and recommendations only. Do not edit files.`,
        context: `Review only the committed changes from ${f.from} to ${f.to}. Added or modified · ${counts(f)}. Verify the diff before drawing conclusions.`,
      })
      if (!opened && active()) show('The team planner is unavailable. Nothing was sent.')
      return
    }
    duty = result.duty
    show(action === 'retire' ? 'Project review stopped.' : '')
  }
  body.onsubmit = (event) => {
    event.preventDefault()
    const { focus, hours } = event.target.elements
    run('start', { focus: focus.value, hours: Number(hours.value) })
  }
  body.onclick = (event) => {
    const action = event.target.closest('[data-duty]')?.dataset.duty
    if (!action || body.hasAttribute('aria-busy')) return
    if (action === 'stop')
      return render(`<b>Stop project review?</b>
        <p>This clears the schedule and any finding. Restarting keeps the current check count.</p>
        <div class="duty-row">${button('cancel', 'Cancel')}${button('retire', 'Stop review', 'primary')}</div>`)
    if (action === 'cancel') return show()
    run(action)
  }
  run('status')
}
