import { receptionDesk } from './office-reception.js'
import { isReception } from './contracts-intake.js'
import { editOptions } from './desk-options.js'
import { sameRecovery } from './contracts-turn.js'
import { applyPresence } from './contracts-presence.js'
import { briefProblem, dependencyLabel, teamLimits } from './contracts-team.js'
import { mountBranch } from './branch-request.js'
import { mountDelivery } from './delivery.js'
import { reviewDesk } from './change-review.js'
import { showDocument } from './document-window.js'
import { teamPlanner } from './team-planner.js'
import { conversationName, conversationWorker } from './roster.js'
import { request } from './api.js'
import { conversationPanel } from './conversation.js'
import { passDesk, sameDeskReply } from './continuity.js'
import { messageLimit, messageOk } from './conversation-drafts.js'
import {
  conversationChooser,
  providerName,
  sameDecision,
  sameReply,
  waitingConversations,
} from './desk-choice.js'
import { bringWork } from './bring-work.js'
import { deskInvitations } from './desk-invitation.js'
import { contact } from './contact.js'
import { esc } from './studio-ui.js'

const errors = {
  uncertain: 'The new provider did not confirm the note. Check its history. Nothing will be retried.',
  noImages: 'This Copilot CLI doesn’t support images. Remove the image and send again.',
  folderChanged: 'An automatic folder changed or is in use. Go back and check worktrees again.',
  trialUnready:
    'The trial can’t start. Both folders need to be clean at the same commit, the trial needs its own branch, and nobody else can be working there.',
  staleReview: 'The tracked changes or revision changed. Refresh the patch before sending.',
  limited: 'Check the team plan. This assignment is paused, busy or closed.',
  changed: 'This conversation or folder changed. Review the current desk before trying again.',
  draftSize: 'Save a shorter note here. The local copy holds about 4 KB of text.',
  busy: 'This worker or desk is already busy. Check its current status.',
  externalBusy: 'Claude Code may still have this chat open. Close it there, then try again once its status is available.',
  resumeFailed:
    'Could not reopen this thread. Check its provider history, account and folder access. No new chat was started.',
  missing: 'This provider is unavailable. Verify the installation and review the folder again.',
  expired: 'This preview expired. Go back to review it again.',
  unavailable: 'The provider did not confirm the request. Check the account and session before retrying.',
  invalid: 'Check the desk name, model, message or attachment.',
  offline: 'Lost contact with this project. No message will be retried.',
  badName: 'Add a name after the command, up to 72 characters, such as /rename Checkout tests.',
  unknownModel: 'This agent doesn’t list that model. Send /model by itself to choose one.',
  commandFiles: 'This command can’t take files. Remove them, or finish the current turn, and send it again.',
  lost: 'The connection didn’t come back, so your message was not sent. The desk is kept. Try again in a moment.',
}
export async function conversationRequest(
  body,
  signal,
  route = body.action === 'attach' ? 'attachment' : 'conversations',
) {
  let result
  try {
    const response = await request('api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Garden': route },
      cache: 'no-store',
      keepalive: ['withdrawPass', 'jot'].includes(body.action),
      signal,
      body: JSON.stringify(body),
    })
    if (response.ok) result = await response.json()
    else if (response.status === 400 || response.status === 413) result = { status: 'invalid' }
  } catch {}
  if (body.action === 'pass' && result?.status === 'notStarted') return result
  if (!result || !['ok', 'preview'].includes(result.status))
    throw Error(errors[result?.status] || errors.offline, { cause: result?.status })
  return result
}

export { applyPresence } from './contracts-presence.js'
function base64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(Error('Could not read the selected file.'))
    reader.readAsDataURL(file)
  })
}

