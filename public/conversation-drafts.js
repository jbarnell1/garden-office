import { conversationLimits, validMessage } from './contracts-conversation.js'
import { isOpaque } from './contracts-identity.js'

// This store lives only as long as the panel. Never retain the session, feed,
// host prompt details or original File objects here.
export const messageLimit = conversationLimits.message
export const maxFiles = conversationLimits.files
export const messageOk = (value) => validMessage(value)
export const failure = (error, fallback) =>
  typeof error?.message === 'string' && error.message ? error.message : fallback

// Separate, explicit local copy. Never preload saved text into the panel
// or overwrite a live draft, a staged attachment or another tab's edit.
export function draftShelf(v, button, invoke) {
  const toggle = button('draft')
  const shelf = toggle.parentElement
  const options = toggle.nextElementSibling
  const save = button('saveDraft')
  const restore = button('readDraft')
  const remove = button('clearDraft')
  const { field, record } = v
  let key, turn
  const expand = (show) => {
    options.hidden = !show
    toggle.setAttribute('aria-expanded', String(show))
  }
  toggle.onclick = () => expand(options.hidden)
  const empty = () => !record.text && !field.value && !record.files.length && !v.session.staged
  for (const control of [save, restore, remove]) {
    control.onclick = () => {
      if (shelf.hidden || options.hidden || control.hidden || control.disabled || record.pending) return
      const draftKey = key
      const current = turn
      const payload = { draftKey, turn: current }
      if (control === save) payload.text = record.text
      invoke(control.dataset.chat, payload, (result) => {
        expand(false)
        if (control !== restore) return
        if (
          !empty() ||
          v.session.turn !== current ||
          v.session.draftKey !== draftKey ||
          !messageOk(result.text)
        )
          throw Error('The editor changed. Your current text is safe. Check the saved draft again.')
        field.value = result.text
        field.oninput()
        field.focus({ preventScroll: true })
      })
    }
  }
  return () => {
    const { session } = v
    if (session.draftKey !== key || session.turn !== turn || v.entry.hidden) expand(false)
    key = session.draftKey
    turn = session.turn
    const saved = isOpaque(key)
    const offer = messageOk(record.text)
    shelf.hidden = !!session.team || (!saved && (key !== null || !offer))
    if (shelf.hidden) return expand(false)
    toggle.disabled = save.disabled = remove.disabled = !!record.pending
    toggle.textContent = saved ? 'Saved draft' : 'Save draft…'
    save.hidden = !offer
    save.textContent = saved ? 'Replace copy' : 'Save here'
    restore.hidden = remove.hidden = !saved
    restore.disabled = !!record.pending || !empty()
    options.querySelector('small').textContent = saved
      ? 'One local text copy. ' +
        (empty() ? 'Review before sending.' : 'Empty the editor and remove files to restore.')
      : 'Keep this text in Recent on this computer, unencrypted. No files or automatic updates.'
  }
}

// Other windows and reloads can leave pending uploads without a corresponding
// chip in this draft. Never remove those without a separate confirmation.
export const hasUnclaimedFiles = (record, staged) =>
  Number.isSafeInteger(staged) &&
  staged > record.files.length &&
  !record.files.some((f) => f.busy) &&
  !record.pending

