import { briefMarkup } from './release-brief.js'
import { deskDecision } from './desk-notes.js'
import { compose } from './drive.js'
import { crewRequest } from './crew.js'
import { familyPanel, familyRole } from './helpers.js'
import { officeSeats, seatNotes } from './board.js'
import { eventLabel } from './journal.js'
import { esc, icon, validPortrait } from './studio-ui.js'
import { stageLabel } from './review-stages.js'
import { activity, hosts, currentSignal, pressing } from './core.js'
import { zoneNames } from './architect.js'

const pad = (n) => esc(String(n).padStart(2, '0'))

// These six vignettes belong only to the fictional Canopy garden planner.
// A local session never inherits a role, model, history or peer from a vignette.
const canopy = {
  intake: [
    'Intake lead',
    'review',
    'Sorting planting requests',
    'Read the garden brief',
    'Grouped requests by season',
    'Which changes need a second look before Friday?',
  ],
  review: [
    'Reviewer',
    'intake',
    'Checking the calendar',
    'Compared the planting dates',
    'Flagged two early sowing dates',
    'The last frost falls in May. Hold the tomatoes until then.',
  ],
  github: [
    'Developer',
    'studio',
    'Checking the build',
    'Opened the calendar change',
    'Ran the date picker tests',
    'The new calendar keeps every variety in its planting window.',
  ],
  studio: [
    'Designer',
    'github',
    'Refining the seed cards',
    'Sketched a compact layout',
    'Added light and water icons',
    'Try a morning sun symbol for varieties that prefer partial shade.',
  ],
  planning: [
    'Planner',
    'teams',
    'Planning the next release',
    'Mapped the greenhouse beds',
    'Grouped tasks by growing zone',
    'Start with the north beds. They get the most spring light.',
  ],
  teams: [
    'Coordinator',
    'planning',
    'Preparing a handoff',
    'Collected the garden updates',
    'Drafted the weekly recap',
    'Check with the greenhouse team before booking the next delivery.',
  ],
}

const signalTime = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

export function timeText(at, now, precise = false) {
  if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime())) return ''
  const age = Math.floor((now - at) / 1000)
  const date = new Date(at)
  let text = 'Just now'
  if (age < -60) text = 'Check clock'
  else if (precise && date.toDateString() === new Date(now).toDateString()) text = signalTime.format(date)
  else if (age >= 86400) text = Math.floor(age / 86400) + 'd ago'
  else if (age >= 3600) text = Math.floor(age / 3600) + 'h ago'
  else if (age >= 60) text = Math.floor(age / 60) + 'm ago'
  else if (age >= 5) text = age + 's ago'
  return text
}

export function stamp(at, now, precise = false) {
  const text = timeText(at, now, precise)
  if (!text) return ''
  const date = new Date(at)
  return `<time datetime="${date.toISOString()}" title="${esc(date.toLocaleString())}">${esc(text)}</time>`
}

// One source for the profile's links and the building's window highlights.
// A worktree is a shared location, never evidence of a message.
export function relatedDesks({ p, office, zone, local, disconnected }) {
  if (disconnected || !p?.id) return []
  const story = local ? null : (canopy[zone] ?? canopy.studio)
  const family = [],
    shared = []
  for (const [level, room] of office.floors.entries()) {
    for (const [i, q] of room.people.entries()) {
      if (!q?.id || q.id === p.id) continue
      const row = { id: q.id, name: q.name, floor: level + 1, seat: room.base + i + 1 }
      const relationship = familyRole(p, q)
      if (story) {
        if (room.plan.zones[i] === story[1]) return [{ ...row, relationship: 'Handoff' }]
      } else if (relationship) {
        if (!q.retired && !p.retired && q.type !== 'end' && p.type !== 'end')
          family.push({ ...row, relationship })
      } else if (p.worktree && q.worktree === p.worktree) {
        shared.push({ ...row, relationship: 'Same worktree' })
      }
    }
  }
  return [...family, ...shared.slice(0, Math.max(0, 4 - family.length))]
}

function links(rows, local) {
  const peers = rows
    .filter((q) => q.relationship === 'Same worktree' || q.relationship === 'Handoff')
    .map(
      (q) => `<button data-peer="${esc(q.id)}">
        ${icon(local ? 'git-fork' : 'users-round')}<span>${q.relationship} · <b>${esc(q.name)}</b></span>
        <small>Floor ${pad(q.floor)} · Desk ${pad(q.seat)}</small>${icon('chevron-right', 14)}</button>`,
    )
  return peers.length ? `<div class="p-links">${peers.join('')}</div>` : ''
}

