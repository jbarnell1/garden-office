import { esc, icon } from './studio-ui.js'

import { episode } from './episode.js'

const chapters = [episode, ...(episode.more ?? [])]
const actions = {
  worktrees: 'worktreeOverview',
  shortcuts: 'tryShortcuts',
  records: 'tryRecords',
  landscape: 'tryLandscape',
  portrait: 'tryPortrait',
  window: 'tryWindow',
  none: 'leave',
}
const key = (chapter) => chapter.id ?? chapter.try
const followUp = (chapter) => chapter.id && chapters.find((c) => c.follows === chapter.id)
export const chapterHash = (chapter) =>
  chapter === episode && !chapter.id ? '#inside' : '#inside=' + key(chapter)
export const chapterFor = (hash) =>
  hash === '#inside' ? episode : chapters.find((c) => chapterHash(c) === hash)

export function chapterShelf(selected) {
  return `<div id="chapters">${chapters
    .map(
      (c) => `
    <button data-chapter="${chapterHash(c)}" aria-current="${key(c) === selected}">
      <span><b>${esc(c.title)}</b><small>${esc(c.question)}</small>${followUp(c) ? '<small>Followed up by ' + esc(followUp(c).title) + '</small>' : ''}</span>
      ${icon(key(c) === selected ? 'check' : 'chevron-right', 16)}
    </button>`,
    )
    .join('')}</div>`
}
function provenance({ revision, date, linkToPublicCommit }) {
  const label = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(date),
  )
  const stamp = `<time datetime="${date}">${esc(label)}</time> · ${revision.slice(0, 7)}`
  if (!linkToPublicCommit)
    return `<span class="inside-source">${icon('git-commit-horizontal', 15)} ${stamp}</span>`
  return `<a class="inside-source" href="https://github.com/jbarnell1/garden-office/commit/${revision}" target="_blank" rel="noopener noreferrer" aria-label="View commit ${revision.slice(0, 7)} on GitHub, ${esc(label)}, in a new tab">
      ${icon('git-commit-horizontal', 15)} ${stamp} ${icon('arrow-up-right', 13)}
    </a>`
}

export function behindTheBuild(office, hash = '#inside') {
  const chapter = chapterFor(hash)
  if (!chapter) return []
  const stops = [
    ['Intake', chapter.question],
    ['Planning', chapter.approach],
    ['Review', chapter.result],
  ]
  // Follow the fictional cast by host seat, even after a layout change.
  const actors = [...office.occupied.values()]
  const cast = stops.map((_, i) => actors.find((p) => p.seat === i + 1))
  if (cast.some((p) => !p)) return []
  return stops.map(([role, text], i) => ({
    role,
    text,
    chapter: key(chapter),
    personId: cast[i].id,
    name: cast[i].name,
  }))
}

export function insideMarkup(tour, { motion, face, action }) {
  const { index, rows, paused } = tour
  const { role, name, text } = rows[index]
  const more = index + 1 < rows.length
  const chapter = chapters.find((c) => key(c) === rows[index].chapter) ?? episode
  const next = followUp(chapter)
  const tryAction = actions[chapter.try]
  const trail = rows.map((_, i) => `<i${i <= index ? ' class="lit"' : ''}></i>`).join('')
  const title =
    chapters.length > 1
      ? `<button data-act="chapters" aria-label="Behind the build, choose a story" aria-haspopup="dialog">Behind the build ${icon('chevron-down', 13)}</button>`
      : 'Behind the build'
  return `<article class="standup-card inside-story">
    <div class="between">
      <span class="eyebrow">${title} · ${index + 1} of ${rows.length}</span>
      ${action('leave', 'Skip replay', 'x')}
    </div>
    <div class="inside-trail" aria-hidden="true">${trail}</div>
    <div role="status" aria-atomic="true">
      <div class="speaker">${face}<b>${esc(name)}</b><small>${esc(role)}</small></div>
      <p class="note">${esc(text)}</p>
    </div>
    <small>Replay · fictional cast</small>
    ${provenance(chapter)}
    ${next ? `<button class="story-follow" data-followup="${chapterHash(next)}">Followed up · ${esc(next.title)} ${icon('chevron-right', 14)}</button>` : ''}
    <div class="tour-controls">
      ${action('restartTour', 'Restart replay', 'rotate-ccw')}
      ${motion && more ? action('pauseTour', paused ? 'Resume replay' : 'Pause replay', paused ? 'play' : 'pause') : ''}
      <button class="tour-next" data-act="${more ? 'advance' : tryAction}">${more ? 'Next desk' : chapter.try === 'none' ? 'Back to the room' : 'Try it yourself'} ${icon('chevron-right', 14)}</button>
    </div>
  </article>`
}