// The server validates actual content. Browser MIME may be absent for source
// files. Never send an attachment automatically when staging completes.
export function fileProblem(file) {
  if (!file || !file.name || !Number.isSafeInteger(file.size) || file.size <= 0)
    return 'Choose a nonempty file.'
  const image =
    /^image\/(png|jpeg|gif|webp)$/i.test(file.type) ||
    (!file.type && /\.(png|jpe?g|gif|webp)$/i.test(file.name))
  if (!image && /^image\//i.test(file.type)) return 'Choose a PNG, JPEG, WebP or GIF image.'
  if (image && file.size > conversationLimits.imageBytes)
    return 'Choose an image up to ' + conversationLimits.imageBytes / 1024 ** 2 + ' MiB.'
  if (!image && file.size > conversationLimits.textBytes)
    return 'Choose a text or code file up to ' + conversationLimits.textBytes / 1024 + ' KiB.'
}

export function conversationDrafts({ attach, detach, refresh, jot }) {
  const drafts = new Map()
  // Unsent text goes to the office shortly after each pause in typing, so
  // nothing is lost when a window closes. It is never sent to a provider.
  function note(record, turn) {
    if (!jot || !turn || record.pending || (record.text === record.jotted && !record.jotting)) return
    record.jotTurn = turn
    clearTimeout(record.jotting)
    record.jotting = setTimeout(() => save(record), 400)
  }
  function save(record) {
    clearTimeout(record.jotting)
    record.jotting = undefined
    const { text, jotTurn } = record
    if (!retained(record) || record.pending || text === record.jotted) return
    const before = record.jotted
    record.jotted = text
    Promise.resolve(jot(record.id, jotTurn, text.slice(0, messageLimit))).catch(() => {
      // Try again at the next change or status update.
      if (record.jotted === text) record.jotted = before
    })
  }
  const flush = () => {
    for (const record of drafts.values()) if (record.jotting) save(record)
  }
  const retained = (record) => drafts.get(record.id) === record
  async function release(id, ref) {
    if (!ref) return
    try {
      await detach?.(id, ref)
    } catch {
      // The connection may already have closed. Any remaining uploads
      // can be discarded at that desk if the user reconnects.
    }
  }
  function clear(id) {
    if (id === undefined) {
      for (const key of drafts.keys()) clear(key)
      return
    }
    const record = drafts.get(id)
    if (!record) return
    clearTimeout(record.jotting)
    drafts.delete(id)
    record.text = ''
    if (!['send', 'discard', 'stop'].includes(record.pending))
      for (const f of record.files) if (!f.busy) release(id, f.id)
    record.files = []
    record.answered.clear()
    delete record.question
    delete record.task
    delete record.error
  }
  function use({ id, prompts = [], typed }) {
    let record = drafts.get(id)
    if (!record) {
      const text = typeof typed === 'string' ? typed : ''
      record = { id, text, jotted: text, files: [], answered: new Set() }
      drafts.set(id, record)
    }
    const active = (key) => prompts.some((p) => p.key === key)
    if (record.question && !active(record.question.key)) delete record.question
    for (const key of record.answered) if (!active(key)) record.answered.delete(key)
    // A cancelled request can't lock the next one or report a late failure
    // over its replacement. A new request always gets a new key.
    if (record.task?.prompt && !active(record.task.prompt)) {
      record.pending = ''
      record.task = undefined
    }
    return record
  }
  function issue(record, text) {
    if (!retained(record)) return
    record.error = text
    refresh(record)
  }
  async function run(record, kind, invoke, success, prompt) {
    if (!retained(record) || record.pending) return
    const task = { prompt }
    record.task = task
    record.pending = kind
    record.error = ''
    refresh(record)
    try {
      await invoke()
      if (record.task !== task) return
      if (prompt) {
        record.answered.add(prompt)
        if (record.question?.key === prompt) delete record.question
      }
      success?.()
    } catch (error) {
      if (record.task === task)
        record.error = failure(error, 'Could not confirm this action. Check the session and try again.')
    } finally {
      if (record.task === task) {
        delete record.task
        record.pending = ''
        refresh(record)
      }
    }
  }
  function stage(record, files) {
    if (!attach || !retained(record) || record.pending) return
    const batch = Array.from(files)
    if (!batch.length) return
    if (batch.length + record.files.length > maxFiles)
      return issue(record, 'Attach up to ' + maxFiles + ' files per message.')
    const problem = batch.map(fileProblem).find(Boolean)
    if (problem) return issue(record, problem)
    record.error = ''
    const pending = batch.map((file) => {
      const item = { name: file.name, busy: true }
      Object.defineProperty(item, 'source', { value: file })
      record.files.push(item)
      return upload(record, item, file)
    })
    refresh(record)
    return Promise.all(pending)
  }
  async function upload(record, item, file) {
    try {
      const result = await attach(record.id, file)
      if (!retained(record)) return release(record.id, result?.id)
      if (!result?.id) throw Error('The file could not be attached.')
      item.id = result.id
      item.name = result.name || item.name
    } catch (error) {
      if (!retained(record)) return
      record.files = record.files.filter((f) => f !== item)
      record.error = failure(error, 'The file could not be attached.')
    } finally {
      item.busy = false
      if (retained(record)) refresh(record)
    }
  }
  async function removeFile(record, item) {
    if (!retained(record) || item.busy || record.pending || !record.files.includes(item)) return
    item.busy = true
    refresh(record)
    try {
      await detach?.(record.id, item.id)
      record.files = record.files.filter((f) => f !== item)
    } catch (error) {
      if (retained(record)) record.error = failure(error, 'Could not remove that file. Try again.')
    } finally {
      item.busy = false
      if (retained(record)) refresh(record)
    }
  }
  function prepareDraft(id, text) {
    if (!id || !messageOk(text)) return false
    // Applying an optional draft must never reconcile or clear a live prompt.
    const record = drafts.get(id) ?? use({ id })
    if (record.text || record.pending || record.files.length || record.question || record.answered.size)
      return false
    record.text = text
    return true
  }
  return { use, clear, issue, run, stage, removeFile, prepareDraft, note, flush }
}
