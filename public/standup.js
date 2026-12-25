import { esc, icon, validPortrait } from './studio-ui.js'
import { sameRecovery } from './contracts-turn.js'
import { stamp } from './profile.js'
import { insideMarkup } from './inside.js'
import { tableVisit } from './return-table.js'

// Carry a non-actionable reference through the tour. Permission text,
// approval keys and private drafts are only available at the desk.
export function liveStandup(rows, waiting, replies = [], recoveries = []) {
  const byPerson = new Map(rows.map((row) => [row.personId, row]))
  const first = []
  for (const request of waiting) {
    const seat = byPerson.get(request.session)
    if (!seat || !request.attentionId) continue
    const { id, session, attention, attentionId, at, turn } = request
    first.push({
      personId: session,
      seat: seat.seat,
      level: seat.level,
      index: seat.index,
      name: seat.name,
      ...(seat.worktreeLabel && { worktreeLabel: seat.worktreeLabel }),
      at,
      source: 'Waiting for you',
      text:
        attention === 'approval'
          ? 'I need your permission before I can continue.'
          : 'I have a question for you.',
      request: { id, session, attention, attentionId, at, turn, state: 'waiting' },
    })
    byPerson.delete(session)
  }
  // Present the last safe stopping point after urgent decisions. Never
  // repeat a private message, failed request or error in the room.
  for (const row of recoveries) {
    const seat = byPerson.get(row.session)
    if (!seat || !sameRecovery(row, row)) continue
    const { id, session, turn, state, checkpoint, at } = row
    const kind = row.providerLimit?.kind
    first.push({
      personId: session,
      seat: seat.seat,
      level: seat.level,
      index: seat.index,
      name: seat.name,
      ...(seat.worktreeLabel && { worktreeLabel: seat.worktreeLabel }),
      at,
      source: kind === 'usage' ? 'Usage limit' : kind === 'rate' ? 'Rate limit' : 'Interrupted',
      text: 'I stopped mid-task. My last completed exchange is at my desk. Check what changed before continuing.',
      recovery: { id, session, turn, state, checkpoint, ...(kind && { providerLimit: { kind } }) },
    })
    byPerson.delete(session)
  }
  if (!first.length && !replies.length) return rows
  const ready = new Map(replies.map((r) => [r.session, r]))
  for (const row of rows) {
    if (row.kind === 'decision') first.push(row)
    else if (byPerson.has(row.personId)) {
      const reply = ready.get(row.personId)
      if (!reply) first.push(row)
      else {
        const { id, session, turn } = reply
        first.push({
          ...row,
          ...(row.idle && { text: 'I’ve left a reply at my desk.', at: reply.at }),
          reply: { id, session, turn, ...(reply.reviewedReply && { reviewedReply: true }) },
        })
      }
    }
  }
  return first
}

// Only the story is frozen. The office continues to receive new signals.
// Resolve a speaker by identity each time rather than trusting an old seat.
export function createTour(rows, { story = false, restore, motion = true, inside = false } = {}) {
  return {
    rows: rows.map((row) => ({ ...row, ids: row.ids?.slice() })),
    index: -1,
    story,
    inside,
    paused: !motion,
    delay: 0,
    restore,
  }
}

export function nextMoment(tour, locate, level, motion) {
  const row = tour.rows[++tour.index]
  if (!row) return false
  const target = row.personId && locate(row.personId)
  tour.level = motion && target ? target.level : level
  tour.speaker = target?.level === tour.level ? target.index : -1
  tour.age = 0
  tour.table = tableVisit(tour, locate)
  if (tour.inside) {
    if (tour.index === 0) tour.paused = !motion
    // Leave the last result in view until the viewer chooses what to try.
    if (tour.index === tour.rows.length - 1) tour.paused = true
    tour.delay = 8
    return true
  }
  if (row.request) tour.paused = true
  tour.delay = tour.story
    ? Math.min(6.5, Math.max(4.5, row.text.length / 14))
    : Math.max(5, Math.min(22, row.text.length / 14))
  return true
}

