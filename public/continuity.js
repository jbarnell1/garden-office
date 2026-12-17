import { conversationLimits, providers, validMessage, validProvider } from './contracts-conversation.js'
import { checkpointText, reviewWindow, sections } from './handover-note.js'
import { isOpaque } from './contracts-identity.js'
import { completedExchange } from './contracts-checkpoint.js'
import { sameReply } from './contracts-turn.js'
import { hosts } from './core.js'
import { esc } from './studio-ui.js'
import { passChoice } from './pass-preference.js'

const limit = conversationLimits.handover
const validNote = (text) => validMessage(text, limit)

// A context sample describes one conversation window. It never says how
// many requests this account can make or when a weekly allowance resets.
export function contextReading(usage) {
  if (
    !usage ||
    !Number.isSafeInteger(usage.tokens) ||
    usage.tokens < 0 ||
    !Number.isSafeInteger(usage.limit) ||
    usage.limit < 1
  )
    return
  const remaining = usage.limit - usage.tokens
  const left = Math.max(0, Math.round((100 * remaining) / usage.limit))
  return {
    label: (remaining > 0 && left === 0 ? '<1' : left) + '% context left',
    description:
      usage.tokens.toLocaleString() + ' of ' + usage.limit.toLocaleString() + ' context tokens used',
    low: remaining >= 0 && remaining / usage.limit <= 0.15,
  }
}

export function passLabel(row) {
  if (!validProvider(row.previousProvider)) return ''
  return (row.passPending ? 'Sending note from ' : 'Passed from ') + hosts[row.previousProvider]
}

