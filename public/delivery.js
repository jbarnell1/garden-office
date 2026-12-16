import { drawPatch } from './change-review.js'
import { permissionText } from './conversation.js'
import { deliveryStep } from './delivery-request.js'
import { icon } from './studio-ui.js'
export { deliveryStep }

const reasons = {
  changed: 'The checkout changed. Inspect it again before requesting a step.',
  unsupported: 'This checkout, branch or patch cannot be reviewed for delivery.',
  unavailable: 'Delivery information is unavailable for this desk.',
  dirty:
    'For a local commit, stage the complete tracked change first. Publishing needs a clean checkout. Resolve conflicts and set aside untracked files.',
  tooLarge: 'This patch exceeds the review limit. Review it in your Git client.',
  destination: 'Could not confirm one eligible GitHub origin and branch from local tracking information.',
}
const steps = {
  commit: { title: 'Local commit', action: 'Request a local commit' },
  push: { title: 'Push one commit', action: 'Request a push' },
  pr: { title: 'Draft pull request', action: 'Request a draft PR' },
}

export function deliveryPayload(step, confirmed, destination) {
  if (!step || confirmed !== true || step.target !== destination) return
  return { expected: step.expected, text: step.text }
}

function review(root, data, step, name, submit) {
  const action = steps[step.operation]
  const publishing = !!step.target
  root.innerHTML = `<section class="dl-review">
    <div class="dl-target">
      <strong></strong><code></code><small></small>
    </div>
    <div class="dl-stats"><b></b><span class="cr-delta"><b></b><b></b></span></div>
    <div class="cr-patch" tabindex="0" role="region" aria-label="Reviewed patch, old and new line numbers"></div>
    <b class="dl-agent"></b>
    <pre tabindex="0" aria-label="Exact message to the worker"></pre>
    <p class="dl-notice"></p>
    ${
      publishing
        ? `<label>Type the exact GitHub destination<code class="dl-verify"></code>
      <input type="text" maxlength="304" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="none" aria-describedby="delivery-match"></label>
      <small id="delivery-match" aria-live="polite"></small>`
        : ''
    }
    <label class="chat-save"><input type="checkbox" autocomplete="off">I reviewed this patch and approve this one request.</label>
    <button type="button" class="primary" disabled></button>
  </section>`
  const get = (s) => root.querySelector(s)
  get('strong').textContent = action.title
  get('code').textContent = publishing ? 'github.com/' + step.target : data.branch
  get('small').textContent = publishing
    ? step.operation === 'pr'
      ? 'Draft · ' + data.branch + ' → ' + data.base
      : 'Origin · Same branch only · Verify base ' + data.base
    : 'Local branch · Staged tracked edits only'
  const { added, removed } = drawPatch(get('.cr-patch'), data.patch)
  get('.dl-stats b').textContent =
    (publishing ? 'HEAD patch' : 'Staged patch') + ' · ' + data.head.slice(0, 12)
  get('.cr-delta b').textContent = '+' + added
  get('.cr-delta b:last-child').textContent = '−' + removed
  get('.dl-agent').textContent = 'Exact request to ' + permissionText(name)
  get('pre').textContent = step.text
  get('.dl-notice').textContent =
    (publishing
      ? 'This can share code on GitHub and trigger automation. Local tracking data may be stale. The worker must check the live remote first. '
      : 'The worker can create one local commit. Project hooks may run. ') +
    'The provider controls permissions and execution. Review any prompts there or at the desk.'
  const destination = get('[type=text]')
  const confirm = get('[type=checkbox]')
  const request = get('button')
  request.textContent = action.action
  function payload() {
    return deliveryPayload(step, confirm.checked, destination?.value ?? '')
  }
  function check() {
    confirm.disabled = publishing && destination.value !== step.target
    if (destination) {
      const mismatch = !step.target.startsWith(destination.value)
      destination.setAttribute('aria-invalid', String(mismatch))
      get('#delivery-match').textContent = mismatch
        ? 'Match the spelling and case above.'
        : confirm.disabled
          ? ''
          : 'Destination matches.'
    }
    if (confirm.disabled) confirm.checked = false
    request.disabled = !payload()
  }
  if (destination) {
    get('.dl-verify').textContent = step.target
    destination.value = ''
    destination.oninput = check
  }
  confirm.checked = false
  confirm.onchange = check
  check()
  request.onclick = () => {
    const body = payload()
    if (!body || request.disabled || !root.contains(request) || get('pre').textContent !== body.text) return
    submit(body)
  }
}

// This is deliberately independent of the ordinary diff refresh. No read
// until opened, no polling, no retry and no automatic next delivery step.
export function mountDelivery({ root, read, send, name }) {
  root.innerHTML = `<section class="dl-panel">
    <button type="button" data-delivery-open aria-expanded="false" aria-controls="delivery-review">
      ${icon('git-branch', 16)} Check commit or publishing options ${icon('chevron-down', 16)}
    </button>
    <div id="delivery-review" hidden>
      <div class="dl-head"><small>Read-only check · One request per review</small>
        <button type="button" data-delivery-refresh>${icon('refresh-cw', 15)} Refresh</button></div>
      <small role="status"></small>
      <div data-delivery-content></div>
    </div>
  </section>`
  const get = (s) => root.querySelector(s)
  const toggle = get('[data-delivery-open]')
  const panel = get('#delivery-review')
  const refresh = get('[data-delivery-refresh]')
  const note = get('[role=status]')
  const content = get('[data-delivery-content]')
  const active = () => toggle.isConnected && toggle.closest('dialog')?.open && !panel.hidden
  let busy = false
  async function perform(body) {
    if (busy || !active()) return
    busy = refresh.disabled = toggle.disabled = true
    content.replaceChildren()
    note.textContent = body ? 'Rechecking this step…' : 'Inspecting the local checkout…'
    try {
      if (body) {
        const result = await send(body)
        if (!active()) return
        note.textContent =
          result?.status === 'ok'
            ? 'Request submitted to ' +
              permissionText(name) +
              '. Check the worker’s response for the outcome.'
            : 'The request was not confirmed. Check the desk before trying again.'
        return
      }
      const data = await read()
      if (!active()) return
      const step = deliveryStep(data)
      if (!step) {
        note.textContent = Object.hasOwn(reasons, data?.status) ? reasons[data.status] : reasons.unsupported
        return
      }
      note.textContent = ''
      review(content, data, step, name, perform)
    } catch (error) {
      if (active())
        note.textContent =
          error?.message || 'This step could not be confirmed. Check the desk before trying again.'
    } finally {
      busy = refresh.disabled = toggle.disabled = false
      if (active() && document.activeElement === document.body) refresh.focus({ preventScroll: true })
    }
  }
  toggle.onclick = () => {
    if (busy) return
    panel.hidden = !panel.hidden
    toggle.setAttribute('aria-expanded', String(!panel.hidden))
    if (panel.hidden) {
      content.replaceChildren()
      note.textContent = ''
    } else {
      toggle.scrollIntoView({ block: 'nearest' })
      perform()
    }
  }
  refresh.onclick = () => perform()
}
