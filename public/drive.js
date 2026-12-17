import { boardPrompt, driveClient, driveProblem } from './drive-client.js'
import { esc, icon } from './studio-ui.js'
import { zoneNames } from './architect.js'

const tail = (text) => (text.length > 210 ? '…' + text.slice(-209) : text)
const label = { start: 'Invite someone', send: 'Send message', stop: 'Send home' }
const role = {
  planning: 'Coordinate the work and collect decisions.',
  review: 'Review the change independently and flag unresolved risks.',
  intake: 'Summarize the request and clarify the next step.',
  studio: 'Work on one task at a time and report the result.',
  github: 'Check the change and report the review status.',
  teams: 'Summarize progress and identify who needs to respond.',
}

export function deskControls({ sheet, modal, changed, context, onStart, onBoard, api, invalidate }) {
  const client = driveClient(() => {
    if (!client.active) reset()
    changed()
  })
  const caption = document.getElementById('desk-caption')
  const output = caption.querySelector('span')
  const drafts = new Map()
  let owner, operation, directSession, reading
  const current = () => context().available && client.active
  function hideCaption() {
    owner = undefined
    output.textContent = ''
    caption.hidden = true
  }
  function clear() {
    directSession = undefined
    reading?.abort()
    hideCaption()
  }
  caption.querySelector('button').onclick = hideCaption
  function say(session, who, text) {
    if (!current() || !client.get(session)) return
    owner = session
    output.textContent = who + ' · ' + tail(text)
    caption.hidden = false
    invalidate()
  }
  function position(pair, points, visible) {
    if (!owner) return
    const spot = points?.[pair.findIndex((p) => p?.id === owner)]
    caption.hidden = !visible || !spot || spot.opacity < 0.4
    if (!caption.hidden) {
      const room = caption.parentElement
      const margin = caption.offsetWidth / 2 + 8
      caption.style.left = Math.max(margin, Math.min(room.clientWidth - margin, spot.left)) + 'px'
      caption.style.top =
        Math.max(caption.offsetHeight + 62, Math.min(room.clientHeight - 68, spot.top - 12)) + 'px'
    }
  }
  function reset() {
    operation?.abort()
    if (modal.open && modal.querySelector('#drive-invite, #drive-review')) modal.close()
    clear()
    drafts.clear()
  }
  const grant = async (button, notice) => {
    const enable = !client.enabled
    button.disabled = true
    const result = await client.enable(enable)
    button.disabled = false
    if (result.status !== 'ok') {
      notice.textContent = driveProblem(result.status)
      return
    }
    return client.enabled
  }
  function setup(root) {
    root.innerHTML = `<b>Background sessions</b>
      <p>Invite and message Claude Code from this project until you close its server. You can also connect an existing worker at their desk. Claude handles approvals and billing.</p>
      <div><small data-drive-note></small><button type="button" data-drive-toggle></button></div>`
    const button = root.querySelector('button')
    const notice = root.querySelector('small')
    const paint = () => {
      button.textContent = client.enabled ? 'Turn off' : 'Allow invitations'
      notice.textContent = client.enabled
        ? 'Turning off forgets controls. Sessions keep running.'
        : 'Off · Local to this project'
    }
    paint()
    button.onclick = async () => {
      const enabled = await grant(button, notice)
      if (button.isConnected && enabled !== undefined) paint()
    }
  }
  function review(body, { seat, board = false, after } = {}) {
    if (!current() || operation) return
    const controller = new AbortController()
    operation = controller
    const { signal } = controller
    const name =
      body.action === 'stop' && client.get(body.session)?.external ? 'Stop session' : label[body.action]
    sheet(
      name,
      `<section id="drive-review" class="drive-sheet">
      <p data-message role="status">Preparing a local preview…</p>
      <pre hidden></pre><small></small><div class="between">
      <button class="secondary" data-cancel>Cancel</button>
      <button class="primary" data-confirm disabled>${name}</button></div></section>`,
    )
    const view = document.getElementById('drive-review')
    const note = view.querySelector('[data-message]')
    const code = view.querySelector('pre')
    const submit = view.querySelector('[data-confirm]')
    const cancel = view.querySelector('[data-cancel]')
    const active = () => view.isConnected && modal.open && !signal.aborted && current()
    const cleanup = () => {
      controller.abort()
      if (operation === controller) operation = null
      code.textContent = ''
      submit.onclick = null
    }
    modal.addEventListener('close', cleanup, { once: true })
    cancel.onclick = () => modal.close()
    const problem = (result) => {
      note.textContent = driveProblem(result.status)
      if (result.attach) note.textContent += ' · ' + result.attach
      cancel.textContent = 'Close'
      submit.hidden = true
      code.textContent = ''
      code.hidden = true
    }
    client.send(body, signal).then((result) => {
      if (!active()) return
      if (result.status !== 'preview') return problem(result)
      const target = context().trees.find((t) => t.id === body.tree)?.label ?? 'Current folder'
      note.textContent =
        body.action === 'start'
          ? target + ' · Review the first message and command.'
          : body.action === 'stop'
            ? 'Stop this background session in Claude Code?'
            : 'Review the message and command.'
      code.hidden = false
      code.textContent = result.command
      view.querySelector('small').textContent =
        body.action === 'stop'
          ? 'Pending messages for this session will be cancelled.'
          : 'Arguments go directly to Claude Code. Your host can retain messages and run tools, including Git operations, under its own settings. The command may be visible to other processes.'
      // Quick send is opt-in for this visit only. Match the entire reviewed
      // command apart from the last argument, including the binary and UUID.
      const eligible = body.action === 'send' && !board && context().selected === body.session
      const command = eligible ? JSON.stringify(JSON.parse(result.command).slice(0, -1)) : null
      const quick = eligible && directSession?.command === command && directSession?.id === body.session
      if (eligible && !quick) {
        submit.parentElement.insertAdjacentHTML(
          'beforebegin',
          '<label class="drive-option"><input type="checkbox" data-direct> Send later messages with Enter during this visit</label>',
        )
      }
      submit.disabled = false
      submit.onclick = async () => {
        if (!active() || submit.disabled) return
        if (body.action === 'start' && !context().vacant(seat)) {
          problem({ status: 'changed' })
          note.textContent = 'This seat is now occupied. Choose another desk.'
          return
        }
        reading?.abort()
        submit.disabled = true
        submit.onclick = null
        cancel.textContent = 'Cancel request'
        note.textContent =
          body.action === 'send'
            ? 'Waiting for an idle session. Keep this open for up to two minutes.'
            : 'Checking with Claude Code…'
        const done = await client.send({ ...body, confirm: result.confirm }, signal)
        if (!active()) return
        if (done.status !== 'ok') return problem(done)
        if (eligible && view.querySelector('[data-direct]')?.checked)
          directSession = { id: done.session, command }
        client.accept(body.action, done, seat)
        if (body.action === 'stop') {
          drafts.delete(done.session)
          clear()
        } else {
          say(done.session, 'You', body.text)
          drafts.delete(done.session)
          if (body.action === 'start') onStart(done.session, seat)
          if (board) onBoard(done.session)
        }
        after?.()
        modal.close()
      }
      if (quick) submit.onclick()
    })
  }
  function invite({ seat, zone }) {
    if (!context().available) return
    const { trees, git } = context()
    const sources = trees.length ? trees.filter((t) => !t.missing) : [{ label: 'Current folder', id: '' }]
    sheet(
      'Invite someone',
      `<section class="drive-sheet" id="drive-invite">
      <b>Claude Code · Desk ${seat} · ${esc(zoneNames[zone])}</b>
      <section class="drive-consent" ${client.enabled ? 'hidden' : ''}>
      <p>Invitations are off. Let this project start and message its own background sessions until the server closes. Change this in Connect a host.</p>
      <button class="primary" data-drive-toggle>Allow invitations</button><small role="status"></small></section>
      <form autocomplete="off" ${client.enabled ? '' : 'hidden'}>
      <label>Checkout<select name="tree">${sources.map((t) => `<option value="${esc(t.id)}">${esc(t.label)}</option>`).join('')}</select></label>
      ${git ? '<label class="drive-option"><input type="checkbox" name="worktree"> Ask Claude for a new Git worktree</label>' : ''}
      <label>Session name (optional)<input name="nickname" maxlength="32" placeholder="e.g. Finch" spellcheck="false"></label>
      <label>First message<input name="line" required maxlength="2000" spellcheck="false" placeholder="What should we work on?"></label>
      <label class="drive-option"><input type="checkbox" name="role"><span>Include this role sentence<small data-role></small></span></label>
      <small>Claude Code can use your account, create a worktree and run Git commands. Approvals stay in Claude Code.</small>
      <p role="status"></p><button class="primary" ${sources.length ? '' : 'disabled'}>Review invitation</button></form></section>`,
    )
    const root = document.getElementById('drive-invite')
    const consent = root.querySelector('.drive-consent')
    const form = root.querySelector('form')
    const open = () => {
      consent.hidden = true
      form.hidden = false
      form.elements.line.focus()
    }
    consent.querySelector('button').onclick = async (e) => {
      if ((await grant(e.currentTarget, consent.querySelector('small'))) && root.isConnected && modal.open)
        open()
    }
    if (client.enabled) open()
    const voice = form.querySelector('[data-role]')
    voice.textContent = role[zone] ?? role.studio
    form.elements.role.onchange = async () => {
      if (!form.elements.role.checked) return
      try {
        const rec = await api('plan?size=' + Math.min(50, Math.max(seat, context().size)))
        const picked = rec.roles?.[seat - 1]
        if (picked?.room === zone && picked.voice && !/[\r\n]/.test(picked.voice))
          voice.textContent = picked.voice
      } catch {}
    }
    form.onsubmit = (e) => {
      e.preventDefault()
      const fields = form.elements
      const text = (fields.role.checked ? voice.textContent + ' ' : '') + fields.line.value.trim()
      const name = fields.nickname.value.trim()
      const status = form.querySelector('[role=status]')
      if (!fields.line.value.trim() || text.length > 2000)
        return (status.textContent = 'Use 1 to 2,000 characters including the role.')
      if (name && !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name))
        return (status.textContent =
          'Start with a letter or number. Use spaces, dots, dashes or underscores.')
      if (!context().vacant(seat))
        return (status.textContent = 'This seat is now occupied. Choose another desk.')
      review(
        {
          action: 'start',
          tree: fields.tree.value || null,
          text,
          ...(name && { name }),
          ...(fields.worktree?.checked && { worktree: true }),
        },
        { seat },
      )
    }
  }
  function bindProfile(root, person) {
    const id = person.id
    const worker = current() && client.get(id)
    if (directSession && directSession.id !== id) clear()
    if (!worker) return
    const form = root.querySelector('.drive-compose')
    if (!form) return
    const line = form.elements.line
    const status = form.querySelector('[role=status]')
    const latest = form.querySelector('[data-output]')
    if (directSession?.id === id) {
      const submit = form.querySelector('.primary')
      submit.title = submit.ariaLabel = 'Send message'
      status.textContent = 'Enter sends to Claude Code. Close the profile to reset.'
    }
    line.value = drafts.get(id) ?? ''
    line.oninput = () => drafts.set(id, line.value)
    form.onsubmit = (e) => {
      e.preventDefault()
      if (!line.value.trim() || line.disabled || !current()) return
      review(
        { action: 'send', session: id, text: line.value.trim() },
        {
          after: () => {
            line.value = ''
            if (context().selected === id) {
              const live = document.querySelector('.drive-compose input')
              if (live) live.value = ''
            }
          },
        },
      )
    }
    form.querySelector('[data-stop]').onclick = () => review({ action: 'stop', session: id })
    const release = form.querySelector('[data-release]')
    if (release)
      release.onclick = async () => {
        if (!current() || context().selected !== id) return
        release.disabled = true
        clear()
        const result = await client.release(id)
        if (result.status === 'ok') drafts.delete(id)
        else {
          release.disabled = false
          status.textContent = driveProblem(result.status)
        }
      }
    latest.onclick = async () => {
      latest.disabled = true
      reading?.abort()
      const controller = new AbortController()
      reading = controller
      const result = await client.send({ action: 'answer', session: id }, controller.signal)
      latest.disabled = false
      if (controller.signal.aborted || !current() || context().selected !== id) return
      reading = undefined
      if (result.status !== 'ok') status.textContent = driveProblem(result.status)
      else say(id, 'Latest output', result.caption || 'No recent output.')
    }
  }
  return {
    client,
    setup,
    invite,
    bindProfile,
    position,
    clear,
    reset,
    brief: (id) => review({ action: 'send', session: id, text: boardPrompt }, { board: true }),
  }
}

export function compose(worker) {
  const blocked = ['waiting', 'unavailable', 'end'].includes(worker.type)
  return `<form class="drive-compose" autocomplete="off">
    <div class="drive-row"><input aria-label="Say something" name="line" maxlength="2000" spellcheck="false" placeholder="Say something" required ${blocked ? 'disabled' : ''}>
    <button class="primary" aria-label="Review message" title="Review message" ${blocked ? 'disabled' : ''}>${icon('chevron-right')}</button></div>
    <div class="drive-links"><button data-output type="button" ${worker.type === 'idle' ? '' : 'disabled'}>Latest output</button>${worker.external ? '<button data-release type="button" title="Leave Claude running">Disconnect</button>' : ''}<button data-stop type="button">${worker.external ? 'Stop session' : 'Send home'}</button></div>
    <small role="status">${worker.type === 'waiting' ? 'Respond in Claude Code.' : worker.type === 'working' ? 'Working · Messages wait until idle.' : 'Output may include tool text.'}</small>
    <details><summary>Open in terminal</summary><code>${esc(worker.attach)}</code></details>
  </form>`
}
