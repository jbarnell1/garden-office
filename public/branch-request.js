import { branchBases, branchStep } from './branch-step.js'
import { permissionText } from './conversation.js'
import { icon } from './studio-ui.js'

function render(root, data, bases, name, send) {
  root.innerHTML = `<div class="br-fields">
    <label>Local base branch<select autocomplete="off"></select></label>
    <label>New branch
      <span><code>garden/</code><input type="text" autocomplete="off" autocorrect="off" autocapitalize="none"
        spellcheck="false" placeholder="reading-room" aria-describedby="br-guide br-problem"></span>
    </label>
  </div>
  <small id="br-guide">Use 1–40 lowercase letters or digits, with single hyphens between words.</small>
  <small id="br-problem" role="status"></small>
  <section hidden>
    <div class="cr-revision">
      <b>New folder</b><code data-branch-folder></code>
      <small>Beside this checkout unless policy specifies an approved worktree location. The provider may ask for permission.</small>
    </div>
    <strong></strong>
    <pre tabindex="0" aria-label="Exact worktree request"></pre>
    <small>Once the worker confirms creation, connect the folder in Worktrees &amp; tickets. This desk stays here.</small>
    <label class="chat-save"><input type="checkbox" autocomplete="off">I reviewed this request and approve creating one worktree.</label>
    <button type="button" class="primary" disabled>Request a worktree</button>
  </section>`
  const get = (s) => root.querySelector(s)
  const base = get('select')
  for (const row of bases) base.add(new Option(row.ref + ' · ' + row.head.slice(0, 12), row.ref))
  const input = get('[type=text]')
  const problem = get('#br-problem')
  const review = get('section')
  const preview = get('pre')
  const confirm = get('[type=checkbox]')
  const request = get('button')
  get('strong').textContent = 'Exact request to ' + permissionText(name)
  const current = () => branchStep(data, base.value, 'garden/' + input.value)
  function update() {
    const step = current()
    const invalid = !!input.value && !step
    input.setAttribute('aria-invalid', String(invalid))
    problem.textContent = invalid ? 'Choose a valid, unused name. This one is unavailable.' : ''
    review.hidden = !step
    get('[data-branch-folder]').textContent = step ? 'garden-' + input.value : ''
    preview.textContent = step?.text ?? ''
    confirm.checked = false
    request.disabled = true
  }
  input.oninput = base.onchange = update
  confirm.onchange = () => {
    request.disabled = !confirm.checked || !current()
  }
  request.onclick = () => {
    const step = current()
    if (
      !step ||
      step.text !== preview.textContent ||
      !confirm.checked ||
      request.disabled ||
      !root.contains(request)
    )
      return
    send(step)
  }
  update()
}

// No branch inspection before disclosure. Closing or refreshing discards consent.
export function mountBranch({ root, name, read, send }) {
  root.innerHTML = `<details class="br-panel">
    <summary data-branch-open aria-controls="branch-review">${icon('git-branch', 16)} Prepare a separate worktree ${icon('chevron-down', 16)}</summary>
    <div id="branch-review">
      <div class="cr-top"><small>Start from a local commit. Uncommitted edits stay here.</small>
        <button type="button" data-branch-refresh>${icon('refresh-cw', 15)} Refresh</button></div>
      <small data-branch-status role="status"></small>
      <div data-branch-fields></div>
    </div>
  </details>`
  const panel = root.querySelector('details')
  const content = root.querySelector('[data-branch-fields]')
  const note = root.querySelector('[data-branch-status]')
  const refresh = root.querySelector('[data-branch-refresh]')
  const active = () => panel.isConnected && panel.closest('dialog')?.open && panel.open
  let busy = false
  async function perform(body) {
    if (!active() || busy) return
    busy = refresh.disabled = true
    content.replaceChildren()
    note.textContent = body ? 'Rechecking the base…' : 'Reading local branches…'
    try {
      if (body) {
        const result = await send(body)
        if (active())
          note.textContent =
            result?.status === 'ok'
              ? 'Request submitted to ' +
                permissionText(name) +
                '. Check the worker’s reply before connecting the folder in Worktrees & tickets.'
              : 'Submission was not confirmed. Check the desk before trying again.'
      } else {
        const data = await read()
        if (!active()) return
        const bases = branchBases(data)
        note.textContent = bases.length ? '' : 'No eligible local branches available.'
        if (bases.length) render(content, data, bases, name, perform)
      }
    } catch (error) {
      if (active())
        note.textContent =
          error?.message || 'Could not confirm this request. Check the desk before trying again.'
    } finally {
      busy = refresh.disabled = false
      if (active() && document.activeElement === document.body) refresh.focus({ preventScroll: true })
    }
  }
  panel.ontoggle = () => {
    if (panel.open) perform()
    else content.replaceChildren()
  }
  refresh.onclick = () => perform()
}
