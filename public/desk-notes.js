import { seatNotes } from './board.js'
import { boardAddress, openDecisions, ownerNote, ownerSeat } from './decisions.js'
import { stageLabel } from './review-stages.js'
import { esc, icon } from './studio-ui.js'

const done = '<button class="primary" data-act="close">Done</button>'

export function deskDecision(person, notes, board, writable) {
  if (!writable || !person.seat || person.parent) return ''
  const pending = openDecisions(notes).filter(
    (note) => !note.linked && board.resolve(note).person?.id === person.id,
  )
  if (!pending.length) return ''
  const label = pending.length === 1 ? 'Answer question' : pending.length + ' open · Answer oldest'
  return `<button data-decision="${esc(pending[0].id)}" aria-haspopup="dialog">${icon('messages-square', 14)} ${label}</button>`
}

export function noteList(updates, { scope, writableBoard, clockText, hosted }) {
  const notes = scope ? seatNotes(updates, scope) : updates
  if (!notes.length) return '<li><p>No updates yet.</p></li>'
  const pending = new Set(openDecisions(updates))
  return notes
    .slice()
    .reverse()
    .map((note) => {
      const canPost = !hosted && !note.linked && !note.branchChanged && writableBoard(note)
      const label = pending.has(note)
        ? 'Question for you'
        : note.seat === ownerSeat
          ? 'Owner reply'
          : stageLabel(note) || note.kind
      const meta = [boardAddress(note), note.worktreeLabel, label, clockText(note.at)]
        .filter(Boolean)
        .join(' · ')
      let action = ''
      if (canPost && !scope && pending.has(note))
        action = `<button class="reply" data-decision="${esc(note.id)}" aria-haspopup="dialog">Answer</button>`
      else if (canPost && note.to && !scope && !ownerNote(note))
        action = `<button class="reply" data-reply="${esc(note.seat)}" data-from="${esc(note.to)}">Reply</button>`
      return `<li class="note"><small>${esc(meta)}</small>${esc(note.text ?? '')}${action}</li>`
    })
    .join('')
}

// Resolve again at submission time. A poll can remove a question or switch
// the checkout while the dialog is open. Never redirect a draft to a new seat.
export function answerDecision(id, { notes, canWrite, sheet, request, refresh }) {
  const pending = () =>
    openDecisions(notes()).find((note) => note.id === id && !note.linked && canWrite(note))
  const question = pending()
  if (!question)
    return sheet('Desk question', '<p>This question is no longer open on the current board.</p>' + done)
  const origin = ['Seat ' + question.seat, question.worktreeLabel].filter(Boolean).join(' · ')
  sheet(
    'Question for you',
    `<p class="note"><small>${esc(origin)}</small>${esc(question.text)}</p>
    <form id="owner-reply" autocomplete="off">
      <label>Reply to seat ${question.seat}<input type="text" name="answer" required maxlength="280" placeholder="Write a short reply…"></label>
      <small>Stored on this local board only. A reply cannot approve work or send instructions to the host.</small>
      <small role="alert"></small>
      <button class="primary" type="submit">Post local reply</button>
    </form>`,
  )
  const form = document.getElementById('owner-reply')
  const field = form.elements.namedItem('answer')
  const submit = form.querySelector('button')
  const status = form.querySelector('[role=alert]')
  field.focus()
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (submit.disabled || !form.isConnected) return
    const current = pending()
    if (!current || ['seat', 'at', 'text', 'worktree'].some((key) => current[key] !== question[key])) {
      status.textContent = 'The question changed or is no longer available. Check the board again.'
      return
    }
    const text = field.value.trim()
    if (!text) {
      status.textContent = 'Write a short reply.'
      return
    }
    submit.disabled = true
    field.readOnly = true
    try {
      const response = await request('api/updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Garden': 'update' },
        body: JSON.stringify({
          enabled: true,
          kind: 'reply',
          seat: ownerSeat,
          to: question.seat,
          replyTo: id,
          text,
        }),
      })
      if (!response.ok) throw Error()
    } catch {
      status.textContent = 'Could not confirm the reply. Check the question, text and connection.'
      field.readOnly = false
      submit.disabled = false
      return
    }
    field.value = ''
    if (form.isConnected && form.closest('dialog')?.open) {
      sheet(
        'Reply posted',
        '<p>Seat ' + question.seat + ' can read your reply on the local board.</p>' + done,
      )
      document.querySelector('#contents [data-act=close]')?.focus()
    }
    await refresh()
  }
}