export function deskChat({
  experiments,
  root,
  modal,
  sheet,
  context,
  changed,
  focus,
  done,
  background,
  profile,
  plan,
  activityTick,
  desksChanged,
  openFolder,
  cloud,
  modelNews,
}) {
  const away = new Set()
  const line = contact()
  let welcomed = false,
    reseated = false
  const planning = new Set()
  let rows = [],
    news = [],
    selected,
    detail,
    revision,
    controller,
    timer,
    enabled = false,
    resting = false,
    paused = false,
    ended = ''
  const lookup = (id) => rows.find((r) => r.id === id)
  // Starting over gives a desk another thread. Until the office has drawn it
  // there, the earlier one still leads to the same conversation.
  const former = new Map()
  const person = (session) =>
    rows.find((r) => r.session === session && r.state !== 'closed') ??
    (former.has(session) ? rows.find((r) => r.id === former.get(session) && r.state !== 'closed') : undefined)
  const ctx = () => {
    const current = context()
    return {
      ...current,
      name: (row) => conversationName(row, current.cast),
      folderLabel: (tree) =>
        tree === null
          ? current.folder
          : (current.trees.find((t) => t.id === tree)?.label ?? 'Unavailable folder'),
    }
  }
  const call = async (body, signal) => {
    if (!ctx().available) throw Error(errors.offline)
    const result = await conversationRequest(body, signal)
    // Someone gained or gave up a desk. Show it without another look around.
    if (['rememberClaude', 'rememberNative', 'forget'].includes(body.action)) desks.load()
    return result
  }
  let focusRequest
  const visit = (id, decision = false) => {
    if (lookup(id)?.state === 'closed') return
    focusRequest = decision ? id : undefined
    focus(id)
    refresh()
  }
  const team = teamPlanner({
    sheet,
    modal,
    context: ctx,
    plan,
    visit,
    conversation: (options) => chooser.launch(options),
    profiles: async () => (await conversationRequest({ action: 'status' }, undefined, 'practice')).profiles,
    catalog: () => call({ action: 'catalog' }),
    async call(body) {
      if (!ctx().available) throw Error(errors.offline)
      const result = await conversationRequest(body, undefined, 'team')
      if (body.action !== 'status' && body.action !== 'preview') refresh()
      return result
    },
  })
  const chooser = conversationChooser({
    sheet,
    modal,
    context: ctx,
    call,
    visit,
    background,
    opened(id, draft, intake) {
      if (intake) planning.add(id)
      if (draft) panel.prepareDraft(id, draft)
      visit(id)
    },
    team,
    bring: () => bring(),
  })
  const bring = bringWork({
    sheet,
    modal,
    context: ctx,
    call,
    launch: (options) => chooser.launch(options),
    list: () => chooser.list(),
    cloud,
  })
  const desks = deskInvitations({
    call,
    context: ctx,
    launch: (options) => chooser.launch(options),
    bring,
    changed: () => desksChanged?.(),
    openFolder,
  })
  // The office opens the same desk next time.
  function look(id) {
    reseated = true
    if (ctx().available) call({ action: 'look', ...(id && { id }) }).catch(() => {})
  }
  function hide() {
    if (!selected) return
    detail = selected = undefined
    panel.hide()
    look()
    refresh()
  }
  function select(session) {
    const row = person(session)
    if (!row || !enabled) return hide()
    if (row.id !== selected) {
      selected = row.id
      detail = undefined
      panel.hide()
      look(row.id)
      refresh()
    }
    if (detail?.id === row.id && !resting) display(detail)
  }
  function display(data) {
    const office = ctx()
    panel.show({
      ...data,
      planning: planning.has(data.id) && isReception(data),
      git: office.git && !data.workspace,
      patch: data.workspace ? desks.allows(data.tree, 'git') : office.git,
      name: office.name(data),
      folderLabel: data.workspace ?? office.folderLabel(data.tree),
    })
    if (focusRequest === data.id) {
      focusRequest = undefined
      if (!modal.open && data.state === 'waiting')
        root.querySelector('.cv-action:not([hidden])')?.focus({ preventScroll: true })
    }
  }
  function requireRow(id) {
    const row = lookup(id)
    if (!enabled || paused || !row || row.state === 'closed') throw Error(errors.offline)
    return row
  }
  async function perform(body) {
    requireRow(body.id)
    if (['send', 'interrupt'].includes(body.action) && !body.turn) throw Error(errors.changed)
    try {
      return await call(body)
    } finally {
      refresh()
    }
  }
  async function send(id, text, attachments = [], turn) {
    const intake = planning.has(id) && isReception(requireRow(id))
    const { command } = await perform({ action: 'send', id, text, attachments, turn, ...(intake && { intake }) })
    // A command isn't the goal Maya is waiting for.
    if (!command) planning.delete(id)
    if (detail?.id === id) display(detail)
  }
  function details(row) {
    const office = ctx()
    const title = [office.name(row), row.topic].filter(Boolean).join(' · ')
    const subtitle = [
      providerName(row.provider),
      row.model,
      row.workspace ?? office.folderLabel(row.tree),
      row.state
        ? 'Desk ' + row.seat + ' · ' + (dependencyLabel(row) ?? row.state)
        : new Date(row.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
      row.team ? 'Team assignment' : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
    return { title, subtitle }
  }
  function describe(row) {
    const { title, subtitle } = details(row)
    return title + ' · ' + subtitle
  }
  function handoff(source, text, suggestedTopic, discussion, edited) {
    const targets = rows.filter((r) => r.id !== source && ['idle', 'error'].includes(r.state))
    const from = lookup(source)
    if (!from && source !== null) return
    const contents = edited ?? (from ? 'From ' + ctx().name(from) + ':\n' + text : text)
    sheet(
      from ? 'Forward a reply' : 'Discuss release',
      `<div id="chat-forward" class="chat-setup">${
        targets.length
          ? `<label>Recipient<select>${targets.map((r, i) => `<option value="${i}">${esc(describe(r))}${discussion && r.character === discussion ? ' · Linked to Iris' : ''}</option>`).join('')}</select></label>`
          : ''
      }
      <label>Review message<textarea maxlength="${messageLimit}" rows="7"></textarea></label>
      <small>Review for private details. Send to desk sends immediately. New and resumed conversations open with an unsent draft.</small>
      <small role="status"></small>
      ${targets.length ? '<button class="primary" data-forward>Send to desk</button>' : ''}
      <button class="${targets.length ? 'secondary' : 'primary'}" data-new-draft>Draft in new conversation</button>
      ${from ? '<button class="secondary" data-plan-reply>Use as team context</button>' : '<div data-saved-draft hidden></div>'}</div>`,
    )
    const form = modal.querySelector('#chat-forward')
    const line = form.querySelector('textarea'),
      button = form.querySelector('[data-forward]'),
      fresh = form.querySelector('[data-new-draft]'),
      target = form.querySelector('select'),
      note = form.querySelector('[role=status]')
    line.value = contents
    function valid() {
      if (messageOk(line.value)) return true
      note.textContent = 'Use 1 to ' + messageLimit.toLocaleString('en-US') + ' characters.'
      return false
    }
    const backToDraft = () => handoff(source, text, suggestedTopic, discussion, line.value)
    if (from)
      form.querySelector('[data-plan-reply]').onclick = () => {
        const context = line.value.trim()
        if (!context || briefProblem('Plan', context)) {
          note.textContent =
            'Choose a shorter excerpt without hidden characters, up to ' + teamLimits.brief + ' characters.'
          return
        }
        team.fromReply(context, (draft) => handoff(source, text, suggestedTopic, discussion, draft.context))
      }
    fresh.onclick = () => {
      if (valid()) chooser.launch({ draft: line.value, suggestedTopic, backToDraft })
    }
    if (!from) {
      const saved = form.querySelector('[data-saved-draft]')
      // The watch has no thread of its own. Reuse the provider's saved
      // conversation only after the regular folder and trust preview.
      call({ action: 'catalog' })
        .then(({ recent }) => {
          if (!form.isConnected || !modal.open || !ctx().available) return
          const links = recent.filter((r) => !r.open && !r.missing)
          if (!links.length) return
          const options = links.map(
            (r, i) =>
              `<option value="${i}" ${discussion === r.id ? 'selected' : ''}>${esc(describe(r))}${discussion === r.id ? ' · Linked to Iris' : ''}</option>`,
          )
          saved.innerHTML = `<details><summary>Continue a recent conversation</summary>
          <label>Saved thread<select>${options.join('')}</select></label>
          <button class="secondary" data-resume-draft>Review and resume with draft</button></details>`
          saved.hidden = false
          saved.querySelector('button').onclick = () => {
            const card = links[+saved.querySelector('select').value]
            if (!line.disabled && card && valid()) chooser.launch({ card, draft: line.value, backToDraft })
          }
        })
        .catch(() => {
          if (form.isConnected) note.textContent = 'Could not check Recent. Your draft is still here.'
        })
    }
    if (!button) return
    button.onclick = async () => {
      const dest = targets[+target.value]
      if (!valid()) return
      fresh.disabled = button.disabled = target.disabled = line.disabled = true
      try {
        await perform({ action: 'send', id: dest.id, text: line.value, turn: dest.turn })
        if (form.isConnected && modal.open) {
          modal.close()
          visit(dest.id)
        }
      } catch (e) {
        note.textContent = e.message
        fresh.disabled = button.disabled = target.disabled = line.disabled = false
      }
    }
  }
  function review(id, snapshot) {
    const row = requireRow(id)
    const office = ctx()
    // An added folder shows its patch once Git is agreed there. Commits and
    // branches stay with the main project.
    if (row.workspace ? !desks.allows(row.tree, 'git') : !office.git) return
    const binding = (action) => {
      let turn
      return {
        async read() {
          // Standup already fetched the matching turn before leaving its card.
          const result = action === 'review' && snapshot ? snapshot : await call({ action, id })
          if (action === 'review') snapshot = undefined
          turn = result.turn
          return result.review
        },
        send: ({ expected, text, base, branch }) => {
          const proof =
            action === 'bases'
              ? { worktree: { base, branch, expected } }
              : { [action === 'review' ? 'expected' : 'delivery']: expected }
          return perform({ action: 'send', id, text, turn, ...proof })
        },
      }
    }
    const name = office.name(row)
    const opening = reviewDesk({
      sheet,
      modal,
      name,
      folder: row.workspace ?? office.folderLabel(row.tree),
      showExchange: !!snapshot,
      ...binding('review'),
    })
    if (row.workspace) return opening
    const root = document.createElement('div')
    modal.querySelector('#review-desk').append(root)
    mountDelivery({ root, name, ...binding('delivery') })
    const separate = document.createElement('div')
    root.after(separate)
    mountBranch({ root: separate, name, ...binding('bases') })
    return opening
  }
  const panel = conversationPanel({
    voice: true,
    saveVoice: perform,
    jot: (id, turn, text) => call({ action: 'jot', id, turn, text }),
    review,
    pages(id, anchor) {
      const row = requireRow(id)
      showDocument(anchor, { chat: id, place: row.workspace ?? ctx().folderLabel(row.tree) })
    },
    savedDraft: perform,
    commands: async (id) => (await call({ action: 'commands', id })).commands ?? [],
    departure: async (id) => (await call({ action: 'departure', id })).review,
    root,
    send,
    resumePlanning(id) {
      if (detail?.id !== id || !isReception(detail)) return
      planning.add(id)
      display(detail)
    },
    skipPlanning(id) {
      planning.delete(id)
      if (detail?.id === id) display(detail)
    },
    profile,
    team,
    configure: (session) => editOptions({ session, sheet, modal, perform }),
    newConversation: (id) => chooser.launch({ from: lookup(id) }),
    switchConversation: (id) => chooser.list(lookup(id)),
    interrupt: (id, turn) => perform({ action: 'interrupt', id, turn }),
    respond: (id, key, answer) => perform({ action: 'respond', id, key, ...answer }),
    async attach(id, file) {
      requireRow(id)
      return (await call({ action: 'attach', id, name: file.name, data: await base64(file) })).file
    },
    detach: (id, file) => call({ action: 'detach', id, file }),
    discard: (id) => perform({ action: 'discard', id }),
    async stop(id) {
      await call({ action: 'close', id })
      panel.clear(id)
      if (selected === id) {
        hide()
        done()
      }
      refresh()
    },
    handoff,
    planReply(id, text, goal) {
      const row = lookup(id)
      if (modal.open || !row || row.state === 'closed') return
      // Longer replies need a human-selected excerpt. Never truncate evidence.
      if (briefProblem('Plan', text)) return handoff(id, text)
      return team.fromIntake(text, goal, row.provider)
    },
    pass(source, current, reserve, checkpoint) {
      return passDesk({
        request,
        experiments: experiments?.(),
        check: () => {
          if (enabled && !resting && ctx().available) chooser.list()
        },
        source,
        checkpoint,
        modal,
        sheet,
        current: () =>
          enabled &&
          !paused &&
          !resting &&
          ctx().available &&
          selected === source.id &&
          current() &&
          sameDeskReply(source, lookup(source.id)),
        async call(body) {
          if (body.action === 'previewPass' && source.previousCharacter) {
            const key = conversationWorker(source)
            if (key && ctx().cast?.[key]) return call({ ...body, useCurrentLook: true })
          }
          if (body.action !== 'pass') return call(body)
          try {
            return await reserve(() => call(body))
          } finally {
            refresh()
          }
        },
        opened: (id) => {
          if (enabled && !resting && ctx().available) visit(id)
        },
      })
    },
    dismiss: () => {
      hide()
      done()
    },
  })
  function refresh() {
    clearTimeout(timer)
    controller?.abort()
    if (enabled && !resting) timer = setTimeout(() => watch(true), 0)
  }
  function acceptStatus(response, id) {
    const old = rows
    revision = response.revision
    rows = response.rows
    news = response.models ?? []
    modelNews?.(news, rows)
    for (const id of planning) {
      const row = lookup(id)
      if (!row || row.state === 'closed') planning.delete(id)
    }
    // A desk can end in another tab during a visit to the example.
    for (const id of away) {
      const row = lookup(id)
      if (!row || row.state === 'closed') panel.clear(id)
    }
    away.clear()
    for (const r of old) {
      const now = lookup(r.id)
      if (!now || now.state === 'closed') panel.clear(r.id)
      if (now?.character && r.character && now.state !== 'closed' && now.session !== r.session) {
        former.set(r.session, r.id)
        if (r.id === selected) focus(r.id)
      }
      if (r.state !== 'closed' && now?.state === 'closed' && now.reason) ended = r.name + ' · ' + now.reason
    }
    if (id && id === selected) {
      detail = response.view
      if (detail) display(detail)
      else hide()
    }
    const needsUpdate = paused || JSON.stringify(old) !== JSON.stringify(rows)
    paused = false
    activityTick?.(rows)
    if (needsUpdate) {
      chooser.update(rows, response.passWarnings)
      changed()
    }
    // Whoever was here when the office last closed comes back to their desk.
    // The office decides who, and does it once however many windows ask.
    if (!welcomed) {
      welcomed = true
      call({ action: 'comeBack' }).catch(() => {})
    }
    // The desk that was open when the office closed opens again, once, unless
    // somebody has already gone to another one.
    const left = !reseated && !selected && !modal.open && rows.find((r) => r.wasOpen && r.state === 'idle')
    if (left) {
      reseated = true
      visit(left.id)
    }
    // The first check waits for a live office. A failed one is tried again.
    if (needsUpdate || !desks.loaded) desks.load()
  }
  async function watch(immediate) {
    if (!enabled || resting) return
    const job = new AbortController()
    controller = job
    const id = selected
    let delay = 140
    try {
      const response = await call(
        { action: 'status', ...(id && { id }), ...(!immediate && !paused && { revision }) },
        job.signal,
      )
      if (job.signal.aborted || !enabled) return
      line.heard()
      acceptStatus(response, id)
      if (!rows.some((r) => r.state !== 'closed')) delay = 3200
    } catch {
      if (job.signal.aborted) return
      const lost = line.missed()
      if (!paused && lost) {
        paused = true
        activityTick?.(null)
        panel.hide()
        detail = undefined
        changed()
      }
      delay = paused ? 2300 : 1200
    } finally {
      if (enabled && !job.signal.aborted) timer = setTimeout(() => watch(false), delay)
    }
  }
  function enable(value) {
    if (value === enabled) return
    enabled = value
    if (!value) {
      controller?.abort()
      clearTimeout(timer)
      // Switching to Example leaves this project's real conversations
      // alone. Forget their drafts only after a confirmed end.
      for (const row of rows) away.add(row.id)
      panel.hide()
      detail = selected = revision = focusRequest = undefined
      rows = []
      modelNews?.([], rows)
      ended = ''
      paused = false
      desks.forget()
    } else refresh()
  }
  function setResting(value) {
    resting = value
    if (value) {
      paused = true
      controller?.abort()
      clearTimeout(timer)
      detail = revision = focusRequest = undefined
      panel.hide()
    } else if (enabled) refresh()
    else paused = false
  }
  const discussion = {
    describe,
    details,
    catalog: () => call({ action: 'catalog' }),
    launch: chooser.launch,
    async visit(row, draft, here, intake = false) {
      const { view } = await call({ action: 'status', id: row.id })
      if (!here() || view?.id !== row.id || view.character !== row.character) return false
      if (!enabled || paused || resting || !ctx().available) throw Error()
      const current = requireRow(row.id)
      if (!row.character || current.character !== row.character) throw Error()
      if (intake && (!isReception(view) || !isReception(current))) return false
      if (
        draft &&
        (view.state !== 'idle' ||
          view.staged ||
          view.turn !== row.turn ||
          current.turn !== view.turn ||
          !panel.prepareDraft(row.id, draft))
      ) return false
      if (intake && view.state === 'idle' && !view.staged) planning.add(row.id)
      modal.close()
      visit(row.id, view.state === 'waiting')
      return true
    },
  }
  return {
    askMaya: receptionDesk({ ...discussion, modal, sheet, available: () => enabled && !resting && !paused && ctx().available }),
    enable,
    setResting,
    select,
    hide,
    lookup,
    person,
    activityRow: session => enabled && !paused && !resting ? person(session) : undefined,
    requestTarget() {
      if (enabled && !paused && !resting && selected && sameDecision(detail, lookup(selected)))
        return panel.requestTarget()
    },
    waiting: () => (!paused && enabled ? waitingConversations(rows) : []),
    recoveries: () => (!paused && enabled ? rows.filter((row) => sameRecovery(row, row)) : []),
    replies: () => (!paused && enabled ? rows.filter((row) => sameReply(row, row)) : []),
    async visitMoment(row, stillHere) {
      const before = revision
      const response = await call({ action: 'status' })
      if (!stillHere() || !enabled || resting || paused) return false
      // Reopening standup immediately must see any replacement we just
      // verified. Retire the pending poll so it cannot restore stale rows.
      if (!selected && before === revision && response.revision !== revision) {
        refresh()
        acceptStatus(response)
      }
      const latest = response.rows
      const decision = row.state === 'waiting'
      const matches = decision ? sameDecision : row.checkpoint ? sameRecovery : sameReply
      if (
        !stillHere() ||
        !matches(row, lookup(row.id)) ||
        !matches(
          row,
          latest.find((r) => r.id === row.id),
        )
      )
        return false
      let snapshot
      const current = lookup(row.id)
      if (row.reviewedReply && (current?.workspace ? desks.allows(current.tree, 'git') : ctx().git)) {
        snapshot = await call({ action: 'review', id: row.id })
        if (
          !stillHere() ||
          snapshot.turn !== row.turn ||
          snapshot.review?.followUp?.state !== 'returned' ||
          !sameReply(row, lookup(row.id))
        )
          return false
      }
      visit(row.id, decision)
      if (snapshot) await review(row.id, snapshot)
      return true
    },
    get ended() {
      return ended
    },
    acknowledge() {
      ended = ''
    },
    get paused() {
      return paused
    },
    get open() {
      return !!selected
    },
    get count() {
      return rows.filter((r) => r.state !== 'closed').length
    },
    team,
    discussion,
    terminalRecipients: () => rows.filter((r) => r.state === 'idle' && !r.staged).map((r) => ({id:r.id,name:ctx().name(r)})),
    async draftForDesk(id, text) {
      const row = lookup(id)
      if (!row || row.state !== 'idle' || row.staged) return false
      return discussion.visit(row,text,() => !modal.open && enabled && !resting).catch(() => false)
    },
    discussRelease: (text, topic, discussion) => handoff(null, text, topic, discussion),
    launch: chooser.launch,
    continueHere: chooser.continueHere,
    async reviewRecent(id) {
      const result = await call({action:'catalog'}).catch(()=>null)
      if (!enabled || paused || resting || modal.open) return
      const card = result?.recent?.find((r) => r.id === id && !r.open && !r.missing && !r.elsewhere)
      return card ? chooser.launch({card}) : chooser.list()
    },
    list: chooser.list,
    bring,
    desks,
    nameOf: (row) => ctx().name(row),
    // The person says who moves. Each keeps the conversation and permissions.
    moveModel: ({ id, turn, mode = '', newer }) =>
      perform({ action: 'configure', id, turn, mode, model: newer.model, trusted: true }),
    seenModel: (note) => call({ action: 'modelSeen', note }),
    merge: (history, trees) => applyPresence(history, rows, trees),
    mark(people) {
      for (const p of people) {
        const row = person(p.id)
        if (!row || p.presence?.kind !== 'conversation' || p.presence.visit !== row.id) continue
        if (!p.worker?.startsWith('chat:')) p.name = row.name
        p.invited = true
        p.invitedDesk = row.seat
        if (row.receipts?.length) p.receipts = row.receipts
        p.dependency = dependencyLabel(row)
        p.type =
          { idle: 'idle', waiting: 'waiting', error: 'error' }[row.state] ??
          (p.type === 'stale' ? 'working' : p.type)
      }
    },
  }
}