export function standupMarkup(
  tour,
  { reviewed, motion, offline, now, canVisit, canOpenReview, saving, partial, portrait },
) {
  const row = tour.rows[tour.index]
  const name = tour.table?.name || row.name || 'Desk ' + row.seat
  const face = validPortrait(portrait)
    ? `<img src="${portrait}" alt="" class="portrait" width="36" height="36">`
    : ''
  const action = (act, title, image, extra = '') =>
    `<button data-act="${act}" title="${title}" aria-label="${title}" ${extra}>${icon(image, 16)}</button>`
  if (tour.inside) return insideMarkup(tour, { motion, face, action })
  const done = row.ids?.every((id) => reviewed.ids.includes(id))
  const decision = row.kind === 'decision'
  const withdrawn = (row.request || row.reply || row.recovery || row.release) && row.withdrawn
  const detail = [
    tour.table?.place,
    row.worktreeLabel,
    row.ticket,
    withdrawn && row.release
      ? 'Previous finding'
      : withdrawn
        ? row.recovery
          ? 'Previous checkpoint'
          : row.reply
            ? 'Previous reply'
            : 'Previous request'
        : row.to || decision
          ? row.label
          : row.source,
  ]
    .filter(Boolean)
    .join(' · ')
  const count = tour.rows.length
  const more = tour.index + 1 < count
  const text =
    withdrawn && row.release
      ? 'That finding has been read or the watch has changed.'
      : withdrawn
        ? row.reply || row.recovery
          ? 'This conversation moved on. Check Conversations for the latest.'
          : 'That request changed. Check Conversations for the latest.'
        : row.text
  const letters = Array.from(text)
  const caption = letters.length > 128 ? letters.slice(0, 125).join('').trimEnd() + '…' : text
  return `<article class="standup-card">
    <div class="between">
      <span class="eyebrow">${tour.story ? 'Recent moments' : 'Standup'} · ${tour.index + 1} of ${count}</span>
      ${action('leave', 'End tour', 'x')}
    </div>
    <div role="status" aria-atomic="true">
      <div class="speaker">${face}<b>${esc(name)}</b>${row.at ? stamp(row.at, now) : ''}</div>
      <p class="note">${esc(caption)}</p>
      <small>${esc(detail)}${tour.story && partial ? ' · Partial history' : ''}</small>
    </div>
    <div class="tour-controls">
      ${action('restartTour', 'Replay standup', 'rotate-ccw')}
      ${motion ? action('pauseTour', tour.paused ? 'Play standup' : 'Pause standup', tour.paused ? 'play' : 'pause') : ''}
      ${row.ids ? action('sourceMoment', 'Show source', 'file-text') : ''}
      ${row.ids && !decision ? action('reviewMoment', done ? 'Reviewed' : 'Mark this update reviewed', done ? 'circle-check' : 'check', done || saving || offline ? 'disabled' : '') : ''}
      ${decision && !row.linked && !offline ? `<button data-decision="${esc(row.id)}" aria-haspopup="dialog">Answer</button>` : ''}
      ${row.request && !row.withdrawn && canVisit && !offline ? '<button data-act="openDecision">Open desk</button>' : ''}
      ${row.recovery && !withdrawn && canVisit && !offline ? '<button data-act="openCheckpoint">Visit desk</button>' : ''}
      ${row.reply && !row.withdrawn && canVisit && !offline ? `<button data-act="openReply">${row.reply.reviewedReply ? 'Review reply' : 'Read reply'}</button>` : ''}
      ${row.release && !withdrawn && canVisit && !offline ? '<button data-act="resident">View finding</button>' : ''}
      ${!row.release && !row.request && !row.reply && !row.recovery && canVisit && !offline ? `<button data-visit="${esc(row.personId)}">Visit</button>` : ''}
      ${canOpenReview && !offline ? '<button data-act="reviewDesk">Review desk</button>' : ''}
      <button class="tour-next" data-act="advance">${more ? 'Next' : 'Done'} ${icon(more ? 'chevron-right' : 'check', 14)}</button>
    </div>
  </article>`
}