export function providerReading(session) {
  const evidence = session?.providerLimit
  if (session?.state !== 'error' || !['usage', 'rate'].includes(evidence?.kind)) return
  const label = evidence.kind === 'usage' ? 'Usage limit reported' : 'Rate limit reported'
  const at = evidence.resetAt
  const reset =
    Number.isSafeInteger(at) && at > Date.now() && at < 8640000000000000
      ? ' · Resets ' + new Date(at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
      : ''
  return {
    label: label + reset,
    description: 'Reported by the provider for this turn. Check your account for availability.',
  }
}

function sameCheckpoint(source, current) {
  return (
    !!current &&
    !current.missing &&
    isOpaque(source?.checkpoint) &&
    source.checkpoint === current.checkpoint &&
    source.state === current.state &&
    !source.hasReply &&
    !current.hasReply &&
    (source.state === 'idle' || (!!providerReading(source) && !!providerReading(current))) &&
    !!source.id &&
    source.id === current.id &&
    !!source.session &&
    source.session === current.session &&
    !!source.turn &&
    source.turn === current.turn
  )
}

export function sameDeskReply(source, current) {
  return (
    (source?.checkpoint ? sameCheckpoint(source, current) : sameReply(source, current)) &&
    !current.team &&
    !current.passPending &&
    source.provider === current.provider &&
    source.tree === current.tree &&
    source.seat === current.seat &&
    source.character === current.character
  )
}

export function canPass(session, draft) {
  return (
    validProvider(session?.provider) &&
    sameDeskReply(session, session) &&
    draft.id === session.id &&
    session.staged === 0 &&
    !session.prompts?.length &&
    !draft.text &&
    !draft.files.length &&
    !draft.pending &&
    !draft.question &&
    !draft.answered.size
  )
}

export function handoverNote(session) {
  if (!sameDeskReply(session, session) || !validProvider(session.provider)) return ''
  if (!session.checkpoint) return completedExchange(session)
  if (!validNote(session.checkpointNote)) return ''
  const text =
    'Reference only. The next turn stopped. Inspect current work before acting. Do not repeat prior actions.\n\n' +
    session.checkpointNote
  return validNote(text) ? text : ''
}

function markup(source, experiments) {
  const reading = contextReading(source.usage)
  return `<section id="desk-pass" class="chat-setup">
    <strong>${esc(source.name)} · Desk ${esc(source.seat)} · ${esc(hosts[source.provider])}</strong>
    ${reading?.low ? `<small data-pass-context>${esc(reading.label)} in this conversation. Your weekly plan usage is separate. You can also stay with this provider.</small>` : ''}
    ${source.checkpoint ? '<small data-pass-recovery>From the last completed exchange. The later turn stopped and may have changed files. Check the work before continuing.</small>' : ''}
    <small>Start a fresh conversation in the same folder. Only this note carries over. Attachments, approvals and chat history stay behind.</small>
    <label>Next provider<select data-pass-provider autocomplete="off" disabled></select></label>
    <div data-pass-fallback hidden>
      <small data-pass-preference role="status"></small>
      <button type="button" data-pass-forget>Forget preference</button>
      <button type="button" data-pass-prefer></button>
    </div>
    <label>Handover note<textarea data-pass-note rows="6" placeholder="Goal, constraints and next step" autocomplete="off" spellcheck="false" maxlength="${limit}" aria-describedby="pass-help"></textarea></label>
    <details data-pass-guide>
      <summary>Add a checkpoint</summary>
      <small>Optional · Fill in just the parts that matter.</small>
      ${sections.map(([key, title, hint]) => `<label>${title}<textarea data-pass-${key} rows="2" placeholder="${hint}" autocomplete="off" spellcheck="false" maxlength="${limit}"></textarea></label>`).join('')}
      ${
        experiments.length
          ? `<div data-pass-plans>
        <label>Plan a test with Iris<select data-pass-finding>
          ${experiments.map(({ label }, i) => `<option value="${i}">${esc(label)}</option>`).join('')}
        </select></label>
        <small id="pass-scope">Request one planning reply. Provider permissions still apply.</small>
        <button type="button" class="secondary" data-pass-insert aria-describedby="pass-scope">Fill next step</button>
      </div>`
          : ''
      }
    </details>
    <small id="pass-help"></small>
    <div data-pass-export hidden>
      <button type="button" class="secondary" data-pass-copy aria-describedby="pass-privacy">Copy note</button>
      <small id="pass-privacy">Your clipboard may sync across devices.</small>
      <small data-pass-copied role="status"></small>
    </div>
    <label class="chat-save"><input type="checkbox" data-pass-remember autocomplete="off">Keep a local link in Recent</label>
    <button type="button" class="primary" data-pass-preview disabled>Review handover</button>
    <section data-pass-review hidden class="chat-review">
      <div><small>Working folder</small><code data-pass-folder></code></div>
      <div><small>Application</small><code data-pass-binary></code></div>
      <p>Connecting replaces the current session. Project settings and hooks may run. Sending can use your plan, run commands and change files under the new provider’s rules.</p>
      <small data-pass-claude hidden>Claude Code’s noninteractive mode skips its usual folder trust dialog.</small>
      <small data-pass-copilot hidden>GitHub Copilot CLI · ACP preview. Use a signed-in CLI.</small>
      <small data-pass-timeout role="status" hidden>Review expired. Your note is unchanged. Review again to check the provider and folder.</small>
      <label class="chat-save"><input type="checkbox" autocomplete="off" data-pass-trust>${source.checkpoint ? 'I checked for partial work and trust this folder and application.' : 'I trust this folder and application for this handover.'}</label>
      <div class="between">
        <button type="button" class="secondary" data-pass-back>Back</button>
        <button type="button" class="primary" data-pass-send disabled>Pass and send</button>
        <button type="button" class="primary" data-pass-renew hidden>Review again</button>
      </div>
    </section>
    <small data-pass-status role="status"></small>
    <button type="button" class="secondary" data-pass-check hidden>Check Conversations</button>
  </section>`
}

export async function passDesk({
  source,
  request,
  checkpoint,
  experiments = [],
  check,
  modal,
  sheet,
  current,
  call,
  opened,
}) {
  if (!current() || modal.open) return
  const { id, turn } = source
  sheet(source.checkpoint ? 'Recover checkpoint' : 'Pass the desk', markup(source, experiments))
  const root = modal.querySelector('#desk-pass')
  const field = (key) => root.querySelector('[data-pass-' + key + ']')
  const provider = field('provider'),
    note = field('note'),
    remember = field('remember')
  const preview = field('preview'),
    review = field('review'),
    back = field('back')
  const trust = field('trust'),
    send = field('send'),
    renew = field('renew'),
    status = field('status')
  const copy = field('copy'),
    copied = field('copied')
  const visible = () => modal.open && root.isConnected
  let choices = [],
    receipt,
    busy = false
  // Release a preview by its original identity only. If the sheet is
  // replaced, a late response still belongs to this sheet, never its successor.
  const withdraw = (confirm) => {
    if (!confirm) return
    call({ action: 'withdrawPass', id, turn, confirm }).catch(() => {
      // Already consumed, offline or gone. The server also expires previews.
    })
  }
  function abandon() {
    const unused = receipt
    clearTimeout(unused?.timer)
    receipt = undefined
    trust.checked = false
    withdraw(unused?.confirm)
  }
  function dispose() {
    if (visible()) return
    removed.disconnect()
    modal.removeEventListener('close', dispose)
    window.removeEventListener('pagehide', leave)
    abandon()
    root.remove()
  }
  function leave() {
    if (visible()) modal.close()
    dispose()
  }
  const removed = new MutationObserver(dispose)
  removed.observe(root.parentElement, { childList: true })
  modal.addEventListener('close', dispose)
  window.addEventListener('pagehide', leave)
  const report = (message) => {
    if (!visible()) return
    status.textContent = message
    if (message) status.scrollIntoView({ block: 'nearest' })
  }
  const fallback = passChoice({ source, field, fresh, refresh: sync, request })
  const guide = field('guide')
  const inputs = [['note', note], ...sections.map(([key]) => [key, field(key)])]
  const values = () => Object.fromEntries(inputs.map(([key, el]) => [key, el.value]))
  const next = field('next')
  const insert = field('insert')
  const saved = checkpoint.read(source)
  note.value = saved?.note ?? handoverNote(source)
  if (saved) {
    for (const [key] of sections) field(key).value = saved[key]
    guide.open = sections.some(([key]) => saved[key])
  }
  const help = root.querySelector('#pass-help')
  const hint = note.value
    ? 'Remove private details. Edits stay here while this reply is open.'
    : 'Write a short note. Long replies and exchanges with files are left out.'
  let original
  const matches = () =>
    receipt?.confirm &&
    note.value === receipt.text &&
    provider.value === receipt.provider &&
    remember.checked === receipt.remember
  function sync() {
    fallback.sync(busy || !!receipt)
    provider.disabled = remember.disabled = busy || !!receipt || fallback.saving || !choices.length
    for (const [, el] of inputs) el.readOnly = busy || !!receipt
    if (!review.hidden) preview.disabled = true
    else {
      const text = checkpointText(values())
      help.textContent =
        (text.length > limit ? 'Shorten the combined note.' : hint) + ' ' + text.length + ' / ' + limit
      preview.disabled = busy || fallback.saving || !validNote(text) || !choices.includes(provider.value)
    }
    if (insert) {
      insert.disabled = field('finding').disabled = busy || !!receipt || !!next.value
      field('plans').hidden = !!next.value
    }
    field('export').hidden = !receipt
    if (!receipt) copied.textContent = ''
    back.disabled = busy
    trust.disabled = busy || !receipt?.confirm
    send.hidden = !!receipt && !receipt.confirm
    renew.hidden = field('timeout').hidden = !send.hidden
    trust.closest('label').hidden = send.hidden
    send.disabled = busy || !trust.checked || !matches()
  }
  // Copy only the text in this review, even after its send approval expires.
  // Clipboard permission may settle after a new preview replaces this one.
  copy.onclick = async () => {
    const reviewed = receipt
    const sameNote = () => visible() && reviewed === receipt && note.value === reviewed.text
    if (!reviewed || reviewed.copying || !sameNote()) return
    reviewed.copying = true
    copied.textContent = ''
    try {
      await navigator.clipboard.writeText(reviewed.text)
      if (sameNote()) copied.textContent = 'Note copied.'
    } catch {
      if (!sameNote()) return
      note.focus()
      note.select()
      copied.textContent = 'Copy the selected note using your device’s Copy command.'
    } finally {
      reviewed.copying = false
    }
  }
  function expire(reviewed) {
    if (!visible() || !reviewed?.confirm || reviewed !== receipt) return
    const refocus = [trust, send].includes(document.activeElement)
    clearTimeout(reviewed.timer)
    withdraw(reviewed.confirm)
    reviewed.confirm = undefined
    trust.checked = false
    sync()
    if (refocus) renew.focus()
  }
  function fresh() {
    if (!visible()) return false
    if (current()) return true
    abandon()
    choices = []
    sync()
    report('The desk changed. Copy your note if needed, then check the latest conversation.')
    return false
  }
  for (const input of [provider, remember, trust]) input.oninput = sync
  for (const [, el] of inputs)
    el.oninput = () => {
      if (!busy && !receipt && current()) checkpoint.save(source, values())
      sync()
    }
  sync()
  root.onkeydown = (event) => {
    if (event.repeat && event.key === 'Enter' && event.target.closest('button')) event.preventDefault()
  }

  if (insert)
    insert.onclick = async () => {
      const choice = experiments[field('finding').value]
      if (!choice || busy || receipt || next.value || !fresh()) return
      busy = true
      sync()
      report('Checking the saved release…')
      try {
        const text = await choice.resolve()
        if (!fresh()) return
        if (!text) return report('The finding changed. Reopen the handover to check the latest ideas.')
        if (next.value || experiments[field('finding').value] !== choice)
          return report('Review the next step again.')
        if (!validNote(checkpointText({ ...values(), next: text })))
          return report('Shorten the note to fit this plan. Your edits are unchanged.')
        next.value = text
        checkpoint.save(source, values())
        report('')
        next.focus()
        next.scrollTop = 0
      } catch {
        report('Couldn’t verify this release. Your edits are unchanged.')
      } finally {
        busy = false
        sync()
      }
    }
  preview.onclick = async () => {
    if (
      busy ||
      preview.disabled ||
      receipt ||
      !fresh() ||
      !validNote(checkpointText(values())) ||
      !choices.includes(provider.value)
    )
      return
    const proposed = { provider: provider.value, text: checkpointText(values()), remember: remember.checked }
    busy = true
    sync()
    report('Checking the provider and folder…')
    let unused
    const remaining = reviewWindow()
    try {
      const result = await call({
        action: 'previewPass',
        id,
        turn,
        ...(source.checkpoint && { recover: source.checkpoint }),
        ...proposed,
      })
      if (result.status === 'preview' && isOpaque(result.confirm)) unused = result.confirm
      if (!fresh()) return
      if (!unused || result.provider !== proposed.provider || !result.folder || !result.binary)
        throw Error('Unable to verify the provider and folder.')
      if (
        checkpointText(values()) !== proposed.text ||
        provider.value !== proposed.provider ||
        remember.checked !== proposed.remember
      )
        throw Error('The note or provider changed. Review it again.')
      const { validForMs } = result
      const left = () => remaining(validForMs)
      if (!left()) throw Error('Review expired. Your edits are unchanged. Review the handover again.')
      original = note.value
      note.value = proposed.text
      guide.hidden = true
      const reviewed = { ...proposed, confirm: unused, left }
      receipt = reviewed
      reviewed.timer = setTimeout(() => expire(reviewed), Math.ceil(left()))
      unused = undefined
      field('folder').textContent = result.folder
      field('binary').textContent = result.binary
      field('claude').hidden = result.provider !== 'claude'
      field('copilot').hidden = result.provider !== 'copilot'
      preview.hidden = true
      review.hidden = false
      trust.checked = false
      help.textContent = 'This is the exact note for ' + hosts[result.provider] + '.'
      report('')
      modal.scrollTop = note.scrollTop = 0
    } catch (error) {
      report(error.message)
    } finally {
      withdraw(unused)
      busy = false
      sync()
    }
    if (receipt && visible()) note.focus({ preventScroll: true })
  }
  function edit(focus = note) {
    note.value = original
    guide.hidden = false
    abandon()
    review.hidden = true
    preview.hidden = false
    report('')
    sync()
    modal.scrollTop = 0
    focus.focus({ preventScroll: true })
  }
  back.onclick = () => {
    if (!busy && receipt && fresh()) edit()
  }
  renew.onclick = () => {
    if (busy || !receipt || receipt.confirm || !fresh()) return
    edit()
    preview.click()
  }
  send.onclick = async () => {
    if (busy || send.disabled || !trust.checked || !matches() || !fresh()) return
    if (!receipt.left()) return expire(receipt)
    const { confirm } = receipt
    clearTimeout(receipt.timer)
    checkpoint.clear()
    // Consume consent before awaiting the request. Even an ambiguous outcome
    // must never leave a reusable send button in an old dialog.
    receipt = undefined
    busy = true
    trust.checked = false
    sync()
    report('Sending the note. Closing this window won’t cancel it. You can check Conversations.')
    try {
      const result = await call({ action: 'pass', confirm, trusted: true })
      if (!visible()) return
      if (result?.status === 'notStarted' && current()) {
        busy = false
        edit(preview)
        checkpoint.save(source, values())
        const reason =
          result.reason === 'reviewExpired'
            ? 'Review expired during setup.'
            : 'The new provider could not start.'
        report(reason + ' No note was sent. Review the handover again to continue.')
        return
      }
      if (result?.status !== 'ok' || !isOpaque(result.id) || result.id === source.id)
        throw Error('Check Conversations before trying again. Nothing will be retried.')
      modal.close()
      opened(result.id)
    } catch (error) {
      send.disabled = trust.disabled = back.disabled = true
      if (!visible()) return
      const button = field('check')
      button.hidden = false
      button.onclick = () => {
        if (visible()) check()
      }
      report(error.message)
      button.focus()
    }
  }
  status.textContent = 'Checking available providers…'
  modal.scrollTop = 0
  try {
    const catalog = await call({ action: 'catalog' })
    if (!fresh()) return
    const row = catalog.rows.find((r) => r.id === source.id)
    if (!sameDeskReply(source, row)) throw Error('The conversation changed. Check the latest reply.')
    const available = providers.filter((id) => id !== source.provider && catalog.installed.includes(id))
    const preferred = await fallback.load(available)
    if (!fresh()) return
    choices = available
    provider.add(new Option('Choose a provider', ''))
    for (const id of choices) provider.add(new Option(hosts[id], id))
    provider.value = preferred
    report(choices.length ? '' : 'No other supported provider is installed.')
    sync()
  } catch (error) {
    report(error.message)
  }
}
