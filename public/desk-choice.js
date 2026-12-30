import { driveProblem } from './drive-client.js'
import { bindReturn,otherWriterNote } from './desk-resume.js'
import { modeLabel, renderOptions } from './desk-options.js'
import { passLabel, providerReading } from './continuity.js'
import { chatMatches } from './contracts-search.js'
import { isOpaque } from './contracts-identity.js'
import { decisionLabel, sameDecision, sameRecovery } from './contracts-turn.js'
import { hosts, names } from './core.js'
import { esc, icon } from './studio-ui.js'
import { toolLimits, validTools } from './contracts-tools.js'
import {
  conversationLimits,
  conversationProblem,
  intakeTopic,
  providers,
  validSeat,
  validName,
} from './contracts-conversation.js'

export const providerName = (id) => (Object.hasOwn(hosts, id) ? hosts[id] : 'Agent')
const copilotPreview = 'GitHub Copilot CLI · ACP preview'
export const providerChoices = (installed) =>
  providers.filter((id) => id !== 'copilot' || installed.includes(id))

export { decisionLabel, sameDecision, sameReply } from './contracts-turn.js'

// Only the provider's live, actionable requests belong here. Use desk IDs,
// never names or the appearance of an observed worker.
export function waitingConversations(rows, current) {
  const waiting = rows.filter(decisionLabel).sort((a, b) => a.at - b.at)
  const next = waiting.findIndex((row) => row.id === current) + 1
  return [...waiting.slice(next), ...waiting.slice(0, next)]
}

export function chooseSeat(occupied, rows, preferred) {
  const free = (n) => !occupied.has(n) && !rows.some((row) => row.state !== 'closed' && row.seat === n)
  if (validSeat(preferred) && free(preferred)) return preferred
  for (let n = 1; n <= conversationLimits.seats; n++) if (free(n)) return n
}

export function nextName(occupied, seat) {
  const taken = new Set([...occupied.values()].map((p) => p.name))
  for (let i = 0; i < names.length; i++) {
    const candidate = names[(seat - 1 + i) % names.length]
    if (!taken.has(candidate)) return candidate
  }
  return 'Agent ' + seat
}

const changedThread = 'This saved conversation changed. Check Recent before resuming.'

// Keep the check in its own form so Enter never advances the trust flow.
const toolsPanel = `<details data-tools>
  <summary>Check work tools</summary>
  <form autocomplete="off">
    <label>Command names
      <input data-tool-names value="gh jira acli argocd grafana kubectl" autocomplete="off" autocapitalize="off"
        spellcheck="false" maxlength="${(toolLimits.length + 2) * toolLimits.count}" aria-describedby="tool-hint">
    </label>
    <small id="tool-hint">Up to ${toolLimits.count} names, separated by spaces or commas. Leave out paths, arguments and secrets.</small>
    <button type="submit" class="secondary" data-tool-check>Check visibility</button>
    <div data-tool-results role="status" aria-live="polite"></div>
    <small>Checks the office’s local PATH without running commands. Your agent may see different tools. Sign-in and permissions stay with your provider.</small>
  </form>
</details>`

function bindTools(root, call, active, signal) {
  const field = root.querySelector('[data-tool-names]')
  const button = root.querySelector('[data-tool-check]')
  const result = root.querySelector('[data-tool-results]')
  let revision = 0
  field.oninput = () => {
    revision++
    result.textContent = ''
  }
  field.form.onsubmit = async (event) => {
    event.preventDefault()
    if (!active() || button.disabled) return
    const names = field.value.trim().split(/[ ,]+/)
    if (!validTools(names)) {
      result.textContent = `Use 1–${toolLimits.count} distinct command names of up to ${toolLimits.length} letters, numbers, hyphens or underscores. Start with a letter or number.`
      return
    }
    const view = revision
    button.disabled = true
    result.textContent = 'Checking local tools…'
    try {
      const { visible } = await call({ action: 'tools', names }, signal)
      if (!active() || view !== revision) return
      if (
        !Array.isArray(visible) ||
        visible.length !== names.length ||
        visible.some((v) => typeof v !== 'boolean')
      )
        throw Error()
      result.innerHTML = names
        .map(
          (name, i) =>
            `<div><code>${esc(name)}</code><span>${visible[i] ? 'Visible' : 'Not found'}</span></div>`,
        )
        .join('')
    } catch {
      if (active() && view === revision) result.textContent = 'Could not check local tools. Try again.'
    } finally {
      button.disabled = false
    }
  }
}