const viewBoard = '<button data-act="boardNotes" aria-haspopup="dialog">View board</button>'
function deskNotes(p, updates, desk, now, writable, board) {
  const seat = board.address(p, desk)
  if (!seat)
    return `<div class="p-notes"><div class="between"><h2>Desk notes</h2>
    ${viewBoard}</div>
    <small>Board seat ${esc(p.seat ?? desk)} can’t be linked to just this worker.</small></div>`
  const heading = seat === desk ? 'Desk notes' : 'Board seat ' + seat
  // An automatic desk may display its own local board, but a numbered seat
  // must also match the observation window of this particular session.
  const since = p.history?.[0]?.at ?? p.at
  const notes = seatNotes(updates, { worktree: p.worktree, seat })
    .filter((u) => !stageLabel(u) && (p.seat ? board.resolve(u, seat).person?.id === p.id : u.at >= since))
    .sort((a, b) => b.at - a.at)
    .slice(0, 2)
  return `<div class="p-notes"><div class="between"><h2>${esc(heading)}</h2>
    ${writable ? '<button data-act="deskNotes" aria-haspopup="dialog">' + icon('pen-line', 14) + ' New note</button>' : viewBoard}</div>
    ${deskDecision(p, updates, board, writable)}
    ${
      notes
        .map((u) => {
          const from =
            u.seat === 'owner'
              ? 'From owner'
              : u.to === 'owner'
                ? 'For you'
                : u.seat !== seat
                  ? 'From seat ' + u.seat
                  : u.to
                    ? 'To seat ' + u.to
                    : 'This seat'
          return `<blockquote><small>${esc(from)} ${stamp(u.at, now)}</small><span>${esc(u.text)}</span></blockquote>`
        })
        .join('') || '<small>No recent notes. Notes stay on this device.</small>'
    }</div>`
}

// The office only watches this session, so its own person may know better.
const unansweredHint = (settles) =>
  settles
    ? `<div class="p-hint">No answer seen yet. If you have dealt with it, turn off the light here. This doesn’t answer the request.</div>
    <button class="secondary" data-settle>${icon('check', 15)} Already handled</button>`
    : '<div class="p-hint">No answer seen yet. If you have already dealt with it, this clears at the next sign of activity.</div>'

// Nobody leaves for being quiet, so the person here needs a way to say goodbye.
const goodbye = `<button class="secondary" data-send-home title="Free this desk">Send home</button>
    <div class="p-hint">Frees this desk. The session itself stays as it is, and returns here if it does something new.</div>`

export function profileFacts({ p, local, seat, zone, disconnected }) {
  const area = Object.hasOwn(zoneNames, zone) ? zone : 'studio'
  if (local && p.resident)
    return {
      area,
      host: p.role === 'Research watcher' ? 'Research watch' : 'Release watch',
      model: p.resident.source,
      state: disconnected ? 'Feed unavailable' : p.resident.state,
      timeline: [],
    }
  const story = local ? null : canopy[area]
  const provider = story ? (seat % 2 ? 'claude' : 'codex') : p.host
  const host = Object.hasOwn(hosts, provider) ? hosts[provider] : ''
  const model = story ? (provider === 'claude' ? 'Sonnet' : 'GPT') : p.model
  const state = story
    ? story[2]
    : disconnected
      ? 'Feed unavailable'
      : Object.hasOwn(activity, p.type)
        ? p.type === 'waiting' && !crewRequest(p) && currentSignal(p)?.request
          ? eventLabel(currentSignal(p))
          : crewRequest(p) || (p.type === 'idle' && p.dependency) || activity[p.type]
        : 'Status unknown'
  const timeline = story
    ? [story[3], story[4]].map((title) => ({ title }))
    : (p.history || [])
        .slice(-3)
        .reverse()
        .map((e) => ({ title: eventLabel(e), at: e.at }))
  return { area, story, host, model, state, timeline }
}

