import { esc, icon } from './studio-ui.js'

// A hand-authored reenactment. Nothing here comes from an activity log,
// commit message, URL parameter or a user's project.
const revision = '41da90c60f56a4cae2096d8f05890941ffdb3837'
const stops = [
  ['Intake', 'Which checkouts have changes in the same files?'],
  ['Planning', 'Let’s compare all three worktrees and show the counts without sharing file names.'],
  ['Review', 'Current and Worktree 1 share two changed paths, and Git reports no conflicts.'],
]

export function behindTheBuild(office) {
  // Follow the fictional cast by host seat, even after a layout change.
  const actors = [...office.occupied.values()]
  const cast = stops.map((_, i) => actors.find((p) => p.seat === i + 1))
  if (cast.some((p) => !p)) return []
  return stops.map(([role, text], i) => ({ role, text, personId: cast[i].id, name: cast[i].name }))
}

export function insideMarkup(tour, { motion, face, action }) {
  const { index, rows, paused } = tour
  const { role, name, text } = rows[index]
  const more = index + 1 < rows.length
  const trail = stops.map((_, i) => `<i${i <= index ? ' class="lit"' : ''}></i>`).join('')
  return `<article class="standup-card inside-story">
    <div class="between">
      <span class="eyebrow">Behind the build · ${index + 1} of ${rows.length}</span>
      ${action('leave', 'Skip replay', 'x')}
    </div>
    <div class="inside-trail" aria-hidden="true">${trail}</div>
    <div role="status" aria-atomic="true">
      <div class="speaker">${face}<b>${esc(name)}</b><small>${esc(role)}</small></div>
      <p class="note">${esc(text)}</p>
    </div>
    <small>Replay · fictional cast</small>
    <a class="inside-source" href="https://github.com/jbarnell1/garden-office/commit/${revision}" target="_blank" rel="noopener noreferrer" aria-label="View commit ${revision.slice(0, 7)} on GitHub, December 16, 2026, in a new tab">
      ${icon('git-commit-horizontal', 15)} <time datetime="2026-12-16">Dec 16, 2026</time> · ${revision.slice(0, 7)} ${icon('arrow-up-right', 13)}
    </a>
    <div class="tour-controls">
      ${action('restartTour', 'Restart replay', 'rotate-ccw')}
      ${motion && more ? action('pauseTour', paused ? 'Resume replay' : 'Pause replay', paused ? 'play' : 'pause') : ''}
      <button class="tour-next" data-act="${more ? 'advance' : 'worktreeOverview'}">${more ? 'Next desk' : 'Try it yourself'} ${icon('chevron-right', 14)}</button>
    </div>
  </article>`
}
