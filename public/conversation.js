import { permissionText } from './review-lines.js'
export { permissionText }
import { previewFile } from './reply-code.js'
import { readAnswer } from './contracts-answers.js'
import { webAddress } from './web-address.js'
import { answerOptions } from './answer-options.js'
import { voiceControls } from './voice-controls.js'
import { intakeGuide, isReception } from './contracts-intake.js'
import { intakeGoal } from './intake-prompt.js'
import { modeLabel } from './desk-options.js'
import { checkpointDraft } from './handover-note.js'
import { intakeTopic } from './contracts-conversation.js'
import { dependencyLabel } from './contracts-team.js'
import { hosts } from './core.js'
import { esc, icon } from './studio-ui.js'
import { commandLine } from './conversation-commands.js'
import { streamLog } from './conversation-text.js'
import { conversationShortcut } from './shortcuts.js'
import { canPass, contextReading, passLabel, providerReading, sameDeskReply } from './continuity.js'

import {
  conversationDrafts,
  maxFiles,
  messageLimit,
  messageOk,
  failure,
  hasUnclaimedFiles,
  draftShelf,
} from './conversation-drafts.js'

export function departureNote(snapshot) {
  if (snapshot?.status !== 'ok') return 'Couldn’t verify remaining work. The checkout stays in place.'
  const { counts, ahead } = snapshot
  const edits = counts.staged + counts.unstaged + counts.both + counts.conflicts
  const commits = Number.isSafeInteger(ahead)
    ? `${ahead} ahead of the local upstream ref`
    : 'Upstream comparison unavailable'
  return `${edits} tracked path${edits === 1 ? '' : 's'} · ${counts.untracked} untracked · ${commits}. Files and commits stay here.`
}

const states = {
  starting: 'Starting',
  working: 'Working',
  idle: 'Ready',
  waiting: 'Waiting',
  closed: 'Ended',
  error: 'Interrupted',
}
const ready = (s) => ['idle', 'error'].includes(s.state) && !s.prompts?.length
const activeTurn = (s) => s.state === 'working' || s.state === 'waiting'
const control = (name, label, symbol) =>
  `<button type="button" data-chat="${name}" title="${label}" aria-label="${label}">${icon(symbol, 17)}</button>`
const set = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}

export { contextReading }

// Never make a permanent grant, synthesize an answer, or associate a click
// with a replacement prompt that happens to occupy the same screen position.
export function decisions(prompt) {
  if (prompt?.type !== 'approval') return []
  const options = prompt.options
  return Array.isArray(options) ? ['deny', 'allow'].filter((option) => options.includes(option)) : []
}
function signature(prompt) {
  return JSON.stringify([
    prompt.key,
    prompt.type,
    prompt.title,
    prompt.detail,
    prompt.options,
    prompt.choices,
    prompt.multiSelect,
    prompt.step,
    prompt.total,
    prompt.scope,
    prompt.source,
    prompt.link,
    prompt.rule,
    prompt.initial,
    prompt.optional,
  ])
}

