import { esc, icon } from './studio-ui.js'
import { stamp } from './profile.js'

// Only the story is frozen. The office continues to receive new signals.
// Resolve a speaker by identity each time rather than trusting an old seat.
export function createTour(rows, { story = false, restore, motion = true } = {}) {
  return {
    rows: rows.map((row) => ({ ...row, ids: row.ids?.slice() })),
    index: -1,
    story,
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
  tour.delay = tour.story
    ? Math.min(6.5, Math.max(4.5, row.text.length / 14))
    : Math.max(5, Math.min(22, row.text.length / 14))
  return true
}

export function standupMarkup(tour, { reviewed, motion, offline, now, canVisit, saving, partial, portrait }) {
  const row = tour.rows[tour.index]
  const name = row.name || 'Desk ' + row.seat
  const face = /^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(portrait)
    ? `<img src="${portrait}" alt="" class="portrait" width="36" height="36">`
    : ''
  const done = row.ids?.every((id) => reviewed.ids.includes(id))
  const detail = [row.worktreeLabel, row.ticket, row.to ? row.label : row.source].filter(Boolean).join(' · ')
  const count = tour.rows.length
  const more = tour.index + 1 < count
  const action = (act, title, image, extra = '') =>
    `<button data-act="${act}" title="${title}" aria-label="${title}" ${extra}>${icon(image, 16)}</button>`
  const letters = Array.from(row.text)
  const caption = letters.length > 128 ? letters.slice(0, 125).join('').trimEnd() + '…' : row.text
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
      ${row.ids ? action('reviewMoment', done ? 'Reviewed' : 'Mark this update reviewed', done ? 'circle-check' : 'check', done || saving || offline ? 'disabled' : '') : ''}
      ${canVisit && !offline ? `<button data-visit="${esc(row.personId)}">Visit</button>` : ''}
      <button class="tour-next" data-act="advance">${more ? 'Next' : 'Done'} ${icon(more ? 'chevron-right' : 'check', 14)}</button>
    </div>
  </article>`
}