export function profile({
  p,
  index,
  level,
  seat,
  zone,
  portrait,
  portraits,
  sessions,
  office,
  local,
  updates = [],
  board,
  disconnected,
  now = Date.now(),
  desktopReturn = false,
  returnGrant,
  codexSession,
  canInspectGit = false,
  owned,
  canContinue = false,
  stage,
  writable = true,
  usage,
  settles = false,
  goesHome = false,
  exampleWatch = false,
}) {
  if (!p) return ''
  const desk = seat ?? office.floors[level].base + index + 1
  const name = esc(p.name || 'Desk ' + desk)
  const { area, story, host, model, state, timeline } = profileFacts({
    p,
    local,
    seat: desk,
    zone,
    disconnected,
  })
  const role = story ? story[0] : p.role && !/^Seat \d+$/.test(p.role) ? p.role : 'Session'
  const face = validPortrait(portrait)
    ? `<img alt="" width="66" height="66" src="${portrait}">`
    : icon('user-round', 30)
  const rows = relatedDesks({ p, office, zone, local, disconnected })
  const family =
    local && !disconnected ? familyPanel(rows, { p, office, portraits, sessions, now }, stamp) : ''
  if ((local && p.resident) || exampleWatch) {
    return `<div class="p-wrap p-${area}">
      <div class="p-header">
        <span class="p-face">${face}</span>
        <div><div class="p-locator">Floor ${pad(level + 1)} · Desk ${pad(desk)}</div>
          <h3>${name}</h3><small>${exampleWatch ? 'Release watch · Example' : esc(host) + ' · ' + esc(model)}</small></div>
        <button data-act="dismiss" aria-label="Close profile">${icon('x', 17)}</button>
      </div>
      <section class="p-activity">
        <div class="p-state quiet"><b>${exampleWatch ? 'Canopy · Two saved findings' : esc(state)}</b></div>
        ${p.resident?.tag && !disconnected ? `<p class="p-hint">New finding · ${esc(p.resident.tag)}</p>` : ''}
        ${!disconnected ? briefMarkup(exampleWatch) : ''}
        ${exampleWatch ? '' : `<button class="secondary" data-act="irisTalk" aria-haspopup="dialog" ${disconnected ? 'disabled' : ''}>Conversation with Iris</button><button class="primary" data-act="resident" aria-haspopup="dialog" ${disconnected ? 'disabled' : ''}>Iris’s desk</button>`}
      </section>
    </div>`
  }
  const tree = [p.ticket, p.worktreeLabel].filter(Boolean).join(' · ')
  const changes = local && canInspectGit && !disconnected
  const hostAction = local
    ? `
    ${canContinue && !owned ? `<button class="primary" data-continue-here>${icon('messages-square')} Continue here</button>` : ''}
    ${codexSession && !disconnected ? `<button class="${canContinue ? 'secondary' : 'primary'}" data-chat="${esc(codexSession)}">${icon('messages-square')} ${p.parent ? 'Parent chat in Codex' : 'Return to Codex'}</button>` : ''}
    ${returnGrant && !disconnected ? `<button class="${canContinue ? 'secondary' : 'primary'}" data-return="${esc(returnGrant)}">${icon('panels-top-left')} ${desktopReturn ? 'Show terminal window' : 'Select tmux pane'}</button>` : ''}
    ${owned ? compose(owned) : `<small class="p-hint">${disconnected ? 'Check the original conversation for the latest status.' : canContinue ? 'Pending requests stay in the original app.' : `Reply and handle approvals in ${esc(host || 'the original app')}.`}</small>`}`
    : ''

  return `<div class="p-wrap p-${area}">
    <div class="p-header">
      <button class="p-face" data-act="portrait" aria-haspopup="dialog" title="Portrait studio" aria-label="Open portrait studio for ${name}">${face}</button>
      <div><div class="p-locator">Floor ${pad(level + 1)} · Desk ${pad(desk)}</div>
      <h3>${name}</h3><small>${esc(role)}${local ? ' · ' + esc(zoneNames[area]) : ''}</small></div>
      <button data-act="dismiss" aria-label="Close profile" title="Close profile">${icon('x', 17)}</button>
    </div>
    <div class="p-source">${icon('monitor')}<span>${esc(host || 'Host unavailable')} · ${esc(model || 'Model unavailable')}</span>
    ${story ? '<em>Fictional</em>' : ''}</div>
    ${local && (tree || changes) ? `<div class="p-source">${icon('git-branch', 15)}<span>${esc(tree || 'Current worktree')}</span>${changes ? '<button class="change-link" data-act="changes" title="Local changes and GitHub review" aria-haspopup="dialog">Changes</button>' : ''}</div>` : ''}
    ${changes ? '<div data-pull-watch hidden></div>' : ''}
    <section class="p-activity">
    <div class="p-state${local && (disconnected || ['end', 'stale', 'idle'].includes(p.type)) ? ' quiet' : local && ['waiting', 'error'].includes(p.type) ? ' alert' : ''}">
      <b>${esc(state)}</b>${local ? stamp(p.at, now) : ''}</div>
    ${local && !owned && p.history?.at(-1)?.presence ? `<div class="p-hint">Claude Code · ${p.history.at(-1).presence === 'background' ? 'Background' : 'Interactive'} session${canContinue ? '' : ' · Status only'}</div>` : ''}
    ${local && !owned && !disconnected && p.type === 'waiting' && !pressing(p, now) ? unansweredHint(settles) : ''}
    ${local && stage ? `<div class="p-hint">${esc(stage.label)} · ${stamp(stage.at, now)}</div>` : ''}
    ${local && usage ? '<div class="p-hint">' + esc(usage) + '</div>' : ''}
    ${hostAction}
    ${goesHome && !owned && !disconnected ? goodbye : ''}
    </section>
    ${family}
    ${
      timeline.length
        ? `<h2>${story ? 'In this example' : 'Latest signals'}</h2>
    <ol class="p-trail">${timeline.map(({ title, at }) => `<li><span>${esc(title || 'Activity')}</span>${stamp(at, now, true)}</li>`).join('')}</ol>`
        : ''
    }
    ${links(rows, local)}
    ${!local || p.worker ? '<button class="secondary" data-act="worker">' + icon('user-round', 15) + (local ? ' Edit character' : ' Wardrobe') + '</button>' : ''}
    ${story ? `<div class="p-paper"><h2>${icon('pin', 13)} Sample note</h2>${esc(story[5])}</div>` : deskNotes(p, updates, desk, now, writable && !disconnected, board ?? officeSeats(office))}
    </div>`
}