function layout(uploads, newConversation, switchConversation, profile, configure) {
  const worker = profile
    ? `<button type="button" data-chat="profile" title="View worker details"><strong></strong>${icon('chevron-right', 12)}</button>`
    : '<strong></strong>'
  return `<div class="cv-head">
    ${control('back', 'Back to office', 'chevron-left')}
    <div class="cv-who"><div>${worker}<span class="cv-state" role="status"></span></div>
      <small><span class="cv-provider"></span>${configure ? '<button type="button" class="cv-model" data-chat="options" aria-label="Model and permissions" aria-haspopup="dialog"></button>' : '<span class="cv-model"></span>'}</small>
      <small class="cv-previous" hidden></small></div>
    ${control('focus', 'Expand conversation', 'expand')}
    ${newConversation ? `<button type="button" data-chat="new" title="New conversation in this folder" aria-label="New conversation" aria-keyshortcuts="Control+Shift+O Meta+Shift+O" aria-haspopup="dialog">${icon('plus', 17)}</button>` : ''}
    <button type="button" data-chat="end" title="End session" aria-label="End session">End</button>
  </div>
  <div class="cv-context">
    <small>${icon('folder', 14)}<span></span></small>
    <button type="button" data-chat="team" hidden aria-label="View team plan" title="View team plan">Team</button>
    ${switchConversation ? `<button type="button" data-chat="switch" aria-label="Switch conversation" aria-keyshortcuts="Control+Shift+Y Meta+Shift+Y" aria-haspopup="dialog" title="Switch to another agent">${icon('users-round', 15)} Switch agent ${icon('chevron-down', 12)}</button>` : ''}
  </div>
  <div class="cv-body">
    <button type="button" class="cv-skip">Skip to message</button>
    <div class="cv-log" tabindex="0" aria-label="Conversation history" role="region">
      <div class="cv-empty" hidden>${icon('sprout', 27)}<b>What shall we work on?</b><span>Send a message to get started.</span></div>
      <div class="cv-feed"></div>
      <button type="button" data-chat="pass" aria-haspopup="dialog" hidden>Pass the desk</button>
      <div class="cv-busy" hidden><span aria-hidden="true">•••</span><small></small></div>
    </div>
    <button class="cv-jump" type="button" hidden>${icon('chevron-down', 14)} Latest</button>
  </div>
  <div class="cv-tray">
    <div class="cv-problem" hidden><span role="alert"></span>${control('clear-error', 'Dismiss error', 'x')}</div>
    <div class="cv-action" role="group" tabindex="-1" hidden></div>
    <form class="cv-entry" autocomplete="off">
      <details class="cv-intake" hidden>
        <summary>Planning with Maya · next message</summary>
        <small>For release or platform questions, Maya checks local command names and available provider tool metadata. Only matching tool names are shared. Sign-in and permissions stay with the provider.</small>
        <small>${esc(intakeGuide.trim())}</small>
        <button type="button" data-chat="skipPlanning">Skip planning instructions</button>
      </details>
      <div class="cv-draft" hidden>
        <button type="button" data-chat="draft" aria-expanded="false"></button>
        <div hidden>
          <small></small>
          <div class="cv-options">
            <button type="button" data-chat="saveDraft"></button>
            <button type="button" data-chat="readDraft">Restore text</button>
            <button type="button" data-chat="clearDraft">Delete copy</button>
          </div>
        </div>
      </div>
      <div class="cv-staged" hidden>
        <small>This session has other pending files.</small>
        <button type="button" data-chat="discard">Discard unsent files</button>
      </div>
      <div class="cv-files" hidden></div>
      <ul class="cv-commands" id="cv-commands" role="listbox" aria-label="Commands" hidden></ul>
      <div class="cv-write"><div class="cv-marks" aria-hidden="true"></div><textarea rows="1" aria-label="Message" title="Shift + Enter for a new line" enterkeyhint="send" autocomplete="off" spellcheck="false"></textarea></div>
      <div class="cv-bar">
        ${uploads ? `${control('attach', 'Attach image, text or code', 'plus')}<input type="file" hidden multiple>` : ''}
        <button type="button" data-chat="review" aria-label="Review tracked changes" title="Review tracked changes" hidden>${icon('git-branch', 16)}</button>
        <button type="button" data-chat="pages" aria-label="Read pages in this folder" title="Read pages in this folder" aria-haspopup="dialog" hidden>${icon('book-open', 16)}</button>
        <small class="cv-help"></small>
        <small class="cv-usage" hidden></small>
        <button type="button" data-chat="interrupt" hidden>${icon('circle-pause', 16)} Interrupt</button>
        <button type="submit" data-chat="send" aria-label="Send message" title="Send message" aria-keyshortcuts="Enter">${icon('arrow-right', 19)}</button>
      </div>
    </form>
  </div>`
}

function fit(field) {
  field.style.height = 'auto'
  field.style.height = field.scrollHeight + 2 + 'px'
}

function onEnter(event) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  if (!event.repeat) event.currentTarget.form.requestSubmit()
}

