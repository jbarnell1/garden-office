import { esc, icon } from './studio-ui.js'
import { lately } from './desk-invitation.js'

const shown = 4
const states = {
  waiting: 'Needs you',
  error: 'Interrupted',
  idle: 'Ready for you',
}
const order = { waiting: 0, error: 1, idle: 2 }

// Everyone in the office, by the folder they work in. Live desks come from
// the current feed. Away people are saved links, so they are listed apart and
// never described as present, idle or working.
export function officeRound({ folders, people = [], away = [], git = [], nameOf = (row) => row.name }) {
  const byTree = new Map(git.map((row) => [row.tree, row]))
  return folders
    .map((folder) => {
      const here = people
        .filter((p) => p.tree === folder.id && !['end', 'stale'].includes(p.type))
        .sort((a, b) => (order[a.type] ?? 3) - (order[b.type] ?? 3) || b.at - a.at)
        .map((p) => ({ id: p.id, name: p.name, topic: p.topic, state: states[p.type] ?? 'Working', type: p.type }))
      const gone = away
        .filter((card) => (card.tree ?? null) === folder.id && !card.missing)
        .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
        .map((card) => ({ card: card.id, name: nameOf(card), topic: card.topic, at: card.at }))
      return { ...folder, here, away: gone, git: byTree.get(folder.id) }
    })
    .filter((f) => f.here.length || f.away.length || f.git || f.missing || folders.length > 1)
}

export function gitLine(git) {
  if (!git || git.status === 'plain') return ''
  if (git.status !== 'ready') return git.status === 'missing' ? '' : 'Couldn’t check Git'
  const files = git.changed === 1 ? '1 changed file' : git.changed + ' changed files'
  return [
    git.branch,
    git.conflicts ? 'Unresolved conflicts' : git.changed ? files : 'Nothing uncommitted',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function roundMarkup(groups, { now = Date.now(), looking = false, changes = () => false } = {}) {
  if (!groups.length) return ''
  const person = (p) => {
    const detail = p.card ? 'Away' + (p.at ? ' · ' + lately(p.at, now) : '') : p.state
    return `<li><button ${p.card ? `data-round-card="${esc(p.card)}"` : `data-visit="${esc(p.id)}"`} class="round-person ${p.type === 'waiting' ? 'ask' : ''}">
      <span><b dir="auto">${esc(p.name)}</b>${p.topic ? `<em dir="auto">${esc(p.topic)}</em>` : ''}</span><small>${esc(detail)}</small>${icon('chevron-right', 13)}</button></li>`
  }
  return `<section class="folder-round" aria-label="Your folders">${groups
    .map((g) => {
      const all = [...g.here, ...g.away]
      const line = g.missing ? 'Unavailable · Choose the folder again' : looking && g.checks ? 'Checking Git…' : gitLine(g.git)
      const git = line && !g.missing && g.git?.status === 'ready' && g.git.changed && changes(g)
      return `<div class="round-folder"><h3 dir="auto">${esc(g.title)}</h3>
      ${line ? (git ? `<button class="round-git" data-round-changes="${esc(g.id ?? '')}">${icon('git-branch', 13)}<span dir="auto">${esc(line)}</span></button>` : `<small class="round-git"><span dir="auto">${esc(line)}</span></small>`) : ''}
      ${all.length ? `<ul>${all.slice(0, shown).map(person).join('')}</ul>` : g.missing ? '' : '<small>Nobody has a desk from here yet.</small>'}
      ${all.length > shown ? `<button data-act="conversations" class="round-more">${all.length - shown} more in Conversations</button>` : ''}</div>`
    })
    .join('')}</section>`
}

// The tour visits everybody who is really here, one folder at a time. An
// urgent request still comes first, wherever it is from.
export function byFolder(rows) {
  const urgent = (row) => row.request || row.recovery || row.kind === 'decision'
  const first = rows.filter(urgent)
  const groups = new Map()
  for (const row of rows) {
    if (urgent(row)) continue
    const key = row.worktreeLabel ?? ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return [...first, ...[...groups.values()].flat()]
}

// Finish by naming the folders the tour could not visit. Saying a desk is
// saved there is not an update from the person who has it.
export function quietFolders(groups) {
  if (groups.length < 2) return
  const quiet = groups.filter((g) => !g.here.length && !g.missing)
  if (!quiet.length || quiet.length === groups.length) return
  const list = (names) => new Intl.ListFormat('en').format(names)
  const names = quiet.flatMap((g) => g.away.map((p) => p.name))
  const few = names.length > 3 ? [...names.slice(0, 2), names.length - 2 + ' others'] : names
  return {
    name: 'The rest of the office',
    source: 'Your folders',
    text:
      'Nobody is in from ' +
      list(quiet.map((g) => g.title)) +
      '.' +
      (few.length ? ' ' + list(few) + (names.length === 1 ? ' has a desk' : ' have desks') + ' to come back to.' : ''),
  }
}