// A saved card is a snapshot. A similarly named character or a newly
// occupied desk must never become the destination of the pending draft.
function currentCard(catalog, card) {
  if (catalog.historyUnavailable || !isOpaque(card.id) || card.missing || card.open) return
  const matches = catalog.recent.filter((row) => row.id === card.id)
  const [row] = matches
  if (
    matches.length !== 1 ||
    row.missing ||
    row.open ||
    row.provider !== card.provider ||
    row.previousProvider !== card.previousProvider ||
    row.previousCharacter !== card.previousCharacter ||
    row.tree !== card.tree ||
    row.at !== card.at
  )
    return
  return row
}

export function conversationChooser({ sheet, modal, context, call, visit, background, opened, team, bring }) {
  let pending
  function step(title, markup) {
    pending?.abort()
    const job = new AbortController()
    pending = job
    const { signal } = job
    sheet(title, markup)
    const root = modal.querySelector('.chat-setup')
    // A shortcut can reopen the dialog before its previous close event runs.
    // Keep listening for the close that actually belongs to this sheet.
    modal.addEventListener(
      'close',
      () => {
        if (!modal.open || !root.isConnected) job.abort()
      },
      { signal },
    )
    const active = () => !signal.aborted && modal.open && root.isConnected && context().available
    return { root, active, signal, cancel: () => job.abort() }
  }

  const launch = async ({
    seat: requested,
    from,
    card,
    formData,
    draft,
    suggestedTopic,
    suggestedName,
    backToDraft,
  } = {}) => {
    if (!context().available) return
    const { root, active, signal, cancel } = step(
      card ? 'Resume conversation' : draft ? 'New conversation' : 'Choose a conversation',
      `<div class="chat-setup">
        <div data-options role="status">Checking this project…</div>
        ${backToDraft ? '<button type="button" class="secondary" data-back-draft>Back to draft</button>' : ''}
      </div>`,
    )
    const holder = root.querySelector('[data-options]')
    if (backToDraft)
      root.querySelector('[data-back-draft]').onclick = () => {
        if (!active()) return
        cancel()
        backToDraft()
      }
    try {
      const catalog = await call({ action: 'catalog' }, signal)
      if (!active()) return
      const ctx = context()
      if (card) {
        card = currentCard(catalog, card)
        if(card?.elsewhere){holder.textContent=otherWriterNote;return}
        if (!card) {
          holder.textContent = changedThread
          return
        }
      }
      const seat = chooseSeat(ctx.occupied, catalog.rows, requested ?? card?.seat)
      if (!seat || catalog.rows.length >= conversationLimits.active) {
        holder.textContent = 'All places are in use. End a conversation before starting another.'
        return
      }
      const opts = ctx.trees.length
        ? ctx.trees.filter((t) => !t.missing).map((t) => ({ id: t.current ? null : t.id, label: t.label }))
        : [{ id: null, label: ctx.folder }]
      for (const link of catalog.workspaces ?? []) {
        if (!link.missing) {
          const duplicate =
            opts.some((t) => t.label === link.label) ||
            catalog.workspaces.some((t) => t.id !== link.id && t.label === link.label)
          opts.push({ id: link.id, label: duplicate ? link.label + ' · ' + link.path : link.label })
        }
      }
      const intake = suggestedName === 'Maya' && suggestedTopic === intakeTopic
      const tree = card ? card.tree : formData ? formData.tree : intake ? null : (from?.tree ?? null)
      if (!opts.some((t) => t.id === tree)) {
        holder.textContent = 'The original checkout is unavailable. Reconnect it before continuing.'
        return
      }
      const provider =
        card?.provider ?? formData?.provider ?? from?.provider ?? catalog.installed[0] ?? 'claude'
      const choices = providerChoices(catalog.installed)
      if (!choices.includes(provider) || (card && !catalog.installed.includes(provider))) {
        holder.textContent = providerName(provider) + ' is unavailable. Check the installation and try again.'
        return
      }
      const defaultName = card?.name ?? suggestedName ?? nextName(ctx.occupied, seat)
      const initialName = formData?.name ?? defaultName
      const newFloor = seat > ctx.capacity * ctx.levels
      const picker = !card && !intake && !draft && !backToDraft
      holder.removeAttribute('role')
      holder.innerHTML = `<form autocomplete="off" class="chat-launch">
      <div class="chat-hosts" role="group" aria-label="Provider">${choices.map((id) => `<label data-provider="${id}"><input type="radio" name="provider" value="${id}" ${id === provider ? 'checked' : ''} ${card && card.provider !== id ? 'disabled' : ''}>${icon('check', 14)}${providerName(id)}</label>`).join('')}</div>
      <label class="chat-folder">${icon('folder', 16)} Folder<select name="tree" ${card ? 'disabled' : ''}>${opts.map((t) => `<option value="${esc(t.id ?? '')}" ${t.id === tree ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
      ${picker ? '<div data-folders></div>' : ''}
      <div data-fresh>
      <details data-preferences${formData?.edit ? ' open' : ''}>
      <summary>${icon('layers', 16)}<span data-prefs-name>${esc(initialName)}</span><span>Model &amp; settings</span>${icon('chevron-down', 15)}</summary>
      <div class="chat-preferences">
      <small class="chat-location">Desk ${seat} · ${newFloor ? 'New floor · ' : ''}Floor ${Math.ceil(seat / ctx.capacity)}</small>
      ${card && ctx.name(card) !== card.name ? `<small>Saved character · ${esc(ctx.name(card))}. Restore the default look to use this desk name.</small>` : ''}
      <div class="chat-option-pair">
      <label>Desk name<input name="nickname" value="${esc(initialName)}" placeholder="${esc(defaultName)}" maxlength="${conversationLimits.name}" spellcheck="false"></label>
      <label>Task label · optional<input name="topic" placeholder="e.g. Calendar overlap" value="${esc(formData?.topic ?? card?.topic ?? suggestedTopic ?? '')}" maxlength="${conversationLimits.topic}"></label>
      </div>
      <div data-chat-options></div>
      <label class="chat-save"><input type="checkbox" name="remember" ${(formData?.remember ?? true) ? 'checked' : ''}>Keep this desk after a restart</label>
      <small>Saves a private link and desk settings on this computer. Your provider keeps the history.</small>
      </div></details>
      <small role="status"></small><button class="primary" data-preview>${picker ? icon('plus', 16) + ' Start fresh' : 'Review connection'}</button>
      ${globalThis.gardenDesktop?.signInCodex ? '<button type="button" data-signin>Sign in with ChatGPT</button>' : ''}
      ${draft ? '<small>Your draft stays in this window until you send it from the conversation.</small>' : ''}
      </div>
      ${picker ? '<div data-return></div>' : ''}
      </form><div class="chat-extras">${toolsPanel}
      ${picker && !from && background ? '<button type="button" data-background>Claude in background</button>' : ''}
      </div>`
      bindTools(holder, call, active, signal)
      const form = holder.querySelector('form')
      const controls = form.elements
      const preferences = form.querySelector('[data-preferences]')
      const name = () => controls.nickname.value.trim() || defaultName
      controls.nickname.oninput = () => {
        form.querySelector('[data-prefs-name]').textContent = name()
      }
      form.addEventListener(
        'invalid',
        () => {
          preferences.open = true
        },
        true,
      )
      const note = form.querySelector('[role=status]')
      const submit = form.querySelector('[data-preview]')
      const signin = form.querySelector('[data-signin]')
      const back = holder.querySelector('[data-background]')
      if (back) back.onclick = () => background(seat)
      const reported = (id) => catalog.models?.[id]
      renderOptions(form, provider, formData?.model ?? card?.model, formData?.mode ?? card?.mode, reported(provider))
      const reset =
        form.querySelector('[data-return]') &&
        bindReturn({
          folders:opts,
          form,
          catalog,
          call,
          active,
          signal,
          seat,
          displayName: ctx.name,
          invalidate,
          resume: (row) => launch({ card: row }),
          visit: (id) => {
            modal.close()
            visit(id)
          },
          folder: (tree) =>
            launch({
              seat,
              from,
              formData: {
                provider: controls.provider.value,
                tree,
                name: controls.nickname.value,
                topic: controls.topic.value,
                model: controls.model.value,
                mode: controls.mode.value,
                remember: controls.remember.checked,
                edit: preferences.open,
              },
            }),
        })
      function paint() {
        const id = controls.provider.value
        submit.disabled = !catalog.installed.includes(id)
        if (signin) signin.hidden = id !== 'codex'
        if (back) back.hidden = id !== 'claude'
        note.textContent = submit.disabled
          ? providerName(id) +
            ' was not found. ' +
            (id === 'codex'
              ? 'Install the native Codex CLI or choose it in the desktop reader.'
              : 'Install the native Claude Code CLI and configure its account.')
          : ''
      }
      let revision = 0
      function invalidate() {
        revision++
        if (submit.disabled) paint()
      }
      form.oninput = invalidate
      form.onchange = (e) => {
        if (e.target.name === 'tree') reset?.()
        if (e.target.name === 'provider') {
          renderOptions(form, controls.provider.value, '', '', reported(controls.provider.value))
          reset?.()
          paint()
        }
      }
      if (signin)
        signin.onclick = async () => {
          signin.disabled = true
          const signed = await globalThis.gardenDesktop.signInCodex().catch(() => false)
          if (!active()) return
          signin.disabled = false
          note.textContent = signed ? 'Signed in.' : 'Sign-in was not completed.'
        }
      paint()
      form.onsubmit = async (e) => {
        e.preventDefault()
        if (!active() || submit.disabled || form.querySelector('[data-fresh]').hidden) return
        const data = {
          seat,
          provider: controls.provider.value,
          tree: controls.tree.value || null,
          name: name(),
          topic: controls.topic.value.trim(),
          model: controls.model.value.trim(),
          mode: controls.mode.value,
          remember: controls.remember.checked,
          ...(card && { resume: card.id }),
        }
        if (card && (data.provider !== card.provider || data.tree !== card.tree)) {
          note.textContent = changedThread
          return
        }
        const issue = conversationProblem(data)
        if (issue) {
          const field = controls[issue === 'name' ? 'nickname' : issue]
          preferences.open = true
          note.textContent =
            {
              name: 'Start with a letter or number. Spaces, periods, hyphens and underscores are allowed.',
              topic: 'Use a task label without hidden control characters.',
              model: 'Enter a supported model ID or leave it blank for the provider default.',
            }[issue] ?? 'Review the provider and desk before connecting.'
          field?.focus?.()
          return
        }
        submit.disabled = true
        const version = ++revision
        const current = () => active() && version === revision
        note.textContent = 'Verifying the selected folder…'
        try {
          const preview = await call({ action: 'preview', ...data }, signal)
          if (!current()) return
          if (
            preview.status !== 'preview' ||
            preview.provider !== data.provider ||
            preview.previousProvider !== card?.previousProvider ||
            !isOpaque(preview.confirm)
          )
            throw Error('Could not verify the selected provider. Review the connection again.')
          const back = () =>
            launch({
              seat,
              from,
              card,
              formData: { ...data, edit: true },
              draft,
              suggestedTopic,
              suggestedName,
              backToDraft,
            })
          review(preview, data, back, draft, card)
        } catch (e) {
          if (!current()) return
          submit.disabled = false
          note.textContent = e.message
        }
      }
      // A chosen thread or reviewed intake draft already has a destination.
      // Skip setup only, never the folder and application trust review.
      if (!formData && !submit.disabled && (intake || (card && !draft && !backToDraft))) form.requestSubmit()
    } catch (e) {
      if (active()) holder.textContent = e.message
    }
  }

  async function continueHere(person, seat, target, drive) {
    if (!context().available || !validSeat(seat) || !isOpaque(person.id) || person.parent) return
    const { root, active, signal } = step(
      'Continue here',
      '<section class="chat-setup" role="status">Checking the original session…</section>',
    )
    try {
      const { id: session, host: provider, worktree } = person
      if (provider === 'claude' && person.history?.at(-1)?.presence !== 'interactive') {
        const result = await drive.connect(session, worktree ?? null, signal)
        if (!active()) return
        if (result.status === 'ok') {
          modal.close()
          return
        }
        if (result.status !== 'resume') throw Error(driveProblem(result.status))
      }
      const data = {
        provider,
        session,
        seat,
        tree: person.linked ? worktree : null,
        name: validName(person.name) ? person.name : 'Desk ' + seat,
        ...(provider === 'codex' && target && { target }),
      }
      const preview = await call({ action: 'observed', ...data }, signal)
      if (!active()) return
      if (
        !preview.observed ||
        preview.status !== 'preview' ||
        preview.provider !== provider ||
        !isOpaque(preview.confirm)
      )
        throw Error('Check the original conversation and try again.')
      review(
        preview,
        data,
        () => modal.close(),
        undefined,
        undefined,
        () => continueHere(person, seat, target, drive),
      )
    } catch (error) {
      if (active()) {
        root.textContent = error.message
        if (error.cause === 'externalBusy') {
          const retry = document.createElement('button')
          retry.className = 'secondary'
          retry.textContent = 'Check again after closing'
          retry.onclick = () => active() && continueHere(person, seat, target, drive)
          root.append(retry)
        }
      }
    }
  }

  function review(preview, data, back, draft, card, retry) {
    const release = preview.imported || preview.observed
    const provider = providerName(data.provider)
    const {
      root: holder,
      active,
      signal,
    } = step(
      data.resume || preview.observed ? 'Resume with ' + esc(provider) : 'Connect to ' + provider,
      `<section class="chat-setup chat-review">
    <b>${esc(data.name)} · Desk ${data.seat}${data.topic ? ' · ' + esc(data.topic) : ''}</b>
    <small>${esc(data.model || 'Default model')} · ${esc(modeLabel(data.provider, data.mode))}${data.remember ? ' · Stays after a restart' : ''}</small>
    ${card ? `<small>Saved thread · ${esc(card.name)}${card.topic ? ' · ' + esc(card.topic) : ''} · ${esc(new Date(card.at).toLocaleString())}</small>` : ''}
    ${card?.previousProvider ? `<small data-resume-origin>${esc(passLabel(card))} · Only the saved ${esc(provider)} thread will open.</small>` : ''}
    ${preview.observed ? '<small>Finish any pending requests and close the original chat first. Only this thread will open. No message will be sent.</small>' : ''}
    ${preview.imported && data.provider === 'claude' ? '<small>Resume shows recent text from the verified local chat. The office keeps it in memory until you close this desk.</small>' : ''}
    ${card && !preview.imported ? '<small>Close this conversation elsewhere before resuming.</small>' : ''}
    ${card?.savedDraft ? '<small>Saved draft · Restore it after connecting.</small>' : ''}
    ${draft ? '<small>Your draft will open for review. Only Send shares it with the provider.</small>' : ''}
    <div><small>Working folder</small><code>${esc(preview.folder)}</code></div><div><small>Application</small><code>${esc(preview.binary)}</code></div>
    <p>This starts ${provider} under your account. Project settings and hooks may run. Messages and attachments can use your plan, run commands and change files under your provider’s rules.</p>
    ${data.provider === 'claude' ? '<small>Claude Code’s noninteractive mode skips its usual folder trust dialog. Check the path before connecting.</small>' : ''}
    ${data.provider === 'copilot' ? `<small>${copilotPreview}. Use an already signed-in CLI. Resuming a thread and sending images depend on your installed version.</small>` : ''}
    <label class="chat-save"><input type="checkbox" data-trust>I trust this folder and application.${release ? ' I closed this conversation everywhere else.' : ''}</label>
    <small role="status"></small>
    <div class="between"><button class="secondary" data-back>Back</button><button class="primary" data-open disabled>${data.resume || preview.observed ? 'Resume' : 'Open conversation'}</button></div></section>`,
    )
    const trust = holder.querySelector('[data-trust]')
    const button = holder.querySelector('[data-open]')
    const prev = holder.querySelector('[data-back]')
    const note = holder.querySelector('[role=status]')
    prev.onclick = () => active() && !prev.disabled && back()
    trust.onchange = () => {
      button.disabled = !trust.checked
    }
    button.onclick = async () => {
      if (!active() || !trust.checked || trust.disabled || button.disabled) return
      const occupied = context().occupied
      if (occupied.has(data.seat) && (!preview.observed || occupied.get(data.seat)?.id !== data.session)) {
        note.textContent = 'That desk filled up. Go back to choose another.'
        return
      }
      button.disabled = trust.disabled = prev.disabled = true
      note.textContent = 'Opening a private connection…'
      try {
        const result = await call(
          {
            action: 'open',
            confirm: preview.confirm,
            trusted: true,
            ...(release && { released: true }),
          },
          signal,
        )
        if (!active()) return
        if (result.status !== 'ok' || !isOpaque(result.id))
          throw Error('Check Conversations before trying again.')
        modal.close()
        opened(result.id, draft, data.topic === intakeTopic && data.name === 'Maya')
      } catch (e) {
        if (!active()) return
        note.textContent = e.message
        prev.disabled = false
        if (retry && ['externalBusy', 'expired'].includes(e.cause)) {
          // The original desk may have disappeared when its client closed.
          // Ask for a fresh review without losing the chosen session key.
          button.textContent = 'Check again'
          button.disabled = false
          button.onclick = () => active() && retry()
        } else button.hidden = true
      }
    }
  }

  const dismissed = new Set()
  let refreshList
  async function list(from) {
    refreshList = undefined
    if (!context().available) return
    sheet('Conversations', '<div class="chat-setup" id="chat-list">Checking this project…</div>')
    const root = modal.querySelector('#chat-list')
    try {
      const { rows, recent, historyUnavailable, passWarnings = [] } = await call({ action: 'catalog' })
      if (!root.isConnected || !modal.open) return
      const ctx = context()
      const saved = recent.filter((r) => !r.open)
      root.innerHTML = `<div data-next hidden></div>
        <section data-pass-warning hidden>
          <strong>Handover unconfirmed</strong>
          <small role="status"></small>
          <button type="button" class="secondary">Dismiss</button>
        </section>
        <small role="status" data-request-note></small>
        <button class="primary" data-new> ${icon('plus')} New conversation</button>
        <button type="button" class="secondary" data-bring>${icon('layers')} Bring in your work</button>
        ${window.gardenDesktop?.intake ? '<button type="button" class="secondary" data-sort-maya>Arrange with Maya</button>' : ''}
        <button type="button" class="secondary" data-team>${icon('users-round')} Team planner</button>
        <label>Find a conversation<input type="search" placeholder="Person, task, folder or provider" autocomplete="off"></label>
        <div data-results></div>
        <small>${historyUnavailable ? 'Recent links are unavailable.' : 'Forget removes the local link and any saved draft. Provider history stays intact.'}</small>`
      root.querySelector('[data-new]').onclick = () => launch({ from })
      root.querySelector('[data-team]').onclick = team
      root.querySelector('[data-bring]').onclick = bring
      root.querySelector('[data-sort-maya]')?.addEventListener('click', () => document.querySelector('#home-tools [data-command=home]')?.click())
      const input = root.querySelector('input')
      const results = root.querySelector('[data-results]')
      const next = root.querySelector('[data-next]')
      const note = root.querySelector('[data-request-note]')
      const active = () => root.isConnected && modal.open && context().available
      const warning = root.querySelector('[data-pass-warning]')
      function showWarning(warnings) {
        for (const id of dismissed) if (!warnings.some((row) => row.id === id)) dismissed.delete(id)
        const attempt = warnings.find((row) => !dismissed.has(row.id))
        warning.hidden = !attempt
        if (!attempt) return
        const when = new Date(attempt.at).toLocaleString(undefined, {
          dateStyle: 'short',
          timeStyle: 'short',
        })
        const destination = providerName(attempt.provider)
        warning.querySelector('small').textContent =
          `Desk ${attempt.seat} · ${providerName(attempt.previousProvider)} → ${destination} · ${when}. ` +
          `The desk closed while sending. Check ${destination} history before continuing. Nothing was retried.`
        warning.querySelector('button').onclick = () => {
          dismissed.add(attempt.id)
          showWarning(warnings)
          if (warning.hidden) input.focus()
        }
      }
      showWarning(passWarnings)
      let live = rows
      let checking = false
      const cards = new Map()
      async function open(row) {
        if (!active() || checking) return
        if(row.elsewhere){note.textContent=otherWriterNote;return}
        if (!row.state) return launch({ card: row })
        const decision = decisionLabel(row)
        const recovery = sameRecovery(row, row)
        if (decision || recovery) {
          // Verify that this desk still needs input. Never open a different
          // desk in its place or submit a response from the chooser.
          checking = true
          try {
            const latest = (await call({ action: 'status' })).rows
            if (!active()) return
            const current = latest.find((r) => r.id === row.id)
            if (!(recovery ? sameRecovery(row, current) : sameDecision(row, current))) {
              note.textContent = recovery
                ? 'That checkpoint changed. Check the updated list.'
                : 'That request changed. Check the updated list.'
              refreshList?.(latest)
              return
            }
          } catch (error) {
            if (active()) note.textContent = error.message
            return
          } finally {
            checking = false
          }
        }
        modal.close()
        visit(row.id, !!decision)
      }
      function render() {
        const match = input.value.toLowerCase().trim()
        const focused = cards.get(document.activeElement)
        cards.clear()
        const waiting = waitingConversations(live, from?.id)
        const items = [...waiting, ...live.filter((r) => !decisionLabel(r)), ...saved]
        next.replaceChildren()
        next.hidden = true
        results.replaceChildren()
        for (const [i, r] of items.entries()) {
          const path = r.missing ? 'Folder unavailable' : (r.workspace ?? ctx.folderLabel(r.tree))
          const decision = decisionLabel(r)
          const sub = [
            decision,
            r.savedDraft && 'Saved draft',
            providerName(r.provider),
            passLabel(r),
            r.model,
            path,
            'Desk ' + r.seat,
            !decision && (providerReading(r)?.label || (r.elsewhere ? 'In another office':r.state ?? 'Recent')),
            sameRecovery(r, r) && 'Recover checkpoint',
          ]
            .filter(Boolean)
            .join(' · ')
          const when = r.state
            ? ''
            : new Date(r.at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
          const name = ctx.name(r)
          if (match && !chatMatches([name, r.name, r.topic, sub, r.state].join(' '), match)) continue
          const line = document.createElement('div')
          line.className = 'chat-card'
          if (decision) line.dataset.decision = r.attention
          line.innerHTML = `<button data-row="${i}" ${r.missing ? 'disabled' : ''}><b>${esc(name)}${r.topic ? ' · ' + esc(r.topic) : ''}</b><small>${esc(sub)}${when ? ' · ' + esc(when) : ''}</small></button>${r.state ? '' : '<button data-forget>Forget</button>'}`
          const button = line.querySelector('[data-row]')
          cards.set(button, 'visit-' + r.id)
          button.onclick = () => open(r)
          const forget = line.querySelector('[data-forget]')
          if (forget) {
            cards.set(forget, 'forget-' + r.id)
            forget.onclick = async () => {
              if (r.savedDraft && forget.textContent === 'Forget') {
                forget.textContent = 'Forget both?'
                return
              }
              try {
                await call({ action: 'forget', resume: r.id })
                if (root.isConnected && modal.open) list(from)
              } catch (e) {
                note.textContent = e.message
              }
            }
          }
          if (decision && !match && i === 0) {
            const title = document.createElement('b')
            title.textContent = 'Waiting for you' + (waiting.length > 1 ? ' · ' + waiting.length : '')
            next.append(title, line)
            next.hidden = false
          } else results.append(line)
        }
        if (!results.childElementCount && next.hidden)
          results.textContent = items.length
            ? 'No matching conversations.'
            : 'Start a conversation at an empty desk.'
        if (focused) {
          const target = [...cards].find(([, id]) => id === focused)?.[0]
          ;(target ?? input).focus({ preventScroll: true })
        }
      }
      input.oninput = render
      render()
      // The pinned waiting desk can precede the search input in DOM order.
      // Walk only current, enabled cards. Never target a Forget or New button.
      root.addEventListener('keydown', (event) => {
        if (
          event.defaultPrevented ||
          event.isComposing ||
          event.keyCode === 229 ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey
        )
          return
        if (event.target !== input && !event.target.matches('[data-row]')) return
        if (event.key === 'Enter') {
          if (event.repeat || event.target === input) event.preventDefault()
          if (event.repeat || event.target !== input || !input.value.trim()) return
          const matches = root.querySelectorAll('[data-row]:enabled')
          if (matches.length === 1) matches[0].click()
          else matches[0]?.focus()
          return
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        const targets = [input, ...root.querySelectorAll('[data-row]:enabled')]
        const index = targets.indexOf(event.target)
        const delta = event.key === 'ArrowDown' ? 1 : -1
        targets[(index + delta + targets.length) % targets.length].focus()
      })
      if (!window.matchMedia('(pointer: coarse)').matches) input.focus()
      refreshList = (updated, warnings) => {
        if (!active()) return
        if (warnings) showWarning(warnings)
        live = updated.filter((r) => r.state !== 'closed')
        render()
      }
      modal.addEventListener(
        'close',
        () => {
          refreshList = undefined
        },
        { once: true },
      )
    } catch (e) {
      root.textContent = e.message
    }
  }
  return { launch, list, continueHere, update: (rows, warnings = []) => refreshList?.(rows, warnings) }
}