export function conversationPanel({
  root,
  send,
  skipPlanning,
  resumePlanning,
  interrupt,
  respond,
  stop,
  dismiss,
  attach,
  detach,
  discard,
  handoff,
  planReply,
  pass,
  newConversation,
  configure,
  switchConversation,
  team,
  departure,
  review,
  pages,
  profile,
  savedDraft,
  voice = false,
  saveVoice,
  jot,
  commands,
}) {
  let view
  const current = (record) => view?.record === record
  const refresh = (record) => {
    if (current(record)) update()
  }
  const {
    use,
    issue,
    run: dispatch,
    stage,
    removeFile,
    clear: forget,
    prepareDraft,
    note,
    flush,
  } = conversationDrafts({ attach, detach, refresh, jot })
  if (jot) for (const event of ['blur', 'pagehide']) window.addEventListener(event, flush)
  function run(record, kind, invoke, success) {
    if (!current(record)) return
    return dispatch(record, kind, invoke, success, kind === 'respond' ? view.prompt.key : undefined)
  }
  const canAttach = typeof attach === 'function'
  const canDiscard = (v) =>
    typeof discard === 'function' && !v.discarded && hasUnclaimedFiles(v.record, v.session.staged)
  root.setAttribute('aria-label', 'Desk conversation')

  function hide() {
    flush()
    view?.voice?.dispose()
    view?.checkpoint?.clear()
    if (view) window.dispatchEvent(new CustomEvent('garden-desk'))
    view = undefined
    root.classList.remove('cv-focus')
    root.hidden = true
    root.replaceChildren()
    root.classList.remove('cv-drag')
    delete root.dataset.provider
    delete root.dataset.phase
  }
  function clear(id) {
    forget(id)
    if (id === undefined || view?.session.id === id) hide()
  }

  function compose(v) {
    const { record, entry, field, help, usage, submit, interruptButton, add, files, session } = v
    const reading = providerReading(session) ?? contextReading(session.usage)
    if (!session.team) note(record, session.turn)
    v.shelf?.()
    v.pass.hidden = !pass || !canPass(session, record)
    if (v.pass.hidden) v.checkpoint.clear()
    else v.checkpoint.reconcile(session)
    set(
      v.pass,
      session.checkpoint
        ? 'Recover checkpoint'
        : !v.pass.hidden && reading?.low
          ? 'Pass the desk · Context nearly full'
          : 'Pass the desk',
    )
    const busy = record.files.some((file) => file.busy)
    const over = record.text.length > messageLimit
    const working = activeTurn(session)
    const starting = session.state === 'starting'
    v.staged.hidden = !canDiscard(v)
    field.readOnly = record.pending === 'send' || record.pending === 'pass'
    field.placeholder =
      working || starting ? 'Draft your next message…' : 'Message ' + (session.name || 'your agent') + '…'
    if (record.pending === 'send' && document.activeElement === submit) field.focus({ preventScroll: true })
    submit.disabled = !!record.pending || busy || !ready(session) || !messageOk(record.text)
    submit.hidden = working
    interruptButton.hidden = !working
    interruptButton.disabled = !!record.pending
    if (add) add.disabled = starting || !!record.pending || record.files.length >= maxFiles
    const signature = JSON.stringify([record.files, !!record.pending])
    if (v.fileSignature !== signature) {
      v.fileSignature = signature
      files.replaceChildren()
      files.hidden = !record.files.length
      record.files.forEach((item) => {
        const chip = document.createElement('button')
        chip.type = 'button'
        chip.disabled = item.busy || !!record.pending
        chip.title = 'Remove ' + item.name
        chip.setAttribute('aria-label', chip.title)
        chip.innerHTML = `<span>${esc(item.name)}</span>${item.busy ? '…' : icon('x', 13)}`
        chip.onclick = () => removeFile(record, item)
        files.append(chip)
        if (!chip.disabled && item.source) files.append(previewFile(item, item.source))
      })
    }
    help.classList.toggle('cv-over', over)
    const hint = v.commands.update(session, !record.pending)
    help.classList.toggle('cv-hint', !!hint)
    const showUsage =
      !!reading &&
      !hint && !record.files.length && !record.pending && record.text.length <= messageLimit - 500
    usage.hidden = !showUsage
    help.hidden = showUsage
    if (showUsage) {
      set(usage, reading.label)
      usage.title = reading.description
      usage.setAttribute('aria-label', reading.label + ' · ' + reading.description)
    }
    set(
      help,
      over || record.text.length > messageLimit - 500
        ? record.text.length + ' / ' + messageLimit
        : busy
          ? 'Preparing files…'
          : record.pending === 'send'
            ? 'Sending…'
            : record.files.length
              ? 'Files go with your message'
              : hint
              ? hint
              : working || starting
                ? 'Draft only'
                : 'Shift + Enter for a new line',
    )
    entry.setAttribute('aria-busy', String(record.pending === 'send' || busy))
  }

  function confirmAction(v, action) {
    if (view !== v || v.record.pending) return
    const previous = v.confirm
    v.confirm = action
    v.confirmTurn = action === 'interrupt' ? v.session.turn : undefined
    v.confirmCount = action === 'discard' ? v.session.staged : undefined
    update()
    if (action) v.action.querySelector('[data-cancel]')?.focus()
    else
      (previous === 'stop'
        ? v.end
        : previous === 'discard'
          ? v.discardButton
          : v.action.querySelector('.cv-pause') || v.interruptButton
      ).focus()
  }
  function confirmation(v) {
    const { action, confirm, record, confirmTurn } = v
    const end = confirm === 'stop'
    const remove = confirm === 'discard'
    const title = end ? 'End session' : remove ? 'Discard unsent files' : 'Interrupt this turn'
    const note = end
      ? v.session.draftKey
        ? 'Ends this session and clears unsaved edits. The saved draft stays in Recent.'
        : 'Ends this session and clears its draft. Go back to the office to leave it running.'
      : remove
        ? 'Removes all pending attachments for this session, including those in other tabs. Your draft text and original files stay intact.'
        : 'The session stays open. Changes already made may remain.'
    action.innerHTML = `<div class="cv-confirm"><strong>${title}?</strong>
      <p>${note}</p>
      <div class="cv-options"><button type="button" data-cancel>Cancel</button>
        <button type="button" class="cv-danger">${end ? 'End session' : remove ? 'Discard files' : 'Interrupt'}</button></div></div>`
    action.querySelector('[data-cancel]').onclick = () => confirmAction(v, null)
    if (end && departure && v.session.git) {
      const info = document.createElement('p')
      info.setAttribute('role', 'status')
      info.textContent = 'Checking local changes and commits…'
      action.querySelector('p').after(info)
      departure(record.id)
        .catch(() => null)
        .then((snapshot) => {
          if (info.isConnected) info.textContent = departureNote(snapshot)
        })
    }
    action.querySelector('.cv-danger').onclick = () => {
      if (view !== v || v.confirm !== confirm) return
      if (remove) {
        if (!canDiscard(v) || v.confirmCount !== v.session.staged) return
        return run(
          record,
          confirm,
          () => discard(record.id),
          () => {
            v.confirm = null
            v.discarded = true
            record.files = []
          },
        )
      }
      if (!end && (!activeTurn(v.session) || v.session.turn !== confirmTurn)) return
      run(
        record,
        confirm,
        () => (end ? stop(record.id) : interrupt(record.id, confirmTurn)),
        () => {
          v.confirm = null
          if (end) clear(record.id)
        },
      )
    }
  }

  function promptAction(v, prompt) {
    const { action, record } = v
    const approval = prompt.type === 'approval'
    const token = signature(prompt)
    const options = decisions(prompt)
    const title = prompt.title || (approval ? 'Permission requested' : 'Question for you')
    const choices = Array.isArray(prompt.choices) ? prompt.choices.filter((c) => typeof c === 'string') : []
    const submit = (payload) => {
      if (
        view !== v ||
        v.confirm ||
        !v.prompt ||
        signature(v.prompt) !== token ||
        record.answered.has(prompt.key)
      )
        return
      run(record, 'respond', () => respond(record.id, prompt.key, payload))
    }
    action.innerHTML = `<div class="cv-ask ${approval ? 'cv-approval' : 'cv-question'}${prompt.source ? ' cv-connector' : ''}">
      <div class="cv-eyeline">${icon(approval && !prompt.source ? 'hand' : 'message-circle', 15)}<b></b><span></span>
        <button type="button" class="cv-pause" title="Interrupt this turn">${icon('circle-pause', 15)} Interrupt</button></div>
      <strong id="cv-request-title" role="status"></strong>
      ${prompt.detail ? '<pre tabindex="0"></pre>' : ''}
      <div class="cv-options"></div>
    </div>`
    // A connector's question is not the agent's, and it says so.
    action.querySelector('.cv-eyeline b').textContent = prompt.source
      ? 'Question from ' + permissionText(prompt.source)
      : approval
        ? 'Permission request'
        : 'Question'
    action.querySelector('.cv-pause').onclick = () => confirmAction(v, 'interrupt')
    action.querySelector('strong').textContent = approval ? permissionText(title) : title
    if (prompt.detail)
      action.querySelector('pre').textContent = approval ? permissionText(prompt.detail) : prompt.detail
    const buttons = action.querySelector('.cv-options')
    if (approval) {
      const target = prompt.link && webAddress(prompt.link)
      if (target) {
        const page = document.createElement('div')
        page.className = 'cv-link'
        page.innerHTML = '<button type="button" class="ws-link"></button><small></small>'
        const button = page.firstChild
        button.dataset.webLink = target.href
        button.textContent = 'Open ' + target.host
        page.lastChild.textContent = target.href
        buttons.before(page)
      }
      const heading = action.querySelector('strong')
      heading.tabIndex = -1
      heading.setAttribute('aria-keyshortcuts', 'Control+Shift+Space Meta+Shift+Space')
      for (const decision of options) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent =
          decision !== 'allow'
            ? 'Decline'
            : target
              ? 'Continue'
              : prompt.scope === 'connector'
                ? 'Agree'
                : prompt.scope === 'turn'
                  ? 'Allow for this turn'
                  : 'Allow once'
        button.onclick = (event) => {
          if (event.detail < 2) submit({ decision })
        }
        buttons.append(button)
      }
      if (!options.length) buttons.textContent = 'No supported actions available.'
      return
    }
    if (prompt.type !== 'question') {
      buttons.textContent = 'Unsupported request. Check the session.'
      return
    }
    if (record.question?.key !== prompt.key) record.question = { key: prompt.key, text: prompt.initial ?? '' }
    const form = document.createElement('form')
    form.autocomplete = 'off'
    form.innerHTML =
      '<textarea rows="1" aria-label="Your answer" placeholder="Your answer…" spellcheck="false"></textarea><div class="cv-options"><button type="button">Decline</button><small></small><button type="submit">Reply</button></div>'
    form.querySelector('[type=button]').onclick = () => submit({ decision: 'deny' })
    if (prompt.optional) {
      const skip = document.createElement('button')
      skip.type = 'button'
      skip.textContent = 'Skip'
      skip.onclick = () => submit({ decision: 'skip' })
      form.querySelector('small').before(skip)
    }
    const problem = () => prompt.rule && readAnswer(prompt.rule, field.value, choices).problem
    if (prompt.source) {
      const note = document.createElement('p')
      note.className = 'cv-source'
      note.textContent =
        'Your answer goes to ' + permissionText(prompt.source) + '. Don’t enter a password or key.'
      form.append(note)
    }
    buttons.after(form)
    const field = form.querySelector('textarea')
    field.setAttribute('aria-describedby', 'cv-request-title')
    field.setAttribute('aria-keyshortcuts', 'Control+Shift+Space Meta+Shift+Space')
    // With a fixed list there is nothing to type.
    field.hidden = !!prompt.rule && !!choices.length
    if (prompt.rule?.kind === 'number') field.inputMode = 'decimal'
    if (prompt.rule?.format === 'email') field.inputMode = 'email'
    const syncOptions = answerOptions(buttons, field, record, prompt, choices)
    field.value = record.question.text
    field.onkeydown = onEnter
    field.oninput = () => {
      if (record.question?.key !== prompt.key) return
      record.question.text = field.value
      fit(field)
      syncOptions()
      const wrong = problem()
      form.querySelector('small').textContent =
        field.value.length > messageLimit
          ? 'Limit ' + messageLimit.toLocaleString('en-US') + ' characters'
          : (field.value && wrong) || ''
      form.querySelector('[type=submit]').disabled = !!record.pending || !!wrong || !messageOk(field.value)
    }
    form.onsubmit = (event) => {
      event.preventDefault()
      if (messageOk(field.value) && !problem()) submit({ answer: field.value })
    }
    field.oninput()
  }

  function update(first = false) {
    if (!view) return
    const v = view
    const { record, session, action } = v
    const prompts = session.prompts ?? []
    const waiting = prompts.filter((p) => p.key && !record.answered.has(p.key))
    v.prompt = waiting[0]
    if (v.confirm === 'interrupt' && (!activeTurn(session) || v.confirmTurn !== session.turn))
      v.confirm = null
    if (
      v.confirm === 'discard' &&
      !record.pending &&
      (!canDiscard(v) || v.confirmCount !== session.staged || v.prompt)
    )
      v.confirm = null
    const slot = v.confirm || (v.prompt && signature(v.prompt))
    const restoreFocus =
      v.slot !== slot && (action.contains(document.activeElement) || v.entry.contains(document.activeElement))
    if (v.slot !== slot) {
      v.slot = slot
      action.replaceChildren()
      action.hidden = !slot
      if (v.confirm) confirmation(v)
      else if (v.prompt) promptAction(v, v.prompt)
      action.scrollTop = 0
    }
    action.hidden = !slot
    v.entry.hidden = !!slot
    v.voice?.update()
    set(v.skip, slot ? 'Skip to request' : 'Skip to message')
    v.end.disabled = !!record.pending
    if (slot) {
      v.pass.hidden = true
      root.classList.remove('cv-drag')
      const counter = action.querySelector('.cv-eyeline span')
      if (counter)
        set(
          counter,
          v.prompt?.total
            ? v.prompt.step + ' of ' + v.prompt.total
            : waiting.length > 1
              ? '1 of ' + waiting.length
              : '',
        )
      const pause = action.querySelector('.cv-pause')
      if (pause) pause.hidden = !activeTurn(session)
      // Keep the keyboard at this request as buttons are briefly disabled.
      if (record.pending && action.contains(document.activeElement)) action.focus({ preventScroll: true })
      for (const el of action.querySelectorAll('button,textarea')) el.disabled = !!record.pending
      const reply = action.querySelector('textarea')
      if (reply) action.querySelector('[type=submit]').disabled = !!record.pending || !messageOk(reply.value)
    } else compose(v)
    const stopped = session.state === 'error' && !session.messages?.some((item) => item.type === 'error')
    const issueText =
      record.error || (stopped && (session.error || 'This turn stopped. Send another message to continue.'))
    v.problem.hidden = !issueText
    v.problem.querySelector('button').hidden = !record.error
    set(v.problem.firstElementChild, issueText || '')
    const working =
      session.state === 'working' ||
      session.state === 'starting' ||
      (session.state === 'waiting' && !v.prompt)
    v.empty.hidden = !!session.messages?.length || working || !!slot || session.state === 'error'
    v.busy.hidden = !working || !!v.prompt
    set(
      v.busy.lastElementChild,
      session.state === 'starting'
        ? 'Connecting…'
        : session.state === 'waiting'
          ? 'Awaiting the provider…'
          : 'Working…',
    )
    v.log(session.messages ?? [], working, first)
    if (restoreFocus) focusEntry(v)
  }

  function focusEntry(v) {
    if (v.action.hidden) v.field.focus({ preventScroll: true })
    else v.action.focus({ preventScroll: true })
  }

  // Navigation must never focus an approval button. A replacement request,
  // pending submission or confirmation supersedes the previous keyboard target.
  function requestTarget() {
    const v = view
    if (
      !v?.prompt ||
      v.session.state !== 'waiting' ||
      root.hidden ||
      v.action.hidden ||
      v.confirm ||
      v.record.pending ||
      v.record.answered.has(v.prompt.key) ||
      v.slot !== signature(v.prompt)
    )
      return
    // Typing comes first. A fixed list has nothing to type into.
    return (
      v.action.querySelector('.cv-approval strong, .cv-question textarea:enabled:not([hidden])') ??
      v.action.querySelector('.cv-question .cv-options button')
    )
  }

  function mount(session, record) {
    view?.voice?.dispose()
    const v = { session, record, checkpoint: checkpointDraft() }
    view = v
    root.dataset.practice = String(session.id === 'window-seat')
    root.innerHTML = layout(canAttach, newConversation, switchConversation, profile, configure)
    root.hidden = false
    const detail = { id: session.id, name: session.name, head: root.querySelector('.cv-head') }
    window.dispatchEvent(new CustomEvent('garden-desk', { detail }))
    const get = (selector) => root.querySelector(selector)
    const button = (key) => get('[data-chat="' + key + '"]')
    Object.assign(v, {
      name: get('.cv-who strong'),
      provider: get('.cv-provider'),
      previous: get('.cv-previous'),
      pass: button('pass'),
      model: get('.cv-model'),
      state: get('.cv-state'),
      folder: get('.cv-context small span'),
      context: get('.cv-context'),
      profile: button('profile'),
      empty: get('.cv-empty'),
      busy: get('.cv-busy'),
      problem: get('.cv-problem'),
      action: get('.cv-action'),
      skip: get('.cv-skip'),
      entry: get('.cv-entry'),
      planning: get('.cv-intake'),
      field: get('.cv-entry textarea'),
      help: get('.cv-help'),
      usage: get('.cv-usage'),
      files: get('.cv-files'),
      submit: button('send'),
      add: button('attach'),
      end: button('end'),
      interruptButton: button('interrupt'),
      discardButton: button('discard'),
      staged: get('.cv-staged'),
    })
    const expand = button('focus')
    v.expand = (on) => {
      root.classList.toggle('cv-focus', on)
      expand.setAttribute('aria-pressed', String(on))
      expand.title = on ? 'Return to desk' : 'Expand conversation'
      expand.setAttribute('aria-label', expand.title)
      expand.innerHTML = icon(on ? 'shrink' : 'expand', 16)
      requestAnimationFrame(() => {
        if (view === v) fit(v.field)
      })
    }
    expand.onclick = () => v.expand(!root.classList.contains('cv-focus'))
    v.expand(root.classList.contains('cv-focus'))
    v.log = streamLog(
      get('.cv-log'),
      get('.cv-feed'),
      get('.cv-jump'),
      (text) => issue(record, text),
      handoff ? (text) => run(record, 'forward', () => handoff(record.id, text)) : null,
      planReply && session.topic === intakeTopic
        ? (text, goal) => run(record, 'forward', () => planReply(record.id, text, goal))
        : null,
      resumePlanning && isReception(session)
        ? (prompt) => {
            // Preserve only this proposal's user goal. The prior reference,
            // attachments and agent answer already belong to this session.
            const goal = intakeGoal(prompt)
            const draft = goal + '\n\nChange the plan to '
            if (view !== v) return
            if (!goal || draft.length >= messageLimit)
              return issue(record, 'Write a short goal in a new message to revise the plan.')
            if (v.session.state !== 'idle' || v.session.staged || !prepareDraft(record.id, draft))
              return issue(record, 'Finish the current turn or draft before revising the plan.')
            record.error = ''
            resumePlanning(record.id)
            v.field.value = draft
            v.field.oninput()
            v.field.focus()
            v.field.setSelectionRange(draft.length, draft.length)
          }
        : null,
    )
    button('skipPlanning').onclick = () => {
      if (!record.pending) skipPlanning?.(record.id)
      v.field.focus()
    }
    button('back').onclick = () => closePanel(v)
    v.skip.onclick = () => focusEntry(v)
    if (configure) button('options').onclick = () => navigate(v, () => configure(v.session))
    if (newConversation) button('new').onclick = () => navigate(v, newConversation)
    v.review = button('review')
    if (review) v.review.onclick = () => navigate(v, review)
    v.pages = button('pages')
    v.pages.hidden = !pages
    if (pages) v.pages.onclick = () => navigate(v, (id) => pages(id, v.pages))
    v.team = button('team')
    if (team) v.team.onclick = () => navigate(v, team)
    if (switchConversation) button('switch').onclick = () => navigate(v, switchConversation)
    if (profile) v.profile.onclick = () => navigate(v, profile)
    if (pass)
      v.pass.onclick = () => {
        const source = v.session
        const current = () =>
          view === v &&
          !v.confirm &&
          !v.field.value &&
          sameDeskReply(source, v.session) &&
          canPass(v.session, record)
        if (!current()) return
        pass(
          source,
          current,
          async (transfer) => {
            // Keep the source draft locked if the sheet closes mid-transfer.
            // The sheet needs the original response even if this desk ends.
            let request
            await run(record, 'pass', () => (request = transfer()))
            if (!request) throw Error('The conversation changed. Check the current desk.')
            return request
          },
          v.checkpoint,
        )
      }
    button('clear-error').onclick = () => issue(record, '')
    v.end.onclick = () => confirmAction(v, 'stop')
    v.interruptButton.onclick = () => confirmAction(v, 'interrupt')
    v.discardButton.onclick = () => {
      if (canDiscard(v)) confirmAction(v, 'discard')
    }
    v.field.value = record.text
    if (voice) v.voice = voiceControls(v, messageLimit, saveVoice)
    if (savedDraft) {
      v.shelf = draftShelf(v, button, (action, payload, apply) =>
        run(record, action, async () => {
          const result = await savedDraft({ action, id: record.id, ...payload })
          if (view === v && !v.entry.hidden) apply(result)
        }),
      )
    }
    v.commands = commandLine({
      field: v.field,
      list: get('.cv-commands'),
      marks: get('.cv-marks'),
      load: commands,
      name: () => v.session.name || 'this agent',
      changed() {
        if (view === v && !v.entry.hidden) compose(v)
      },
    })
    fit(v.field)
    v.field.oninput = () => {
      record.text = v.field.value
      fit(v.field)
      compose(v)
    }
    v.field.onkeydown = (event) => {
      if (!v.commands.key(event)) onEnter(event)
    }
    v.entry.onsubmit = (event) => {
      event.preventDefault()
      if (v.voice?.stop()) return
      if (view !== v || v.entry.hidden || v.submit.disabled || !ready(v.session)) return
      const text = record.text
      const turn = v.session.turn
      v.commands.close()
      // Without a name, choosing one is the point.
      const command = v.commands.recognized()
      if (configure && command?.command.name === 'model' && !command.args) {
        record.text = v.field.value = ''
        v.field.oninput()
        return navigate(v, () => configure(v.session))
      }
      run(
        record,
        'send',
        () =>
          send(
            record.id,
            text,
            record.files.map((f) => f.id),
            turn,
          ),
        () => {
          record.files = []
          record.text = record.jotted = ''
          if (current(record)) {
            view.field.value = ''
            fit(view.field)
            view.field.focus({ preventScroll: true })
          }
        },
      )
    }
    if (v.add) {
      const picker = get('.cv-entry input')
      v.add.onclick = () => picker.click()
      picker.onchange = () => {
        if (view === v && !v.entry.hidden) stage(record, picker.files)
        picker.value = ''
      }
    }
  }

  function show(session) {
    if (!session?.id) return hide()
    if (session.state === 'closed') {
      view?.voice?.dispose()
      if (view?.session.id === session.id && view.closed) return
      clear(session.id)
      view = { session: { id: session.id }, closed: true }
      root.hidden = false
      const reason = session.reason || session.error
      root.innerHTML =
        '<div class="cv-empty">' +
        icon('leaf', 24) +
        '<strong>Session ended</strong>' +
        (reason ? '<span role="alert">' + esc(reason) + '</span>' : '') +
        '<button type="button">Back to office</button></div>'
      root.querySelector('button').onclick = () => closePanel(view)
      return
    }
    const record = use(session)
    const first = !current(record)
    if (first) mount(session, record)
    view.session = session
    view.planning.hidden = !session.planning
    if (!session.planning) view.planning.open = false
    view.discarded = false
    root.dataset.provider = session.provider
    root.dataset.phase = session.state
    set(view.name, session.name || 'Agent')
    if (view.profile)
      view.profile.setAttribute('aria-label', 'View worker details for ' + view.name.textContent)
    set(view.provider, Object.hasOwn(hosts, session.provider) ? hosts[session.provider] : 'Agent')
    const previous = passLabel(session)
    view.previous.hidden = !previous
    set(view.previous, previous)
    const options = configure && !session.team
    const mode = session.mode ? ' · ' + modeLabel(session.provider, session.mode) : ''
    const labelModel = (session.model || (options ? 'Model & permissions' : '')) + mode
    set(view.model, labelModel + (options ? ' ▾' : ''))
    view.model.disabled = !options
    const newer = options && session.newer ? ' · A newer version is here' : ''
    view.model.classList.toggle('cv-newer', !!newer)
    view.model.title = options ? 'Model and permissions · ' + labelModel + newer : labelModel
    const label = [session.topic, session.folderLabel].filter(Boolean).join(' · ')
    set(view.folder, label)
    view.folder.title = label
    view.folder.parentElement.hidden = !label
    view.review.hidden = !(review && (session.patch ?? session.git))
    view.team.hidden = !(team && session.team)
    view.context.hidden = !label && !switchConversation && view.team.hidden
    set(view.state, dependencyLabel(session) || (session.lost && session.state === 'error' ? 'Reconnecting' : states[session.state]) || 'Connecting')
    update(first)
  }

  async function navigate(v, callback) {
    if (view !== v) return
    try {
      await callback(v.record.id)
    } catch (error) {
      if (view === v) issue(v.record, failure(error, 'Could not open that conversation.'))
    }
  }

  async function closePanel(v) {
    if (!v || view !== v) return
    try {
      await dismiss()
      if (view === v) hide()
    } catch (error) {
      if (v.record) issue(v.record, failure(error, 'Could not close this conversation.'))
    }
  }

  // Read a particular table or diagram in the existing conversation.
  // Re-anchor after the side panel's width transition changes line wrapping.
  root.addEventListener('garden-expand-reply', ({ target }) => {
    const v = view
    if (!v?.expand || !target.matches('.cv-table,.cv-drawing') || !root.contains(target)) return
    v.expand(true)
    target.focus({ preventScroll: true })
    const reveal = () => {
      if (view === v && document.activeElement === target && root.classList.contains('cv-focus'))
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    requestAnimationFrame(reveal)
    const panel = root.closest('aside')
    if (panel) Promise.allSettled(panel.getAnimations().map((m) => m.finished)).then(reveal)
  })
  root.addEventListener('click', (event) => event.stopPropagation())
  root.addEventListener('keydown', (event) => {
    if (!view) return
    event.stopPropagation()
    if (event.isComposing || event.defaultPrevented) return
    if (event.repeat && ['Enter', ' '].includes(event.key) && event.target.closest('button')) {
      event.preventDefault()
      return
    }
    const command = conversationShortcut(event, view.field)
    if (command === 'focusDecision') {
      event.preventDefault()
      requestTarget()?.focus()
      return
    }
    const navigateTo =
      command === 'invite' ? newConversation : command === 'conversations' && switchConversation
    if (
      navigateTo &&
      view.record &&
      !view.confirm &&
      !view.record.pending &&
      !view.action.contains(event.target)
    ) {
      event.preventDefault()
      navigate(view, navigateTo)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      if (view?.voice?.stop()) return
      if (view?.confirm) confirmAction(view, null)
      else if (view.expand && root.classList.contains('cv-focus')) view.expand(false)
      else closePanel(view)
    }
  })
  for (const name of ['dragenter', 'dragover', 'drop'])
    root.addEventListener(name, (event) => {
      if (!view || !event.dataTransfer?.types?.includes('Files')) return
      event.preventDefault()
      if (!canAttach || !view?.entry || view.entry.hidden || view.session.state === 'starting') return
      if (name === 'drop') {
        root.classList.remove('cv-drag')
        stage(view.record, event.dataTransfer.files)
      } else root.classList.add('cv-drag')
    })
  root.addEventListener('dragleave', (event) => {
    if (!root.contains(event.relatedTarget)) root.classList.remove('cv-drag')
  })
  root.addEventListener('paste', (event) => {
    if (
      event.clipboardData?.files?.length &&
      canAttach &&
      view?.entry &&
      !view.entry.hidden &&
      view.session.state !== 'starting'
    ) {
      event.preventDefault()
      stage(view.record, event.clipboardData.files)
    }
  })
  return { show, hide, clear, prepareDraft, requestTarget }
}
