import { roomHints } from './room-hints.js'
import { recordLink } from './record-session.js'
import { soundPanel } from './sound-panel.js'
import { frameRate, watchCanvas } from './frame-clock.js'
import { nameTags } from './nametags.js'
import { displayControls, syncDisplayControls } from './display-controls.js'
import { standupDue } from './standup-schedule.js'
import { displayPrefs, localDay, motionEnabled } from './display.js'
import { outfitPicker, bindOutfit } from './outfit-picker.js'
import { changeCostume } from './example-cast.js'
import { portraitEditor } from './portrait-editor.js'
import { dressedLook, faceOf, outfit } from './wardrobe.js'
import { bindProjects, readerShortcut } from './projects.js'
import { campusView } from './campus-view.js'
import { firstDay } from './first-day.js'
import { furnishingEditor } from './decor-editor.js'
import { behindTheBuild, chapterFor, chapterShelf } from './inside.js'
import { floorCards } from './miniature.js'
import { createDirectory, findDeskShortcut } from './directory.js'
import { planningBoard } from './planning-board.js'
import { deskControls } from './drive.js'
import { deskChat } from './desk-chat.js'
import { claudeWatch, withClaude } from './claude.js'
import { quietRequest, updateQuietBar } from './quiet.js'
import {
  shortcut,
  conversationShortcut,
  shortcutGuide,
  bindShortcuts,
  nearbyDesk,
  waitingDesk,
  captionTarget,
} from './shortcuts.js'
import { createCompanion } from './companion.js'
import { releaseBrief } from './release-brief.js'
import { releaseOffice } from './release-office.js'
import { pocketDesk } from './pocket-desk.js'
import { pocketCounts } from './pocket-link.js'
import { postcards, readPostcard } from './postcards.js'
import { assignDesks } from './desk-assignments.js'
import { showChanges } from './changes.js'
import { showWorktreeOverview } from './worktree-overview.js'
import { followedPull, refreshPullWatch } from './pull.js'
import { addReviewBeat } from './review-beat.js'
import { chatKey } from './codex-link.js'
import { codexLabel, codexThread, showCodex, prepareChat, refreshCodex } from './codex.js'
import { request } from './api.js'
import { journal } from './journal.js'
import { conversationWorker, dress, roster } from './roster.js'
import { noteList, answerDecision } from './desk-notes.js'
import { staleDecisions } from './decisions.js'
import { boardSeats } from './board.js'
import { connectionHint } from './hook-check.js'
import { openConnections } from './connections.js'
import { openLayout } from './layout-editor.js'

import { locations, skies, climate, passingLight } from './climate.js'
import { profile, relatedDesks } from './profile.js'
import { buildOffice, transitions, recap, combine, exchange, validLink } from './work.js'
import { rideSeconds, zoneNames } from './architect.js'
import { esc, icon, secondary, range, display } from './studio-ui.js'
import { helperEvidence } from './helpers.js'
import { bindPeek, peekLinks, usageText } from './peek.js'
import { returnWindow, watchAbsence } from './arrival.js'
import { historyPanel } from './history-search.js'
import { createChimes, chimeFor } from './chimes.js'
import { returnStory } from './return-story.js'
import { createTour, liveStandup, nextMoment, standupMarkup } from './standup.js'
import { attentionRail, showBriefing } from './briefing.js'
import { worktreePicker } from './worktree-picker.js'
import { timeLabel, currentSeason, activity, hosts } from './core.js'
import { dist } from './blocking.js'
const $ = (s) => document.querySelector(s)
const $$ = (s) => document.querySelectorAll(s)
const label = (id, value) => {
  const e = $(id)
  if (e.textContent !== value) e.textContent = value
}
const api = async (path) => {
  const res = await request('api/' + path)
  if (!res.ok) throw Error('Viewer disconnected')
  return res.json()
}

const actions = {
  lift: ['Take the lift', 'A visit on another floor', 'layers'],
  visit: ['Desk visit', 'A quick check-in', 'messages-square'],
  board: ['Design huddle', 'At the pinboard', 'clipboard-list'],
  review: ['Peer review', 'Compare notes at the table', 'notebook-pen'],
  coffee: ['Coffee break', 'A quiet moment at the bar', 'coffee'],
  read: ['Reading break', 'By the library window', 'notebook-pen'],
  marmalade: ['Marmalade', 'A snack and a window seat', 'heart'],
  brief: ['Briefing', 'A new task together', 'messages-square'],
  deliver: ['Handoff', 'Sharing the result', 'messages-square'],
}
const captions = {
  lift: 'Changing floors',
  board: 'At the pinboard',
  review: 'Reviewing together',
  visit: 'Talking it through',
  read: 'Reading',
  coffee: 'Taking a sip',
  brief: 'Briefing',
  deliver: 'Handing over',
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let preferredMotion = true
const defaults = {
  minute: null,
  season: 'Auto',
  setting: 'hillside',
  tags: true,
  keys: true,
  requests: false,
  stops: false,
  quietStart: '18:00',
  quietEnd: '08:00',
  weather: true,
  region: 'cascadia',
  sky: 'auto',
  loop: true,
  illustrate: true,
  weekdays: false,
  deferStandup: false,
  motion: true,
}
const modal = $('#sheet'),
  canvas = $('#scene')
let engine,
  project,
  prefs,
  options,
  storeKey,
  saved = {},
  kind = 'visit',
  playing = false,
  speed = 1,
  t = 0,
  elapsed = 0,
  person = -1,
  byWindow = false,
  director = false
// Setup may select a view before the scene and its first frame are ready.
let invalidate = () => {}
let local = false,
  disconnected = false,
  sessions = [],
  pair = [],
  liveReplay = null,
  updates = [],
  office,
  level = 0,
  roomKey,
  loaded = false,
  standup = null,
  notice = ''
let pending = [],
  seen = new Set(),
  saveQueue = Promise.resolve()
const floorCount = () => office.floors.length
const floor = (n = level) => office.floors[n]
const twoDigits = (n) => String(n).padStart(2, '0')
const clockText = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const config = () => (local ? (prefs.studio ?? {}) : (options.example ?? {}))

const chimes = createChimes()
const sound = soundPanel({
  $,
  label,
  modal,
  minutes,
  sheet,
  canvas,
  invalidate: () => invalidate(),
  keys: () => options.keys,
})
let presented = new Set(),
  arrival = returnWindow(),
  shownEvidence = []
let peek,
  story,
  savedTour,
  worktrees = [],
  historyGap = false,
  desktop,
  metrics = {}
function usageFor(p) {
  return codexThread(desktop, p) ? desktop.usage : metrics[p.id]
}
const tags = nameTags($('#labels'), () => invalidate())
const directory = createDirectory({
  panel: $('#directory'),
  windows: $('#windows'),
  change: () => invalidate(),
  visit: (id) => visitDesk(id, true),
})
let windowLight, beforeFind, visitOrigin, campus, practice, decorEditor
let quiet = false
const companion = createCompanion({
  native: window.gardenDesktop,
  snapshot: () => ({ local, project, disconnected, story, options, quiet }),
  change: (enabled) => quietView(enabled),
  refresh: poll,
  busy: () => modal.open,
  visit: (id) => visitRequest(id),
})
function visitRequest(id, keyboard = true) {
  quietView(false, false)
  if (standup?.story) savedTour = standup
  if (standup || liveReplay) {
    pending = []
    resume()
  }
  if (!id || !locate(id)) briefing()
  else if (selectedId !== id) visitDesk(id, keyboard)
  else if (keyboard) $('#profile [data-act=dismiss]')?.focus({ preventScroll: true })
}
function quietBar() {
  if (quiet) updateQuietBar($('#quiet-need'), quietRequest({ local, story, disconnected, selectedId }))
}
function quietView(on, focus = true) {
  if (!on) companion.leave()
  if (quiet === on) return
  quiet = on
  document.body.classList.toggle('quiet-view', quiet)
  $('#quiet-bar').hidden = !quiet
  $('#labels').inert = quiet
  $('#windows').inert = quiet
  if (quiet) peek.close()
  quietBar()
  if (focus) (quiet ? canvas : $('#quiet')).focus({ preventScroll: true })
  invalidate()
}
let overview = false,
  selectedId = null,
  visitStarted = -Infinity,
  flight = null,
  returnable = new Map()
const controller = () => (overview && !decorEditor?.active ? engine.building : engine)
function locate(id) {
  if (!id) return
  for (const [level, f] of office.floors.entries()) {
    const index = f.people.findIndex((p) => p?.id === id)
    if (index !== -1) return { level, index, p: f.people[index], seat: f.base + index + 1 }
  }
}
// Store a room and camera targets, never a character index. Several desk
// visits (including a flight from search) form a single trip back home.
function bookmarkRoom() {
  const { width, depth } = floor().plan
  return { level, width, depth, view: engine.saveView() }
}
function dismiss(restore = true) {
  invitations.clear()
  const prior = restore && selectedId && visitOrigin
  visitOrigin = undefined
  selectedId = null
  label('#returnStatus', '')
  camera(-1)
  if (prior) {
    const plan = office.floors[prior.level]?.plan
    // A layout edit or a floor closing can retire the previous vantage point.
    if (plan?.width === prior.width && plan.depth === prior.depth) {
      if (prior.level !== level) changeFloor(prior.level)
      if (prior.level === level) prior.view()
    }
  }
  updatePanel()
}
function inspect(index) {
  if (selectedId && pair[index]?.id !== selectedId) invitations.clear()
  if (quiet && !pair[index]) return
  quietView(false, false)
  if (standup || liveReplay) {
    camera(index === person ? -1 : index)
    return
  }
  const p = pair[index]
  if (!p || p.id === selectedId) {
    dismiss()
    return
  }
  visitOrigin ??= bookmarkRoom()
  selectedId = p.id
  profileOnly = undefined
  visitStarted = options.motion ? performance.now() / 1000 : -Infinity
  label('#returnStatus', '')
  camera(index)
  updatePanel()
  $('aside').scrollTop = 0
  // The phone camera stays pinned. Expose the composer under it when
  // opening an invited desk without stealing focus or opening the keyboard.
  const input = $('#profile .drive-compose input, #profile [data-brief-results]:not([hidden])')
  const main = $('main')
  if (input && main.scrollHeight > main.clientHeight) {
    const overflow = input.getBoundingClientRect().bottom - main.getBoundingClientRect().bottom + 12
    const room = $('#profile').getBoundingClientRect().top - $('.location').getBoundingClientRect().bottom - 8
    main.scrollTop += Math.max(0, Math.min(overflow, room))
  }
}
function enter(id, instant = false) {
  quietView(false, false)
  const dest = locate(id)
  if (!dest) return
  if (overview && options.motion && !instant) {
    flight = { id, progress: 0 }
    invalidate()
    return
  }
  if (overview || level !== dest.level) {
    const prior = overview ? beforeFind?.origin : (visitOrigin ?? bookmarkRoom())
    changeFloor(dest.level)
    visitOrigin = prior
  }
  const fresh = locate(id)
  if (fresh?.level === level) {
    inspect(fresh.index)
    if (instant && options.motion) engine.arriveAtWindow()
  }
}
function toggleBuilding() {
  invitations.clear()
  if (overview) {
    const prior = beforeFind
    changeFloor(level)
    // Cancel a quick search into the same view, even if polling moved the
    // worker to a different desk. Never follow a replacement occupant.
    if (prior?.selectedId && locate(prior.selectedId)) {
      visitOrigin = prior.origin
      visitDesk(prior.selectedId, true)
    } else if (prior && !prior.selectedId && prior.level === level && prior.roomKey === roomKey) prior.view()
    return
  }
  selectedId = null
  visitOrigin = undefined
  standup = liveReplay = null
  overview = true
  engine.building.reset()
  camera(-1)
  sync()
  $('aside').scrollTop = 0
}
function zoom(factor) {
  if (!decorEditor.active && !overview && factor < 1 && $('#percent').textContent === '75%') toggleBuilding()
  else controller().zoomBy(factor)
}
function canInspectGit(p) {
  return (
    !p.resident &&
    !invitations.client.get(p.id)?.isolated &&
    local &&
    !disconnected &&
    (project.git || (project.hosted && arrival.morning)) &&
    (!p.worktree || worktrees.some((t) => t.id === p.worktree && !t.missing))
  )
}
// Preserve a disclosure and keyboard target through a live update. Never
// carry them to the next person, even if that person inherited the desk.
function refreshProfile(panel, input) {
  const same = panel.dataset.session === input.p.id
  const expanded = same && panel.querySelector('.family details')?.open
  const focus = same && panel.contains(document.activeElement) ? document.activeElement : null
  const scroll = $('aside').scrollTop
  panel.dataset.session = input.p.id
  const selection = focus?.name === 'line' ? [focus.selectionStart, focus.selectionEnd] : null
  const sample = !local && irisSample && input.p.name === 'Iris'
  const brief = sample ? { example: true, watch: irisSample } : input.p.resident && iris.brief(input.p.id)
  const prior = same && brief && panel.querySelector('[data-brief]')
  panel.innerHTML = profile({ ...input, exampleWatch: !!sample })
  if (brief) {
    const holder = panel.querySelector('[data-brief]')
    const version = brief.watch.version ?? 'example'
    if (prior && prior.dataset.version === version) holder?.replaceWith(prior)
    else if (holder) {
      holder.dataset.version = version
      releaseBrief(panel, brief)
    }
  }
  invitations.bindProfile(panel, input.p)
  refreshPullWatch(input.p.worktree ?? null)
  const details = panel.querySelector('.family details')
  if (expanded && details) details.open = true
  if (selection && panel.querySelector('.drive-compose input')) {
    const field = panel.querySelector('.drive-compose input')
    field.focus({ preventScroll: true })
    field.setSelectionRange(...selection)
  } else if (focus) {
    const match = [...panel.querySelectorAll('button, summary')].find(
      (b) =>
        b.tagName === focus.tagName &&
        Object.entries(focus.dataset).every(([key, id]) => b.dataset[key] === id),
    )
    const next = match ?? details?.querySelector('summary') ?? panel.querySelector('[data-act=dismiss]')
    next?.focus({ preventScroll: true })
  }
  if (same) $('aside').scrollTop = scroll
}
function showContext() {
  const selected = locate(selectedId)
  const ownChat = driveAvailable() && selected && chats.person(selectedId)
  if (ownChat && profileOnly !== selectedId && !standup && !overview && !liveReplay && !quiet)
    chats.select(selectedId)
  else chats.hide()
  const panel = $('#profile')
  panel.hidden = !selected
  $('#people').hidden = !!selected || overview || !!standup
  $('#labels').hidden = overview
  $('#windows').hidden = $('#directory').hidden = !overview
  $('#building').setAttribute('aria-pressed', String(overview))
  const shortcut = window.gardenDesktop?.platform === 'darwin' ? '⌘K' : 'Ctrl+K / ⌘K'
  $('#building').title = (overview ? 'Back to floor' : 'Whole building') + ' · Find a desk (' + shortcut + ')'
  if (selected || overview) for (const node of $$('#stories,#observations,#gather')) node.hidden = true
  if (selected) {
    const { p, index, seat } = selected
    refreshProfile(panel, {
      p,
      index,
      seat,
      level,
      zone: floor().plan.zones[index],
      portrait: engine.portraits[index],
      portraits: engine.castPortraits,
      sessions,
      office,
      local,
      updates,
      disconnected,
      desktopReturn: project.windows,
      canInspectGit: canInspectGit(p),
      owned: driveAvailable() && invitations.client.get(p.id),
      codexSession: local && project.codex && chatKey(codexThread(desktop, p)),
      returnGrant: returnable.get(p.history?.at(-1)?.session),
      stage: local && story?.stages.get(p.id),
      writable: !project.hosted && writableBoard(p),
      board,
      usage: !disconnected && local && usageText(usageFor(p), Date.now()),
    })
    if (ownChat && !panel.querySelector('[data-act=resumeConversation]'))
      panel.insertAdjacentHTML(
        'afterbegin',
        secondary('resumeConversation', 'Return to conversation', 'messages-square'),
      )
  } else {
    if (panel.dataset.session) invitations.clear()
    delete panel.dataset.session
    panel.replaceChildren()
    label('#returnStatus', '')
  }
  for (const arrow of $$('.floorControls [data-act]')) arrow.hidden = overview
  if (!overview) return
  $('#player').hidden = $('button[data-act=director]').hidden = true
  label('#floor', floorCount() + (floorCount() === 1 ? ' floor' : ' floors'))
  label('#studioName', 'Whole building')
  directory.render({
    office,
    local,
    disconnected,
    worktrees,
    demo: project.simulation,
    chatLabel:
      desktop && !desktop.unavailable && !desktop.loading ? (p) => codexThread(desktop, p)?.label : undefined,
  })
}
function drawBuilding(dt) {
  if (!modal.open && options.motion) elapsed += dt
  if (flight) {
    if (modal.open || !locate(flight.id)) flight = null
    else if (!options.motion || (flight.progress += dt / 0.58) >= 1) {
      const { id, keyboard } = flight
      flight = null
      enter(id, true)
      if (keyboard) $('#profile [data-act=dismiss]')?.focus({ preventScroll: true })
      return
    }
  }
  const result = engine.renderBuilding({
    office,
    minutes: minutes(),
    time: elapsed,
    weather: options.weather,
    air: atmosphere(),
    quiet: !options.motion,
    highlight: flight ? undefined : windowLight,
    lights: flight ? undefined : directory.lights,
    flight,
    disconnected: local && disconnected,
  })
  if (!result) return
  if (quiet) return
  const buttons = $('#windows').children
  result.labels.forEach(({ left, top, wide, spacing }, i) => {
    const tag = buttons[i]
    if (!tag?.dataset.peer) return
    tag.hidden =
      !options.tags ||
      !!flight ||
      (spacing < 36 && !tag.classList.contains('windowAsk')) ||
      wide < 42 ||
      top < 36 ||
      top > canvas.clientHeight ||
      left < 15 ||
      left > canvas.clientWidth - 15
    tag.classList.toggle('compact', wide < 76)
    tag.style.maxWidth = Math.max(36, wide - 6) + 'px'
    tag.style.transform = `translate(${left}px,${top}px) translate(-50%,-50%)`
  })
  label('#percent', Math.round(result.zoom * 100) + '%')
}
async function returnHost(grant) {
  const session = [...returnable].find(([, value]) => value === grant)?.[0]
  const id = selectedId
  const out = modal.open && $('#journalStatus') ? '#journalStatus' : '#returnStatus'
  if (!local || project.simulation || !session || disconnected) return
  let selected = false
  try {
    const res = await request('api/return', {
      method: 'POST',
      headers: { 'X-Garden': 'return', 'Content-Type': 'application/json' },
      body: JSON.stringify({ session, grant }),
    })
    selected = res.ok && (await res.json()).selected
  } catch {}
  if (id === selectedId && $(out))
    label(
      out,
      selected
        ? project.windows
          ? 'Terminal window requested.'
          : 'Pane selected in tmux. Switch to your terminal.'
        : 'Target unavailable. Open the original session.',
    )
}
const supportsInvitations = () => !!(local && project?.explicit && !project.simulation && !project.hosted)
let resting = false
const driveAvailable = () => supportsInvitations() && !disconnected && !resting
let invitedVisit, chatVisit, profileOnly, irisSample
let countsForPocket
const iris = releaseOffice({
  available: driveAvailable,
  modal,
  sheet,
  refresh: () => (polling ? polling.then(poll) : poll()),
  async visit(id) {
    await polling
    await poll()
    if (!driveAvailable() || !modal.open || !$('#resident-desk') || !locate(id)) return
    modal.close()
    if (standup || liveReplay) resume()
    if (selectedId !== id || overview) visitDesk(id)
  },
  discuss: (text) => chats.discussRelease(text),
})
const pocket = pocketDesk({
  modal,
  sheet,
  changed() {
    $('#sharing-pocket').hidden = !pocket.active
    if (pocket.active && driveAvailable() && countsForPocket) pocket.update(countsForPocket)
  },
})
function stopPocket() {
  countsForPocket = undefined
  pocket.stop()
}
window.addEventListener('pagehide', stopPocket)
const chats = deskChat({
  activityTick(rows) {
    if (!rows || !driveAvailable()) return stopPocket()
    countsForPocket = pocketCounts(rows)
    pocket.update(countsForPocket)
  },
  root: $('#conversation'),
  plan: (size) => api('plan?size=' + encodeURIComponent(size)),
  modal,
  sheet,
  context: () => ({
    available: driveAvailable(),
    trees: worktrees,
    folder: project.name,
    workers: sessions.filter((p) => !p.resident),
    git: project.git,
    cast: config().cast,
    occupied: office.occupied,
    capacity: office.capacity,
    levels: floorCount(),
  }),
  changed() {
    if (!driveAvailable() || !loaded) return
    if (polling) polling.then(poll)
    else poll()
  },
  focus(id) {
    // The office poll can finish before the new provider row arrives.
    chatVisit = { id, until: Date.now() + 30000 }
    invitedVisit = profileOnly = undefined
    pending = []
    if (standup?.story) savedTour = standup
    if (standup || liveReplay) resume()
    if (polling) polling.then(poll)
    else poll()
  },
  done: () => dismiss(),
  profile() {
    profileOnly = selectedId
    updatePanel()
  },
  background(seat) {
    const f = office.floors.find((f) => seat > f.base && seat <= f.base + f.people.length)
    invitations.invite({ seat, zone: f?.plan.zones[seat - f.base - 1] ?? 'studio' })
  },
})
const invitations = deskControls({
  invalidate: () => invalidate(),
  sheet,
  modal,
  api,
  context: () => ({
    available: driveAvailable(),
    trees: worktrees,
    git: project.git,
    size: config().roles?.length ?? 0,
    selected: selectedId,
    vacant: (seat) => !office.occupied.has(seat),
  }),
  changed() {
    if (!driveAvailable()) return
    if (polling) polling.then(poll)
    else poll()
    if (loaded) updatePanel()
  },
  onStart(id) {
    invitedVisit = id
  },
  onBoard(id) {
    const spot = locate(id)
    if (!spot) return
    if (selectedId !== id) visitDesk(id)
    if (spot.level === level && options.illustrate && options.motion) engine.visitBoard(id)
    invalidate()
  },
})
function occupants(events, settings, previous, includeOwned = driveAvailable()) {
  const watched = withClaude(events, claude.state.snapshot, worktrees)
  const visible = includeOwned ? invitations.client.merge(watched, worktrees) : watched
  const rows = roster(
    includeOwned ? chats.merge(visible, worktrees) : visible,
    settings,
    project.simulation ? events.at(-1)?.at : undefined,
    previous,
    includeOwned ? chats.person : undefined,
  )
  claude.label(rows)
  if (includeOwned) {
    invitations.client.mark(rows)
    chats.mark(rows)
    const resident = iris.person()
    if (resident) rows.push(resident)
  }
  return rows
}
function inviteAt(index) {
  if (!driveAvailable() || pair[index] || index < 0 || index >= pair.length) return
  chats.launch({ seat: floor().base + index + 1 })
}
const claude = claudeWatch(() => {
  if (loaded && local && !standup && !liveReplay) updatePanel()
  poll()
})
function connect(host = project.codex && claude.state.target === undefined ? 'codex' : 'claude') {
  openConnections({
    worktrees,
    api,
    sheet,
    project,
    host,
    esc,
    icon,
    getEvents: () => (disconnected ? null : historyLog),
    getDesktop: () => (disconnected ? null : desktop),
    invitations: driveAvailable() ? invitations : undefined,
    claude: project.explicit && !project.simulation ? claude : undefined,
    refreshDesktop: project.codex ? () => refreshCodex(poll) : undefined,
  })
}
function floorScenes() {
  const keys =
    pair.filter(Boolean).length > 1
      ? [floor().plan.floor ? 'board' : 'visit', 'review', 'coffee', 'read']
      : ['coffee', 'read']
  if (!local && floorCount() > 1) keys.push('lift')
  if (!local) keys.push('marmalade')
  return Object.fromEntries(keys.map((key) => [key, actions[key]]))
}
function floorMenu() {
  sheet('Choose a floor', '<div id="floorCards"></div>')
  refreshFloors()
  $('#floorCards [aria-current]')?.focus()
}
function refreshFloors() {
  const list = modal.open && $('#floorCards')
  if (!list) return
  const cards = floorCards(office.floors, level, local && disconnected)
  if (cards === list.lastCards) return
  const focused = list.contains(document.activeElement) && document.activeElement.dataset.level
  list.innerHTML = cards
  list.lastCards = cards
  if (focused) list.children[Math.min(+focused, list.children.length - 1)]?.focus({ preventScroll: true })
}
let postcardView = false
function remember(field) {
  if (postcardView || (project.hosted && location.hash === '#campus')) return
  const saved = { ...options, motion: preferredMotion }
  try {
    localStorage.setItem(storeKey, JSON.stringify(saved))
  } catch {}
  if (!field || project.simulation) return
  const patch = displayPrefs({ [field]: saved[field] })
  if (Object.hasOwn(patch, field)) savePreferences('display', patch, 'Display settings')
}

function persist(settings) {
  if (!local) {
    options.example = settings
    remember()
    return
  }
  if (JSON.stringify(settings) === JSON.stringify(prefs.studio)) return
  prefs.studio = settings
  savePreferences('studio', settings, 'Layout')
}

function savePreferences(section, data, label) {
  const body = JSON.stringify(data)
  saveQueue = saveQueue
    .then(async () => {
      const r = await request('api/' + section, {
        method: 'POST',
        headers: { 'X-Garden': 'preferences', 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      })
      if (!r.ok) throw Error()
    })
    .catch(() => {
      notice = label + ' could not be saved.'
      updatePanel()
    })
}
// Keep one stable hillside around the building even when the two rooms
// have slightly different widths. Studio window masks use the exact walls.
function footprint(plan) {
  if (options.setting === 'studio') return plan
  return {
    floor: 0,
    width: Math.max(...office.floors.map((f) => f.plan.width)),
    depth: Math.max(...office.floors.map((f) => f.plan.depth)),
  }
}
function rebuild(reset = false) {
  campus?.remember(options.region, floorCount())
  pair = floor().people
  const plan = floor().plan
  const key = JSON.stringify({ ...plan, name: undefined })
  if (roomKey !== key) {
    engine.rebuild(plan, air.ground, air.region, footprint(plan))
    roomKey = key
    reset = true
  }
  if (reset) changeStory(Object.keys(floorScenes())[0], !local && !standup && options.motion)
  else {
    if (person >= 0 && !pair[person]) camera(-1)
    updatePanel()
  }
}
function sync(settings = config(), reset = false) {
  office = local
    ? dress(buildOffice(project.id, settings, sessions), office)
    : buildOffice('canopy', settings, null)
  engine.preparePortraits(office.floors)
  const dest = locate(selectedId)
  if (!dest && selectedId) {
    visitOrigin = undefined
    selectedId = null
    camera(-1)
  }
  level = dest?.level ?? Math.min(level, floorCount() - 1)
  if (!local || loaded || (reset && settings !== prefs.studio && settings.roles)) persist(office.settings)
  rebuild(reset)
  if (dest && person !== dest.index) camera(dest.index)
}
function changeFloor(n, touring = false) {
  visitOrigin = undefined
  const exterior = overview
  if (exterior) {
    beforeFind = undefined
    directory.leave()
  }
  overview = false
  flight = null
  selectedId = null
  if (modal.open) modal.close()
  if (!touring) standup = null
  const direction = n > level ? 1 : -1
  liveReplay = null
  if (local && !touring) sync()
  level = Math.min(n, floorCount() - 1)
  rebuild(true)
  if (options.motion && !exterior)
    $('#stage').animate(
      [
        { transform: 'translateY(' + direction * 23 + 'px)', opacity: 0.25 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      { duration: 420, easing: 'ease-out' },
    )
}
function changeStory(id, run = options.motion, first = 0, second = 1, docked = false) {
  kind = id
  engine.setStory(liveReplay?.returning ? 'returnLift' : kind, first, second)
  t = 0
  playing = run
  const following = director
  if (!docked) camera(-1)
  else if (person >= 0) camera(first)
  direct((following || id === 'marmalade') && !isFeed())
  invalidate()
  updatePanel()
}
const roomDescription = canvas.getAttribute('aria-label')
function windowView(enabled) {
  byWindow = enabled
  const invite = enabled && options.motion && options.keys
  canvas.setAttribute(
    'aria-label',
    enabled
      ? 'Window seat. ' + (invite ? 'Press Enter to invite Marmalade. ' : '') + 'Escape returns to the room.'
      : roomDescription,
  )
}
function direct(enabled) {
  if (byWindow) windowView(false)
  director = enabled
  $('button[data-act=director]').setAttribute('aria-pressed', String(enabled))
  invalidate()
}
function camera(who) {
  direct(false)
  person = who
  if (who < 0) engine.reset()
  else engine.followActor(who)
  $$('[data-person]').forEach((b) => b.classList.toggle('on', +b.dataset.person === who))
  invalidate()
}
function season() {
  return options.season === 'Auto' ? currentSeason(new Date().getMonth()) : options.season
}
function minutes() {
  const d = new Date()
  return options.minute ?? 60 * d.getHours() + d.getMinutes()
}
function environment() {
  if (resting) return
  const time = minutes(),
    s = season()
  refreshClimate()
  campus?.remember(air.region, floorCount())
  engine.changeSeason(air.ground, air.region, footprint(floor().plan))
  label('#place', locations[air.region])
  $('#light').title = locations[air.region] + ' · ' + air.condition + ' · ' + s
  if (modal.open && $('#forecast')) syncLightControls(time)
  label('#season', s)
  label('#clock', timeLabel(time))
  sound.weather(air)
  const main = $('main')
  main.dataset.setting = options.setting
  main.style.setProperty(
    '--wash',
    time >= 1000 || time < 450
      ? '#c2bfd6'
      : time >= 920
        ? '#ffe2b1'
        : { Winter: '#dce8ec', Summer: '#f7e9c5', Spring: '#f4dedc', Autumn: '#f8dbc7' }[s],
  )
  main.style.setProperty('--sky', time >= 1000 || time < 450 ? '#f4efee' : '#faf7f1')
  invalidate()
}

// Keep the last roster through a lost connection, but drop live poses and cues.
function observedType(p) {
  return local && disconnected && p ? 'stale' : p?.type
}
const isFeed = () => !!standup || (local && !liveReplay)
function updatePanel() {
  const feed = isFeed()
  refreshJournal()
  refreshFloors()
  label('#floor', 'Floor ' + twoDigits(level + 1) + ' of ' + twoDigits(floorCount()))
  label('#studioName', floor().plan.name)
  $('#studioName').title = overview ? '' : floor().plan.name
  const waiting = local && !disconnected && sessions.some((p) => p.type === 'waiting')
  $('#levels').classList.toggle('attention', waiting)
  $('#levels').title = waiting ? 'Choose floor · A session needs you' : 'Choose floor'
  $('#example').classList.toggle('on', !local)
  $('#local').classList.toggle('on', local)
  $('#player').hidden = feed
  $('button[data-act=director]').hidden = feed
  $('#stories').hidden = local || !!standup || !!liveReplay
  $('#observations').hidden = !local && !standup && !liveReplay
  $('#gather').hidden = !!standup || !!liveReplay
  $('#people').classList.toggle('dense', pair.filter(Boolean).length > 4)
  const highlights = local && !chats.waiting().length && offerStory()
  $('#gather').disabled =
    !highlights && !office.floors.some((f) => f.people.some((p) => p && (!p.resident || p.resident.tag)))
  $('#gather').innerHTML =
    icon('messages-square') +
    (highlights
      ? savedTour
        ? 'Resume standup'
        : 'Standup · ' + story.moments.length + (story.moments.length === 1 ? ' update' : ' updates')
      : 'Standup')
  label('#projectTitle', project.hosted ? project.name + ' · Demo' : local ? project.name : 'Canopy')
  const need = story?.needs?.[0]
  const learning = practice?.display({
    active: local && arrival.morning && !standup && !disconnected,
    need,
    atDesk: need?.personId === selectedId,
  })
  $('#simulation').hidden = !!learning || !local || !project.simulation || !!standup || selectedId !== null
  if (project.simulation) label('#local', project.hosted ? 'Guided demo' : 'Simulation')
  $('#clips').innerHTML = Object.entries(floorScenes())
    .map(
      ([key, [name, desc, symbol]]) =>
        `<button class="clip ${kind === key ? 'on' : ''}" data-clip="${key}" aria-pressed="${kind === key}"><span>${icon(symbol, 19)}</span><div><b>${name}</b><small>${desc}</small></div>${icon(key === kind ? 'circle-dot' : 'chevron-right', 16)}</button>`,
    )
    .join('')
  if (!local && !project.hosted && pair.some(Boolean))
    $('#clips').insertAdjacentHTML(
      'afterbegin',
      `<button class="clip" data-act="practiceChat"><span>${icon('messages-square', 19)}</span><div><b>Practice chat</b><small>Fictional · No account</small></div>${icon('chevron-right', 16)}</button>`,
    )
  tags.sync(pair, selectedId, options.tags)
  $('#people').innerHTML = pair
    .map((p, i) => {
      if (!p) return ''
      const desc = p.resident
        ? 'Release watch · ' + p.resident.state
        : [hosts[p.host], p.model, activity[observedType(p)]].filter(Boolean).join(' · ')
      return `<button title="${esc('Desk ' + (floor().base + i + 1) + ' · ' + (zoneNames[floor().plan.zones[i]] ?? 'Visitor') + ' · ' + desc)}" class="person ${observedType(p) === 'waiting' ? 'ask' : ''} ${person === i ? 'on' : ''}" data-person="${i}"><img class="portrait" src="${engine.portraits[i]}" alt=""><span><b>${esc(labelAt(p))}</b><small class="${local ? 'hostInfo' : ''}" id="state${i}"></small></span><span class="pip"></span></button>`
    })
    .join('')
  bubbles()
  const box = $('#observations')
  if (standup) {
    const current = standup.rows[standup.index]
    if (current.request && !chats.waiting().some((r) => r.attentionId === current.request.attentionId))
      current.withdrawn = true
    const spot = locate(current.personId)
    if (
      current.release &&
      !sessions.some((p) => p.id === current.personId && p.resident?.tag === current.release)
    )
      current.withdrawn = true
    const previousFocus = box.contains(document.activeElement) && document.activeElement.dataset.act
    box.innerHTML = standupMarkup(standup, {
      reviewed: review,
      motion: options.motion,
      offline: disconnected,
      now: Date.now(),
      canVisit: !!spot,
      canOpenReview: current.reviewBeat && current.id === followedPull.current?.beat?.id,
      portrait: spot && engine.castPortraits[floor(spot.level).plan.looks[spot.index]],
      saving: savingReview,
      partial: story?.partial,
    })
    if (previousFocus) {
      const buttons = [...box.querySelectorAll('button:enabled')]
      const focus = buttons.find((b) => b.dataset.act === previousFocus) ?? buttons.at(-1)
      focus?.focus({ preventScroll: true })
    }
  } else if (local || liveReplay) {
    const link = visibleLink()
    const child = pair.find((p) => p?.parent && pair.some((q) => q?.id === p.parent))
    const tools = [
      secondary('signals', 'History', 'history'),
      secondary('updates', 'Desk notes', 'messages-square'),
    ]

    if (local && desktop && !disconnected) tools.push(secondary('codexChats', codexLabel(desktop), 'monitor'))
    if (sessions.length || worktrees.length > 1 || Object.keys(config().homes ?? {}).length)
      tools.push(secondary('desks', 'Assign desks', 'layers'))
    if (canInspectGit({}))
      tools.push(
        secondary('worktreeOverview', worktrees.length > 1 ? 'Worktrees' : 'Git status', 'git-branch'),
      )
    const empty = !project.simulation && sessions.every((p) => p.resident) && !disconnected
    const welcome = empty && !project.codex
    if (!project.simulation) {
      const connectButton = secondary(
        'connect',
        claude.state.target !== undefined ? 'Watching Claude' : 'Connect a host',
        'monitor',
      )
      if (welcome) tools.unshift(connectButton)
      else tools.push(connectButton)
    }
    if (driveAvailable()) {
      if (empty && !chats.count) tools.unshift(secondary('practiceChat', 'Practice chat', 'sprout'))
      tools.unshift(secondary('conversations', 'Conversations', 'messages-square'))
      tools.unshift(secondary('invite', 'New conversation', 'plus'))
    }
    const shortcut = welcome && project.explicit && window.gardenDesktop?.platform
    const hint =
      notice ||
      (chats.paused && 'Reconnecting to conversations…') ||
      claude.state.error ||
      (worktrees.some((t) => t.missing)
        ? 'A worktree is unavailable. Check host connections.'
        : empty && driveAvailable() && !chats.count
          ? 'Try Practice chat with a fictional team, or start a New conversation in this folder.'
          : !sessions.length &&
            !disconnected &&
            connectionHint(desktop, shortcut && readerShortcut(shortcut)))
    box.innerHTML = liveReplay
      ? `<h2>Illustration · ${actions[kind][0]}</h2><p>${esc(liveReplay.source)} · ${clockText(liveReplay.at)}. Movements are staged.</p>${liveReplay.trip ? '<p>' + esc(liveReplay.a.name) + ' · Floor ' + (liveReplay.a.level + 1) + ' → ' + esc(liveReplay.b.name) + ' · Floor ' + (liveReplay.b.level + 1) + '</p>' : ''}${secondary('feed', local ? 'Return to live view' : 'End visit')}`
      : `<h2>${disconnected ? 'Feed unavailable' : empty ? 'No one at a desk' : office.occupied.size + ' seated · ' + sessions.length + ' recent'}</h2>
   ${chats.ended ? `<p role="status">${esc(chats.ended)}</p>${secondary('acknowledgeChat', 'Dismiss', 'x')}` : ''}
   <div class="office-tools${welcome ? ' welcome' : ''}">${tools.join('')}</div>
   ${link ? secondary('follow', 'Follow ' + esc(link.a.name) + ' → ' + esc(link.b.name) + ' · F' + (link.b.level + 1), 'layers') : ''}
   ${child ? secondary('handoff', 'Illustrate parent link') : ''}
   ${hint ? `<p>${esc(hint)}</p>` : ''}`
  }
  showContext()
  if (project.simulation) for (const el of document.querySelectorAll('[data-act=connect]')) el.hidden = true
  peek?.refresh()
  controls()
  invalidate()
}
function controls() {
  const play = $('#play')
  play.innerHTML = icon(playing ? 'pause' : 'play', 20)
  play.ariaLabel = playing ? 'Pause' : 'Play'
  play.title = play.ariaLabel
  $('#speed').textContent = speed + '×'
  $('button[data-act=tags]').innerHTML = icon(options.tags ? 'eye' : 'eye-off')
}

let connections = []
function visibleLink() {
  return connections.find(
    (e) =>
      e.across &&
      (e.a.level === level || e.b.level === level) &&
      office.floors[e.a.level]?.people[e.a.index]?.id === e.from &&
      office.floors[e.b.level]?.people[e.b.index]?.id === e.to,
  )
}
function rememberEvent(scene, building = office) {
  const now = Date.now()
  const event = exchange(building, scene, now, board)
  if (event) {
    const same = (e) =>
      (e.from === event.from && e.to === event.to) || (e.from === event.to && e.to === event.from)
    connections = [event, ...connections.filter((e) => !same(e))].slice(0, 12)
    if (liveReplay && same(liveReplay)) return
  } else if (scene.target || scene.to) return
  if (options.motion && options.illustrate && !standup && !document.hidden)
    pending = combine(pending, event ?? scene, now)
}
const labelAt = (p) =>
  p?.name + (local && pair.filter((q) => q?.name === p?.name).length > 1 ? ' · ' + p.desk : '')
function bubbles() {
  tags.update(pair, { name: labelAt, connections, standup, disconnected, motion: options.motion })
}
function replayLink(connection) {
  const home = level
  const { a, b } = connection
  if (local && sessions.some((p) => p.type === 'waiting')) {
    notice = 'Respond to the pending request in your host before following a visit.'
    updatePanel()
    return
  }
  if (
    office.floors[a.level]?.people[a.index]?.id !== a.id ||
    office.floors[b.level]?.people[b.index]?.id !== b.id
  )
    return
  if (level !== a.level) changeFloor(a.level)
  if (!connection.across) {
    illustrate(connection)
    return
  }
  liveReplay = { ...connection, home, trip: Math.sign(b.level - a.level) }
  changeStory('lift', true, a.index, a.index === 0 ? 1 : 0)
  const guest = floor(a.level).plan.looks[a.index]
  prepareDestination({
    plan: { ...floor(b.level).plan, guest },
    people: floor(b.level).people,
    level: b.level,
  })
}
function prepareDestination(destination) {
  liveReplay.destination = destination
  // Warm the room on the approach. A seek straight into the ride also
  // prepares it synchronously if this idle slot has not happened yet.
  const warm = () => {
    if (liveReplay?.destination === destination) engine.prepareLift(destination)
  }
  if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 750 })
  else setTimeout(warm, 40)
}
function arrive(remaining) {
  const { a, b, destination } = liveReplay
  const guest = pair[a.index]
  level = destination.level
  const plan = destination.plan
  engine.rebuild(plan, air.ground, air.region, footprint(plan))
  roomKey = plan.guest === undefined ? JSON.stringify(plan) : null
  if (plan.guest !== undefined) {
    pair = [...destination.people, guest]
    changeStory(liveReplay.kind, true, pair.length - 1, b.index, true)
    liveReplay.trip *= -1
    prepareDestination({
      plan: floor(a.level).plan,
      people: floor(a.level).people,
      level: a.level,
      away: a.index,
    })
  } else {
    pair = destination.people
    liveReplay.returning = true
    liveReplay.destination = null
    changeStory('lift', true, a.index, a.index === 0 ? 1 : 0, true)
  }
  t = remaining
}
function exampleTrip() {
  const a = floor().people[0],
    n = (level + 1) % floorCount(),
    b = floor(n).people[0]
  const link = exchange(office, {
    seat: +a.id,
    target: +b.id,
    kind: 'brief',
    source: 'Example briefing',
    example: true,
    at: Date.now(),
  })
  connections = [link]
  replayLink(link)
}

function illustrate(scene) {
  const from = scene.from ?? office.occupied.get(scene.seat)?.id
  const to = scene.to ?? office.occupied.get(scene.target)?.id
  if (!from || (scene.target && !to) || from === to) return false
  const i = pair.findIndex((p) => p?.id === from),
    j = to ? pair.findIndex((p) => p?.id === to) : i === 0 ? 1 : 0
  if (i < 0) return false
  if (j < 0) {
    const seat = office.assigned[to]
    if (seat)
      notice =
        scene.source + ' · Linked with desk ' + seat + ' on floor ' + Math.ceil(seat / office.capacity) + '.'
    return false
  }
  if (pair[i]?.type === 'waiting' || pair[j]?.type === 'waiting') return false
  if (!to && pair[i].type !== 'idle') return false
  liveReplay = scene
  changeStory(scene.kind, true, i, j)
  return true
}
function pump() {
  // A visit or a desk preview belongs to the viewer. Never take the
  // camera away mid-gesture to illustrate a queued background event.
  if (
    chatVisit ||
    (invitedVisit && locate(invitedVisit)) ||
    byWindow ||
    peek?.active ||
    quiet ||
    overview ||
    selectedId ||
    !local ||
    liveReplay ||
    standup ||
    modal.open ||
    document.hidden ||
    !options.motion ||
    !options.illustrate ||
    sessions.some((p) => p.type === 'waiting')
  )
    return
  while (pending.length) {
    if (pending[0].ready > Date.now()) return
    const scene = pending.shift()
    if (Date.now() - scene.queued < 18000 && illustrate(scene)) break
  }
}
function resume() {
  if (liveReplay?.trip) level = liveReplay.home
  if (!local) connections = []
  const restore = standup?.restore
  if (standup?.story && !savedTour) {
    for (const row of standup.rows.slice(0, standup.index + 1)) presented.add(row.id)
  }
  liveReplay = null
  standup = null
  if (restore) {
    level = restore.level
    selectedId = restore.selectedId
    visitOrigin = restore.visitOrigin
  }
  sync(config(), true)
  restore?.view()
  if (restore?.overview) {
    overview = true
    updatePanel()
  }
  pump()
}
let polling = null,
  pollTimer
function poll() {
  if (resting) return Promise.resolve()
  if (polling) return polling
  clearTimeout(pollTimer)
  polling = readActivity().finally(() => {
    polling = null
    if (!resting && !project.hosted) pollTimer = setTimeout(poll, document.hidden ? 10000 : 2400)
  })
  return polling
}
// Desktop can keep this project alive while the user visits another one.
// The server separately revokes all outstanding previews and decision keys.
async function setResting(on) {
  if (resting === on) return
  resting = on
  document.body.inert = on
  if (on) {
    clearTimeout(pollTimer)
    stopPocket()
    chats.setResting(true)
    if (modal.open) modal.close()
    chatVisit = invitedVisit = undefined
    companion.reset()
    invitations.reset()
    claude.stop()
    followedPull.clear()
    window.dispatchEvent(new Event('garden-sound-stop'))
    return
  }
  await polling
  if (resting) return
  await desktopView()
  if (resting) return
  chats.setResting(false)
  await poll()
  if (!resting) invalidate()
}
function simCard(step) {
  const card = $('#simulation')
  if (card.dataset.step === String(step.index)) return
  card.dataset.step = step.index
  const intro = project.inside
    ? 'Behind the build · Replay'
    : step.index === -1
      ? 'Morning · Fictional team'
      : 'Simulation · ' + (step.index + 1) + ' of ' + step.total
  card.innerHTML = `<div class="eyebrow">${intro}</div><p>${esc(step.text)}</p><button data-act="step">${esc(step.action)} ${icon('chevron-right', 15)}</button>${project.hosted && step.index === 0 ? `<button data-act="morning">${icon('sunrise', 14)} Morning check</button>` : ''}`
}
async function simulate(preview = false) {
  const button = preview ? $('#simulation [data-act=morning]') : $('#simulation button')
  if (!button || button.disabled) return
  button.disabled = true
  try {
    const res = await request('api/advance?from=' + (preview ? 'morning' : $('#simulation').dataset.step), {
      method: 'POST',
      headers: { 'X-Garden': 'advance' },
    })
    if (!res.ok && res.status !== 409) throw Error()
    await polling
    await poll()
  } catch {
    button.textContent = 'Retry simulation'
  } finally {
    button.disabled = false
  }
}
const checkoutIds = (trees) => trees.map((tree) => tree.id).sort()
async function desktopView() {
  if (!project.explicit || project.simulation || !window.gardenDesktop?.officeView) return
  try {
    return await window.gardenDesktop.officeView(local ? checkoutIds(worktrees) : null)
  } catch {
    // Switching windows can close the bridge while a feed is in flight.
  }
}
async function readActivity() {
  try {
    const residentRevision = iris.revision
    const [feed, links] = await Promise.all([api('activity'), local ? api('return').catch(() => null) : null])
    if (resting) return
    if (feed.simulation) {
      // Each replay begins downstairs with the lead, even when a morning
      // visit or the last guided step ended at the upstairs developer.
      if (local && feed.simulation.index === 0 && $('#simulation').dataset.step !== '0') {
        level = 0
        liveReplay = standup = selectedId = null
        pending = []
        connections = []
        camera(-1)
      }
      simCard(feed.simulation)
      arrival = { awaySince: feed.awaySince, morning: !!feed.awaySince }
    }
    const desktopChanged = JSON.stringify(desktop) !== JSON.stringify(feed.desktop)
    desktop = feed.desktop
    const metricsChanged = JSON.stringify(metrics) !== JSON.stringify(feed.metrics ?? {})
    metrics = feed.metrics ?? {}
    const notes = feed.notes ?? []
    const priorGap = historyGap
    historyGap = !feed.notes || !!feed.worktrees?.some((t) => t.missing)
    const nextTrees = feed.worktrees ?? []
    const scopeChanged = JSON.stringify(worktrees) !== JSON.stringify(nextTrees)
    const selectionChanged = scopeChanged && checkoutIds(worktrees).join() !== checkoutIds(nextTrees).join()
    worktrees = nextTrees
    if (!loaded || selectionChanged) {
      const left = await desktopView()
      if (left && local && !loaded) arrival = returnWindow(left, arrival.returnedAt)
      if (loaded && !project.simulation) arrival = returnWindow()
    }
    if (scopeChanged) {
      invitations.reset()
      invitedVisit = undefined
      companion.reset()
      if (loaded) claude.scopeChanged(worktrees)
      beforeFind = visitOrigin = undefined
      directory.reset()
      if (
        modal.open &&
        $(
          '.codex-target,.codex-list,#changes,#tree-overview,#desk-assignments,#connections,#notes[data-board],#owner-reply,#drive-invite,#drive-review,#planning-board,.chat-setup',
        )
      )
        modal.close()
      followedPull.clear()
      presented.clear()
      connections = []
      pending = []
      savedTour = null
      if (local && (liveReplay || standup)) {
        standup = liveReplay = null
        camera(-1)
      }
    }
    const history = feed.events
    const reviewChanged = feed.reviewed && (feed.reviewed.at > review.at || (!feed.reviewed.at && review.at))
    if (reviewChanged || (!history.length && !notes.length && feed.reviewed)) review = feed.reviewed
    const nextReturn = new Map(Object.entries(links?.grants ?? {}))
    const linkChange =
      nextReturn.size !== returnable.size ||
      [...nextReturn].some(([id, grant]) => returnable.get(id) !== grant)
    returnable = nextReturn
    if (local && project.explicit && !project.simulation && (!document.hidden || window.gardenDesktop))
      claude.tick(worktrees)
    // Restore only reverified ownership before rebuilding the first frame
    // after a disconnect. Otherwise the selected desk disappears for a poll.
    let includeOwned = driveAvailable()
    if (disconnected && supportsInvitations()) {
      const fresh = await invitations.client.tick(true)
      includeOwned = fresh?.status === 'ok' && fresh.enabled && supportsInvitations()
    } else if (includeOwned) invitations.client.tick()
    if (project.explicit && !project.simulation && !project.hosted) iris.sync(feed.resident, residentRevision)
    const rows = occupants(history, prefs, scopeChanged ? [] : sessions, includeOwned)
    const changed =
      scopeChanged ||
      priorGap !== historyGap ||
      reviewChanged ||
      desktopChanged ||
      metricsChanged ||
      JSON.stringify(historyLog) !== JSON.stringify(history) ||
      linkChange ||
      disconnected ||
      !loaded ||
      JSON.stringify(rows) !== JSON.stringify(sessions) ||
      JSON.stringify(notes) !== JSON.stringify(updates)
    const events = loaded && local && !scopeChanged ? transitions(sessions, rows, notes, updates) : []
    if (loaded && local && !project.simulation && !disconnected && !scopeChanged && !document.hidden)
      chimes.play(chimeFor(sessions, rows, options))
    sessions = rows
    historyLog = history
    updates = notes
    if (changed) {
      board = boardSeats(rows, history)
      const valid = (link) => validLink(link, notes, board)
      connections = connections.filter(valid)
      pending = pending.filter(valid)
    }
    if (changed && (savedTour || standup)) {
      const retained = new Set([...history, ...notes].filter((e) => !e.branchChanged).map((e) => e.id))
      const expired = (tour) =>
        staleDecisions(tour, notes, board) ||
        tour?.rows.some((row) => row.ids?.some((id) => !retained.has(id)))
      if (expired(savedTour)) savedTour = null
      if (local && standup && (standup.story ? expired(standup) : staleDecisions(standup, notes, board)))
        resume()
    }
    if (changed && modal.open && $('#notes')) {
      const list = $('#notes')
      list.innerHTML = updateList(list.boardScope)
    }
    loaded = true
    disconnected = false
    if (local) {
      if (changed) notice = feed.notes ? '' : 'Local updates unavailable.'
      if (changed && standup) {
        // Keep the current speaker's frame stable while allowing the live cue to update.
        const fresh = new Map(rows.map((p) => [p.id, p]))
        pair = pair.map((p) => p && (fresh.get(p.id) || p))
        updatePanel()
      }
      const before = office
      let current
      if (events.length) {
        for (const e of events) {
          const key = JSON.stringify(e)
          if (seen.has(key)) continue
          seen.add(key)
          if (seen.size > 300) seen.delete(seen.values().next().value)
          const building =
            e.kind === 'deliver' && e.from ? before : (current ??= buildOffice(project.id, config(), rows))
          rememberEvent(e, building)
        }
      }
      const waiting = rows.some((p) => p.type === 'waiting')
      if (waiting || !rows.length) {
        pending = []
        if (liveReplay) {
          if (liveReplay.trip) level = liveReplay.home
          liveReplay = null
          camera(-1)
          sync(config(), true)
        }
      }
      if (
        liveReplay &&
        !liveReplay.to &&
        !liveReplay.target &&
        rows.find((p) => p.id === liveReplay.from)?.type !== 'idle'
      ) {
        liveReplay = null
        camera(-1)
      }
      if (liveReplay && changed) {
        const latest = new Map(rows.map((p) => [p.id, p]))
        pair = pair.map((p) => (p ? { ...p, ...latest.get(p.id) } : p))
        updatePanel()
      }
      if (!standup && !liveReplay) {
        if (pending[0]?.kind === 'deliver') pump()
        if (!liveReplay) {
          const freed = Array.from(office.occupied).some(
            ([n, p]) =>
              p.type === 'idle' && !p.invited && Date.now() - p.at >= 120000 && config().pins?.[n] !== p.id,
          )
          if (changed || freed) sync()
          if (chatVisit && !modal.open) {
            const row = chats.lookup(chatVisit.id)
            if (row?.state === 'closed' || Date.now() > chatVisit.until) chatVisit = undefined
            // Before native ready, the provisional session is the launch id.
            // Visiting it would drop the selection on the next status event.
            else if (row?.character && locate(row.session)) {
              chatVisit = undefined
              if (selectedId === row.session) updatePanel()
              else visitDesk(row.session)
            }
          }
          if (invitedVisit && locate(invitedVisit) && !modal.open) {
            visitDesk(invitedVisit)
            invitedVisit = undefined
          }
          pump()
        }
      }
      companion.publish()
    }
  } catch (error) {
    if (resting) return
    stopPocket()
    companion.reset()
    followedPull.clear()
    console.warn(error)
    if (!disconnected && local) {
      if (standup?.story) savedTour = standup
      liveReplay = null
      standup = null
      playing = false
      disconnected = true
      chatVisit = undefined
      chats.hide()
      if (modal.open && $('.chat-setup,#resident-desk')) modal.close()
      invitedVisit = undefined
      invitations.reset()
      if (modal.open && $('.codex-target,.codex-list,#changes,#tree-overview,#desk-assignments'))
        modal.close()
      connections = []
      pending = []
      rebuild(true)
      if (selectedId) camera(locate(selectedId)?.index ?? -1)
    }
  }
}
function source(useLocal) {
  stopPocket()
  companion.reset()
  beforeFind = visitOrigin = undefined
  directory.reset()
  if (standup?.story) savedTour = standup
  overview = false
  flight = null
  selectedId = null
  connections = []
  if (!useLocal) {
    invitedVisit = undefined
    invitations.reset()
    claude.stop()
    followedPull.clear()
  }
  local = useLocal
  decorEditor?.setLocal(!!(local && project.explicit && !project.hosted && !project.simulation))
  chatVisit = profileOnly = undefined
  chats.enable(supportsInvitations())
  if (loaded) desktopView()
  standup = null
  level = 0
  liveReplay = null
  notice = ''
  pending = []
  sync(config(), true)
}
function offerStory() {
  return (
    !disconnected &&
    (savedTour ||
      (story?.moments.length &&
        (story.invited || (project.simulation && story.moments.some((row) => !presented.has(row.id))))))
  )
}
function advance(manual = false) {
  if (!nextMoment(standup, locate, level, options.motion)) return resume()
  if (manual) standup.paused = true
  if (standup.level !== level) changeFloor(standup.level, true)
  if (options.motion) camera(standup.speaker)
  updatePanel()
  if (matchMedia('(max-width:800px)').matches) $('main').scrollTop = 0
  else
    $('#observations').scrollIntoView({ block: 'nearest', behavior: options.motion ? 'smooth' : 'instant' })
}
function tour(highlights = false, inside = false) {
  const rows = inside
    ? behindTheBuild(office, location.hash)
    : highlights
      ? (savedTour?.rows ?? story.moments)
      : liveStandup(
          recap(office, updates, !local, board),
          local ? chats.waiting() : [],
          local ? chats.replies() : [],
        )
  if (!rows.length || standup) return
  if (modal.open) modal.close()
  const restore = { level, overview, selectedId, visitOrigin, view: engine.saveView() }
  if (overview) overview = false
  selectedId = null
  pending = []
  liveReplay = null
  playing = false
  standup = createTour(rows, { story: highlights, inside, restore, motion: options.motion })
  if (highlights && savedTour) {
    standup.index = savedTour.index - 1
    savedTour = null
  }
  advance()
}
function draw(dt, dirty, reserve) {
  if (resting) return 0
  const focused = document.hasFocus()
  if (campus.draw(dt, dirty)) return frameRate({ focused, reserve, campus: true, animated: options.motion })
  const furnishing = decorEditor.active
  const player = sound.scene(performance.now() / 1000, options.motion)
  const detail = furnishing || player.focused
  if (standup && !standup.paused && !modal.open && options.motion && (standup.delay -= dt) <= 0) advance()
  const feed = isFeed()
  const ambient = !modal.open && options.motion && !standup?.paused
  if (overview && !detail) {
    if (dirty || flight || ambient) drawBuilding(dt)
    return frameRate({ focused, reserve, quiet, moving: flight, animated: ambient })
  }
  if (modal.open && !dirty && !detail) return 0
  const active = playing && !feed && !modal.open
  let { duration } = engine.sequence
  if (active) {
    t += dt * speed
    if (liveReplay?.destination && t >= duration) {
      arrive(t - duration)
      duration = engine.sequence.duration
    }
    if (t >= duration) {
      if (liveReplay) {
        resume()
        return
      }
      if (options.loop) t %= duration
      else {
        t = duration
        playing = false
        controls()
      }
    }
  }
  if (options.motion && (active || (feed && ambient))) elapsed += dt * (feed ? 1 : speed)
  const result = engine.render({
    t,
    dt,
    now: feed ? elapsed : t,
    ambientTime: elapsed,
    minutes: minutes(),
    player,
    invited: !!(local && !standup && !liveReplay && !selectedId && !quiet && !detail && offerStory()),
    trip: detail ? 0 : (liveReplay?.trip ?? 0),
    destination: !detail && liveReplay?.destination,
    live: local && options.illustrate && !standup && !liveReplay && !disconnected,
    connections,
    observed: feed ? pair.map(observedType) : null,
    bystanders: local && !feed ? pair.map(observedType) : null,
    visitAge: selectedId && !detail && ambient ? player.time - visitStarted : undefined,
    speaker: detail ? undefined : standup?.speaker,
    occupied: pair,
    rain: air.rain,
    setting: options.setting,
    level,
    weather: options.weather,
    air: atmosphere(),
    instant: !options.motion,
    quiet: !options.motion,
    labels: !quiet && !detail,
    byWindow: !detail && byWindow,
    director: !detail && director,
  })
  if (detail) invitations.position([], null, false)
  if (player.focused) {
    sound.position(engine.recordSpots(), !result.cameraMoving)
    return frameRate({
      focused,
      reserve,
      quiet: true,
      moving: (result.cameraMoving || result.playerMoving) && options.motion,
      animated: player.power && options.motion,
    })
  }
  if (furnishing) {
    decorEditor.position()
    return (result.cameraMoving || result.catMoving) && options.motion ? 60 : 0
  }
  const moving =
    result.cameraMoving ||
    result.playerMoving ||
    result.catMoving ||
    result.greeting ||
    (!feed && playing) ||
    (ambient && (standup || result.actors.some((p) => p.walk > 0 || p.departing)))
  const hz = frameRate({ focused, reserve, quiet, moving: !modal.open && moving, animated: feed && ambient })
  // Leave hidden name tags, playback and desk text alone. Exiting quiet
  // view schedules a fresh frame, also when ambient motion is off.
  invitations.position(
    pair,
    result.labels,
    driveAvailable() && !quiet && !standup && !liveReplay && !modal.open,
  )
  if (quiet) return hz
  tags.draw(result.labels)
  result.labels.forEach((_, i) => {
    if (!pair[i]) return
    if (!$('#state' + i)) return
    const actor = result.actors[i]
    const resident = pair[i]?.resident
    const state =
      local && resident && !disconnected
        ? 'Release watch · ' + (resident.tag ? 'New release' : resident.state)
        : local
          ? [hosts[pair[i].host], pair[i].model].filter(Boolean).join(' · ') +
            ' · ' +
            activity[observedType(pair[i])]
          : actor.walk > 0.06
            ? 'Walking'
            : actor.reading > 0.1
              ? 'Reading'
              : actor.coffee > 0.1
                ? 'Coffee break'
                : actor.talk > 0.1
                  ? 'Speaking'
                  : actor.listen > 0.1
                    ? 'Listening'
                    : actor.type > 0.1
                      ? zoneNames[floor().plan.zones[i]]
                      : actor.sit > 0.5
                        ? 'Seated'
                        : 'Standing'
    label('#state' + i, state)
  })
  if (!feed) {
    const fmt = (v) => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0')
    $('#timeline').value = (1000 * t) / duration
    const caption =
      kind === 'marmalade'
        ? [
            'Waking up',
            'On the rug',
            engine.sequence.snack ? 'Snack time' : 'A drink',
            'Up to the window',
            'A little nap',
            'Heading back',
            'Curling up',
          ][result.stage]
        : ['At the desks', 'On the way', captions[kind], 'Heading back', 'At the desks'][result.stage]
    const docked = liveReplay?.trip && kind !== 'lift' && t < 1.8
    label(
      '#phase',
      liveReplay?.destination && t >= duration - rideSeconds ? captions.lift : docked ? 'Arriving' : caption,
    )
    label('#timer', fmt(t) + ' / ' + fmt(duration))
  }
  label(
    '#percent',
    byWindow || (director && kind === 'marmalade') ? 'Room' : Math.round(result.zoom * 100) + '%',
  )
  return hz
}

function sheet(title, body) {
  decorEditor?.close()
  label('#heading', title)
  $('#contents').innerHTML = body
  if (!modal.open) modal.showModal()
}

function layout() {
  openLayout({
    sheet,
    api,
    office,
    level,
    local,
    project,
    sessions,
    config,
    light: {
      region: options.region,
      sky: options.sky,
      season: season(),
      minute: options.minute ?? 840,
      decor: options.decor ?? {},
    },
    furnish: decorEditor.open,
    apply: (settings, scene, decor) => {
      modal.close()
      visitOrigin = undefined
      standup = liveReplay = null
      if (scene) {
        Object.assign(options, scene)
        if (!project.simulation) savePreferences('display', scene, 'Scenery')
        remember()
        refreshClimate()
        roomKey = null
      } else if (decor) {
        options.decor = decor
        remember('decor')
      }
      engine.setDecor(options.decor)
      sync(settings, true)
      if (scene) environment()
    },
  })
}
function writableBoard(item) {
  return !item.worktree || worktrees.some((t) => t.id === item.worktree && t.current)
}
function updateList(scope) {
  return noteList(updates, { scope, writableBoard, clockText, hosted: project.hosted })
}
function showBoardNotes() {
  const spot = locate(selectedId)
  if (!local || !spot) return
  const { p } = spot
  const scope = { worktree: p.worktree, seat: p.seat ?? spot.seat }
  sheet(
    'Board seat ' + scope.seat,
    `<p>${esc(p.worktreeLabel || 'Current checkout')} · Anyone with access to this board can write under this number.</p>
    <ol id="notes" data-board>${updateList(scope)}</ol>` + done,
  )
  $('#notes').boardScope = scope
}
function showUpdates(from = Math.min(50, floor().base + 1), to = from === 1 ? 2 : 1) {
  const list = updateList()
  if (project.hosted)
    return sheet(
      'Demo updates',
      '<p>Fictional desk notes from the guided demo. Run Garden Office locally to write your own.</p><ol id="notes">' +
        list +
        '</ol>' +
        done,
    )
  sheet(
    'Local updates',
    `<p>Use board seat numbers even when desks move. Notes stay on this machine.${worktrees.length > 1 ? ' New notes go to the current checkout only. Other boards are read-only here.' : ''}</p>
 <form id="message">
 <div class="duo"><label>From seat<input type="number" min="1" max="50" required id="from" value="${from}"></label><label>To seat<input type="number" min="1" max="50" required id="to" value="${to}"></label>
 <label>Kind<select id="kind"><option value="request">Request</option><option value="reply">Reply</option></select></label></div>
 <input type="text" placeholder="Write a short note…" aria-label="Note" required maxlength="280" id="text">
 <small id="status" role="alert"></small><button class="primary" type="submit">Post locally</button></form>
 <details><summary>Read from your project terminal</summary><code>node observer/status.mjs --enable --project . --seat ${to} --inbox</code><p>Run from Garden Office and replace the project path with your project directory. Use the same seat number in your host.</p></details>
 <ol id="notes">${list}</ol>`,
  )
  $('#to').oninput = (e) => {
    if (e.target.checkValidity())
      label(
        '#contents code',
        'node observer/status.mjs --enable --project . --seat ' + e.target.valueAsNumber + ' --inbox',
      )
  }
  $('#message').onsubmit = async (e) => {
    e.preventDefault()
    const form = e.target
    const body = {
      enabled: true,
      seat: $('#from').valueAsNumber,
      to: $('#to').valueAsNumber,
      kind: $('#kind').value,
      text: $('#text').value.trim(),
    }
    if (!body.text || body.seat === body.to) {
      label('#status', 'Enter a note and choose different desks.')
      return
    }
    form.querySelector('button').disabled = true
    try {
      const result = await request('api/updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Garden': 'update' },
        body: JSON.stringify(body),
      })
      if (!result.ok) throw Error()
      await polling
      await poll()
      if (form.isConnected && modal.open) showUpdates(body.seat, body.to)
      updatePanel()
    } catch {
      if (form.isConnected) {
        label('#status', 'Could not save the note. Check the connection and text.')
        form.querySelector('button').disabled = false
      }
    }
  }
}
const done = '<button class="primary" data-act="close">Done</button>'

let air
const views = new Map()
function atmosphere() {
  return passingLight(air, options.motion ? elapsed : 0)
}
function refreshClimate() {
  air = climate({ region: options.region, sky: options.sky, minutes: minutes(), season: season() })
  const current = air.region
  if (!views.has(current)) {
    views.set(current, null)
    engine
      .loadView(current)
      .then((texture) => {
        views.set(current, texture)
        if (air.region === current) {
          air.painting = texture
          invalidate()
        }
      })
      .catch(() => {
        views.delete(current)
        if (air.region === current) label('#place', locations[current] + ' · Artwork unavailable')
      })
  }
  air.painting = views.get(current)
}
const clockPresets = { local: null, early: 480, day: 720, gold: 980 }
const previewMinute = (time) => Math.max(480, Math.min(1020, time))

// Refresh the existing controls so keyboard focus and scroll position
// survive a preview, even on a phone with the season controls below the fold.
function syncLightControls(time) {
  label('#forecast', air.condition)
  for (const field of ['region', 'sky', 'setting', 'season', 'minute']) {
    for (const button of $$('#contents button[data-' + field + ']')) {
      const id = button.dataset[field]
      const active = (field === 'minute' ? clockPresets[id] : id) === options[field]
      button.setAttribute('aria-pressed', String(active))
      if (field !== 'region') button.classList.toggle('on', active)
    }
  }
  const slider = $('#hour')
  slider.value = previewMinute(time)
  const caption = display('hour', slider.valueAsNumber)
  slider.setAttribute('aria-valuetext', caption)
  slider.nextElementSibling.textContent = caption
}

function light() {
  const choices = (key, items) =>
    `<div class="choices">${Object.entries(items)
      .map(([id, n]) => `<button data-${key}="${id}">${n}</button>`)
      .join('')}</div>`
  const cards = Object.entries(locations)
    .map(
      ([id, name]) =>
        `<button class="postcard" data-region="${id}"><img alt="" src="${id}.webp"><b>${name}</b></button>`,
    )
    .join('')
  sheet(
    'Light & landscape',
    `<div id="landscapes">${cards}</div>
 <div class="between"><h2>Weather</h2><small id="forecast" aria-live="polite"></small></div>
 ${choices('sky', skies)}
 <small>Auto simulates weather without location access.</small>
 ${sound.controls()}
 <h2>Time of day</h2>
 ${choices('minute', { local: 'Local time', early: 'Morning', day: 'Noon', gold: 'Sunset' })}
 ${range('hour', 'Preview', 480, 1020, 5, previewMinute(minutes()))}
 <h2>Season</h2>
 ${choices('season', { Auto: 'Auto', Spring: 'Spring', Summer: 'Summer', Autumn: 'Autumn', Winter: 'Winter' })}
 <h2>Setting</h2>
 ${choices('setting', { hillside: 'Hillside', studio: 'Studio' })}
 ${done}`,
  )
  syncLightControls(minutes())
  sound.sync()
}

function applyMotion() {
  options.motion = motionEnabled(preferredMotion, reducedMotion.matches)
  if (!options.motion) {
    playing = false
    pending = []
    if (standup) standup.paused = true
    if (liveReplay) resume()
    direct(false)
  }
  invalidate()
  updatePanel()
  if ($('#motion')) $('#motion').checked = options.motion
  syncDisplayControls(reducedMotion.matches)
}

function more() {
  sheet(
    'Motion and display',
    displayControls(options, {
      mac: window.gardenDesktop?.platform === 'darwin',
      companion: !!window.gardenDesktop?.setCompanion,
      simulation: project.simulation,
    }) +
      (driveAvailable()
        ? secondary('resident', 'Resident desk · Iris', 'history') +
          secondary('pocket', pocket.active ? 'Pocket view · Sharing counts' : 'Pocket view', 'radio')
        : '') +
      (driveAvailable() ? secondary('clearActivity', 'Clear local activity', 'history') : '') +
      done,
  )
  syncDisplayControls(reducedMotion.matches)
}

let historyLog = [],
  board = boardSeats([]),
  review = { ids: [], at: 0 },
  book,
  journalView = 'all',
  savingReview = false

function briefing(refresh = false) {
  showBriefing(
    sheet,
    story,
    {
      office,
      now: Date.now(),
      offline: disconnected,
      returnable,
      windows: project.windows,
      morning: arrival.morning,
      canTour: !standup && !liveReplay && !disconnected && !!(story.moments.length || savedTour),
      savedTour,
    },
    refresh,
  )
}
function refreshJournal() {
  $('#returnRail').hidden = !local
  if (!local) return
  const snapshot = {
    events: historyLog,
    sessions,
    notes: updates,
    reviewed: review,
    office,
    offline: disconnected,
  }
  book = journal(snapshot)
  story = returnStory({
    ...snapshot,
    ...arrival,
    historyGap,
  })
  if (story.moments.every((row) => presented.has(row.id))) story.invited = false
  if (!disconnected) addReviewBeat(story, followedPull.current, arrival, presented, worktrees)
  if (worktrees.some((t) => t.missing)) {
    story.partial = true
    story.coverage = 'Some worktrees are unavailable'
  }
  attentionRail(story, disconnected, arrival.morning, selectedId)
  quietBar()
  if (modal.open && $('#journal')) showJournal(journalView, true)
  else if (modal.open && $('#briefing')) briefing(true)
}
let sourceIds
function showJournal(tab = 'all', refresh = false, ids) {
  if (!refresh) sourceIds = ids
  journalView = tab
  const current = sourceIds
    ? journal({
        events: historyLog.filter((e) => sourceIds.includes(e.id)),
        notes: updates.filter((n) => sourceIds.includes(n.id)),
        sessions,
        reviewed: review,
        office,
        offline: disconnected,
      })
    : book
  historyPanel({
    book: current,
    sheet,
    modal,
    tab,
    review,
    disconnected,
    returnable,
    windows: project.windows,
    portraits: engine.castPortraits,
    savingReview,
    refresh,
    onFilter: (ids) => (shownEvidence = ids),
    canBrief: local && !standup && !liveReplay,
    source: !!sourceIds,
  })
}
async function markSeen(ids) {
  if (savingReview || disconnected) return
  savingReview = true
  if ($('[data-mark]')) $('[data-mark]').disabled = true
  const tour = standup
  if (tour) tour.paused = true
  try {
    const r = await request('api/review', {
      method: 'POST',
      headers: { 'X-Garden': 'review', 'Content-Type': 'application/json' },
      body: JSON.stringify(ids),
    })
    if (!r.ok) throw Error()
    review = await r.json()
    if ($('#journalStatus')) label('#journalStatus', 'Reviewed. Pending requests stay visible.')
  } catch {
    label($('#journalStatus') ? '#journalStatus' : '#returnStatus', 'Could not save your review. Try again.')
  } finally {
    savingReview = false
    if (tour && standup === tour) updatePanel()
    else refreshJournal()
  }
}
function editWorker() {
  const spot = locate(selectedId)
  if (!spot) return
  const { p, index } = spot
  if (!local) {
    const room = floor(spot.level)
    const look = room.plan.looks[index]
    const style = { sprite: faceOf(look), knit: outfit(look).name }
    sheet(
      'Wardrobe',
      `<form id="worker">
        <p>Dress ${esc(p.name)} for this example. Picking a face in use swaps the two faces on this floor.</p>
        ${outfitPicker(style, engine.castPortraits)}
        <small>${postcardView ? 'Changes last until you leave this example.' : 'Saved in this browser. Postcards keep the original cast.'}</small>
        <div class="wardrobe-actions"><button type="reset" class="secondary">Restore default</button><button type="submit" class="primary">Save look</button></div>
       </form>`,
    )
    const form = $('#worker')
    bindOutfit(form, engine.previewOutfit)
    form.onsubmit = form.onreset = (event) => {
      event.preventDefault()
      const { look, knit } = form.elements
      const choice = event.type === 'submit' ? dressedLook(Number(look.value), knit.value) : undefined
      modal.close()
      sync(changeCostume(config(), room, index, choice))
    }
    return
  }
  if (!p.worker) return
  const worker = p.worker
  const current = config().cast?.[worker]
  const chat = worker.startsWith('chat:')
  const labelText = chat
    ? 'Conversation'
    : p.seat
      ? 'Host seat ' + p.seat
      : hosts[p.host] + (p.parent ? ' subagent ' : ' worker ') + worker.match(/\d+$/)[0]
  sheet(
    'Edit character',
    `<form id="worker">
  <p>${esc([p.worktreeLabel, labelText].filter(Boolean).join(' · '))} · ${chat ? 'This look stays with this conversation.' : 'This look stays with the worker in this checkout.'}</p>
  <label>Name<input type="text" name="nickname" maxlength="${chat ? 32 : 20}" value="${esc(p.name)}" required></label>
  <label>Role<input type="text" name="role" maxlength="34" placeholder="${esc(p.role)}" value="${esc(current?.role || '')}"></label>
  ${outfitPicker(p, engine.castPortraits)}
  <small>If someone on this floor already uses that face, your character keeps the sweater and takes another look.</small>
  <div class="wardrobe-actions"><button type="reset" class="secondary">Restore default</button><button type="submit" class="primary">Save character</button></div></form>`,
  )
  const form = $('#worker')
  bindOutfit(form, engine.previewOutfit)
  form.onsubmit = form.onreset = (e) => {
    e.preventDefault()
    if (chat && (!driveAvailable() || conversationWorker(chats.person(p.id)) !== worker)) return modal.close()
    const cast = { ...config().cast }
    if (e.type === 'reset') delete cast[worker]
    else {
      const fields = new FormData(form)
      const name = fields.get('nickname').trim()
      if (!name) return form.elements.nickname.focus()
      cast[worker] = {
        name,
        role: fields.get('role').trim(),
        sprite: Number(fields.get('look')),
        ...(fields.get('knit') && { knit: fields.get('knit') }),
      }
    }
    const settings = { ...config(), cast }
    sessions = occupants(historyLog, { ...prefs, studio: settings }, sessions)
    modal.close()
    sync(settings)
  }
}

function workersAtDesks() {
  return Array.from(office.occupied.values()).filter((p) => !p.resident)
}
function changesFor(person, reviewFirst = false) {
  if (!person || !canInspectGit(person)) return
  showChanges({
    reviewFirst,
    sheet,
    person,
    practice,
    trees: worktrees,
    demo: !!project.simulation,
    workers: workersAtDesks(),
  })
}
function chooseChapter(hash) {
  if (!standup?.inside || !chapterFor(hash)) return
  window.history.replaceState(null, '', hash)
  modal.close()
  standup.rows = behindTheBuild(office, hash)
  standup.index = -1
  advance()
  $('#observations [data-act=chapters]')?.focus({ preventScroll: true })
}

function showSample(start, backToProject = false) {
  const index = pair.findIndex(Boolean)
  if (index < 0) return
  inspect(index)
  start({
    sheet,
    modal,
    root: $('#conversation'),
    profile: $('#profile'),
    name: labelAt(pair[index]),
    dismiss: backToProject ? () => source(true) : dismiss,
    motion: options.motion,
    focusBack: project.hosted
      ? undefined
      : () => ($('[data-act=practiceChat]') ?? $('#local'))?.focus({ preventScroll: true }),
  })
}

async function practiceChat() {
  const fromProject = local
  const available = () =>
    !project.hosted &&
    !resting &&
    !modal.open &&
    !selectedId &&
    !overview &&
    !standup &&
    !liveReplay &&
    local === fromProject &&
    (!local || (driveAvailable() && sessions.every((p) => p.resident) && !chats.count))
  if (!available()) return
  let sample
  try {
    sample = await import('./conversation-demo.js')
  } catch {
    if (available()) sheet('Practice chat', '<p>Could not load the example. Try again later.</p>')
    return
  }
  if (!available()) return
  if (fromProject) source(false)
  showSample(sample.demoConversation, fromProject)
}

function handleAction(id) {
  const seq = engine.sequence
  switch (id) {
    case 'building':
      toggleBuilding()
      break
    case 'dismiss':
      dismiss()
      break
    case 'changes':
      changesFor(locate(selectedId)?.p)
      break
    case 'openReply':
    case 'openDecision': {
      const tour = standup
      const current = tour?.rows[tour.index]
      const target = id === 'openDecision' ? current?.request : current?.reply
      if (!local || disconnected || !target || current.withdrawn || current.checking) break
      tour.paused = current.checking = true
      const stillHere = () =>
        standup === tour && tour.rows[tour.index] === current && !modal.open && !disconnected
      chats
        .visitMoment(target, stillHere)
        .catch(() => false)
        .then((opened) => {
          current.checking = false
          if (!opened && stillHere()) {
            current.withdrawn = true
            updatePanel()
          }
        })
      break
    }
    case 'reviewDesk': {
      const beat = followedPull.current?.beat
      const row = standup?.rows[standup.index]
      if (!beat || !row?.reviewBeat || beat.id !== row.id) return
      standup.paused = true
      changesFor({ worktree: beat.tree, worktreeLabel: row.worktreeLabel }, true)
      updatePanel()
      break
    }
    case 'chapters':
      if (!standup?.inside) return
      standup.paused = true
      updatePanel()
      sheet('Behind the build', chapterShelf(standup.rows[0].chapter))
      $('#chapters').onclick = (e) => chooseChapter(e.target.closest('[data-chapter]')?.dataset.chapter)
      break
    case 'tryPortrait': {
      if (!standup?.inside) return
      const id = standup.rows[standup.index].personId
      resume()
      if (selectedId !== id) enter(id, true)
      $('#profile [data-act=portrait]')?.focus({ preventScroll: true })
      handleAction('portrait')
      break
    }
    case 'tryWindow':
    case 'tryShortcuts':
    case 'tryRecords':
    case 'tryLandscape':
      if (!standup?.inside) return
      resume()
      runCommand(
        { tryWindow: 'windowSeat', tryLandscape: 'light', tryRecords: 'records', tryShortcuts: 'guide' }[id],
      )
      break
    case 'worktreeOverview':
      if (standup?.inside) resume()
      if (canInspectGit({}))
        showWorktreeOverview({
          sheet,
          workers: workersAtDesks,
          trees: () => worktrees,
          changes: changesFor,
          manage: project.simulation ? undefined : () => handleAction('trees'),
          demo: !!project.simulation,
          visit(person) {
            modal.close()
            visitDesk(person.id, true)
          },
        })
      break
    case 'codexChats':
      if (local && desktop && !disconnected)
        showCodex({
          desktop,
          current: () => desktop,
          sheet,
          demo: !!project.simulation,
          poll,
          locate(id) {
            const spot = locate(id)
            if (spot)
              return { ...spot, portrait: engine.castPortraits[floor(spot.level).plan.looks[spot.index]] }
          },
        })
      break
    case 'boardNotes':
      showBoardNotes()
      break
    case 'deskNotes': {
      const m = locate(selectedId)
      const n = m && board.address(m.p, m.seat)
      if (local && n) {
        showUpdates(n === 1 ? 2 : 1, n)
        $('#text')?.focus()
      }
      break
    }
    case 'trees':
      worktreePicker({
        api,
        sheet,
        back: () => connect(),
        save: async () => {
          await polling
          await poll()
        },
      })
      break
    case 'connect':
      connect()
      break
    case 'morning':
      simulate(true)
      break
    case 'step':
      if (project.inside) tour(false, true)
      else simulate()
      break
    case 'briefing':
      briefing()
      break
    case 'journal':
      showJournal()
      break
    case 'portrait': {
      const spot = locate(selectedId)
      if (spot)
        portraitEditor({
          sheet,
          modal,
          look: floor(spot.level).plan.looks[spot.index],
          region: air.region,
          render: engine.portraitPng,
          desktop: !!window.gardenDesktop,
        })
      break
    }
    case 'worker':
      editWorker()
      break
    case 'nextFloor':
      changeFloor((level + 1) % floorCount())
      break
    case 'prevFloor':
      changeFloor((level + floorCount() - 1) % floorCount())
      break
    case 'follow': {
      const link = visibleLink()
      if (link) replayLink(link)
      break
    }
    case 'desks':
      assignDesks({
        sheet,
        floor,
        office: () => office,
        config,
        sessions: () => sessions,
        worktrees: () => worktrees,
        observedType,
        save: (settings) => {
          modal.close()
          sync(settings)
        },
      })
      break
    case 'updates':
      showUpdates()
      break
    case 'signals':
      showJournal()
      break
    case 'handoff': {
      const child = pair.find((p) => p?.parent && pair.some((q) => q?.id === p.parent))
      if (child)
        illustrate({
          kind: 'brief',
          from: child.parent,
          to: child.id,
          source: 'Host parent link',
          at: child.at,
        })
      break
    }
    case 'feed':
    case 'leave':
      resume()
      break
    case 'advance':
      advance()
      break
    case 'story':
      tour(true)
      break
    case 'restartTour':
      standup.index = -1
      advance()
      break
    case 'pauseTour':
      standup.paused = !standup.paused
      updatePanel()
      break
    case 'sourceMoment':
      showJournal('all', false, standup.rows[standup.index].ids)
      break
    case 'reviewMoment':
      markSeen(standup.rows[standup.index].ids)
      break
    case 'invite':
      if (driveAvailable()) chats.launch()
      break
    case 'acknowledgeChat':
      chats.acknowledge()
      updatePanel()
      break
    case 'conversations':
      if (driveAvailable()) chats.list()
      break
    case 'practiceChat':
      practiceChat()
      break
    case 'resumeConversation':
      profileOnly = undefined
      updatePanel()
      break
    case 'gather':
      tour(local && !chats.waiting().length && !!offerStory())
      break
    case 'play':
      if (t >= seq.duration && !liveReplay?.trip) t = 0
      playing = !playing
      break
    case 'replay':
      t = 0
      playing = true
      break
    case 'next':
      t = seq.chapters.find((n) => n > t + 0.02 && n <= seq.duration) ?? 0
      break
    case 'speed':
      speed = speed === 2 ? 0.5 : speed + 0.5
      break
    case 'quiet':
      quietView(!quiet)
      break
    case 'resident':
      if (standup) standup.paused = true
      iris.open(standup?.rows[standup.index])
      break
    case 'pocket':
      if (driveAvailable()) pocket.open()
      break
    case 'companion':
      modal.close()
      companion.set(true)
      break
    case 'tags':
      options.tags = !options.tags
      remember('tags')
      updatePanel()
      break
    case 'director': {
      const next = !director
      dismiss(false)
      direct(next)
      break
    }
    case 'in':
      direct(false)
      zoom(1.2)
      break
    case 'out':
      direct(false)
      zoom(1 / 1.2)
      break
    case 'reset':
      if (overview) {
        flight = null
        engine.building.reset()
      } else dismiss(false)
      break
    case 'clearActivity':
      if (!driveAvailable()) return
      sheet(
        'Clear local activity?',
        `<p>Remove activity, desk notes, review markers and daily trends for ${esc(project.name)}. This turns off trend collection. Linked projects and host sessions are unaffected.</p><div class="between">${secondary('close', 'Cancel')}<button class="primary" data-clear-history>Clear activity</button></div><small role="status"></small>`,
      )
      $('[data-clear-history]').onclick = async (event) => {
        if (!driveAvailable()) return
        const button = event.currentTarget
        button.disabled = true
        try {
          const result = await request('api/clear', { method: 'POST', headers: { 'X-Garden': 'clear' } })
          if (!result.ok || !(await result.json()).cleared) throw Error()
          invitations.reset()
          savedTour = null
          if (standup || liveReplay) resume()
          if (button.isConnected) modal.close()
          await polling
          await poll()
        } catch {
          if (button.isConnected)
            label('#contents [role=status]', 'Could not confirm removal. Check the local viewer.')
        }
      }
      break
    case 'close':
      modal.close()
      break
  }
  controls()
}
function pickTag(i) {
  const tag = $('#labels').children[i]
  return tag && !tag.hidden && tag.style.visibility !== 'hidden'
    ? tag
    : $('#people [data-person="' + i + '"]')
}
function buildingTag(hit) {
  const p = hit && floor(hit.level).people[hit.index]
  if (!p) return
  const matches = (selector) => Array.from($$(selector)).find((b) => b.dataset.peer === p.id && !b.hidden)
  return matches('#windows .label') || matches('#directory .directoryDesk')
}
function highlightWindows(input) {
  if (!overview && !windowLight) return
  windowLight =
    overview && input?.p ? { id: input.p.id, peers: new Set(input.links.map((q) => q.id)) } : undefined
  for (const button of $$('#directory [data-peer], #windows [data-peer]')) {
    button.classList.toggle('lit', button.dataset.peer === windowLight?.id)
    button.classList.toggle('linked', !!windowLight?.peers.has(button.dataset.peer))
  }
  invalidate()
}
function visitDesk(id, keyboard) {
  enter(id)
  if (flight) flight.keyboard = keyboard
  else if (keyboard) $('#profile [data-act=dismiss]')?.focus({ preventScroll: true })
}
function cycleTarget(action) {
  return nearbyDesk(office.floors, level, selectedId, action === 'prevDesk' ? -1 : 1)
}
function commandAvailable(action) {
  if (action === 'invite' || action === 'conversations')
    return driveAvailable() && !standup && !liveReplay && !$('#conversation .cv-confirm')
  if (action === 'mute') return sound.enabled
  if (action === 'attention') return !!(local && !disconnected && story?.needs.length)
  if (['guide', 'quiet', 'light', 'records', 'companion'].includes(action)) return true
  if (standup) {
    if (action === 'pauseTour')
      return options.motion && (!standup.inside || standup.index + 1 < standup.rows.length)
    return captionTarget(standup, action) !== undefined
  }
  if (liveReplay || flight) return false
  if (action === 'board') return !overview && !quiet && !disconnected
  if (action === 'windowSeat') return !overview && !selectedId
  if (action === 'nextDesk' || action === 'prevDesk') return !!cycleTarget(action)
  if (action === 'worktreeOverview') return canInspectGit({})
  if (action === 'signals') return local
  if (action === 'gather') return !disconnected && !$('#gather').disabled
  if (action === 'prevFloor' || action === 'nextFloor') return !overview && floorCount() > 1
  return ['building', 'find', 'reset'].includes(action)
}
function runCommand(action) {
  if (!commandAvailable(action)) return
  invalidate()
  if (action === 'guide') {
    const mac = (window.gardenDesktop?.platform ?? navigator.platform).toLowerCase().match(/mac|darwin/)
    sheet(
      'Keyboard shortcuts',
      shortcutGuide({
        mac: !!mac,
        tour: standup,
        desktop: !!window.gardenDesktop?.setCompanion,
        conversations: supportsInvitations(),
        keys: options.keys,
        available: commandAvailable,
      }),
    )
    bindShortcuts($('#shortcuts'))
    return
  }
  const target = captionTarget(standup, action)
  if (action === 'invite') return chats.launch({ from: chats.person(selectedId) })
  if (action === 'conversations') return chats.list(chats.person(selectedId))
  if (target !== undefined) {
    standup.index = target - 1
    return advance(true)
  }
  if (action === 'pauseTour') return handleAction(action)
  if (action === 'nextDesk' || action === 'prevDesk') return visitRequest(cycleTarget(action))
  if (action === 'gather') quietView(false, false)
  if (action === 'attention') return visitRequest(waitingDesk(story.needs, selectedId))
  if (action === 'board')
    return planningBoard({
      sheet,
      office,
      local,
      hosted: project.hosted,
      git: canInspectGit({}),
      trees: () => worktrees,
      controls: invitations,
      team: chats.team,
      available: driveAvailable(),
      layout,
    })
  if (action === 'lift') return floorMenu()
  if (action === 'light') return light()
  if (action === 'mute') return sound.mute()
  if (action === 'records') return sound.open()
  if (action === 'windowSeat') {
    const enter = !byWindow
    direct(false)
    if (enter) windowView(true)
    canvas.focus({ preventScroll: true })
    return
  }
  if (action === 'find') {
    quietView(false, false)
    if (!overview) {
      beforeFind = {
        selectedId,
        level,
        roomKey,
        view: engine.saveView(),
        origin: visitOrigin ?? bookmarkRoom(),
      }
      toggleBuilding()
    }
    return directory.find()
  }
  handleAction(action)
  if (!modal.open && !['quiet', 'companion', 'gather'].includes(action)) canvas.focus({ preventScroll: true })
}
function keyHints() {
  if (byWindow) windowView(true)
  $('#shortcut-hint kbd').hidden = !options.keys
  $('#quiet').title = options.keys ? 'Quiet view (Z)' : 'Quiet view'
  $('#quiet').setAttribute('aria-keyshortcuts', options.keys ? 'z' : '')
  $('#quiet-exit').setAttribute('aria-keyshortcuts', options.keys ? 'Escape z' : 'Escape')
  if ($('#shortcuts')) $('#shortcuts').dataset.enabled = String(options.keys)
}
function bind() {
  window.addEventListener('pagehide', () => {
    followedPull.clear()
    invitations.reset()
  })
  followedPull.subscribe((watch) => {
    // Discard a withdrawn PR update even if a live request interrupted
    // playback. A temporary pause or an in-flight check is not a withdrawal.
    if (!watch || watch.mode === 'stopped' || watch.mode === 'following') {
      for (const tour of new Set([savedTour, standup])) {
        if (!tour?.story) continue
        const last = tour.rows.at(-1)
        if (!last?.reviewBeat || last.id === watch?.beat?.id) continue
        tour.rows.pop()
        if (tour.index < tour.rows.length) continue
        for (const row of tour.rows) presented.add(row.id)
        if (savedTour === tour) savedTour = null
        if (standup === tour) resume()
      }
    }
    if (local && loaded && !disconnected) updatePanel()
  })
  keyHints()
  const hint = roomHints(canvas)
  peek = bindPeek({
    highlight: highlightWindows,
    pick(x, y) {
      const rect = canvas.getBoundingClientRect()
      const left = x - rect.left,
        top = y - rect.top
      const hit = controller().pick(left, top)
      const action = roomAction(hit)
      const title =
        action === 'windowSeat' && byWindow
          ? 'Return to the room'
          : action === 'gather' && $('#gather').textContent
      hint(action, left, top, quiet || modal.open, title)
      if (!hit || action || quiet || standup || liveReplay?.trip || flight || modal.open || selectedId) return
      if (overview) return buildingTag(hit)
      if (pair[hit.index]) return pickTag(hit.index)
    },
    resolve(button) {
      // A same-floor illustration can start just before a desk hover.
      // Keep its occupants inspectable. A lift has a temporary guest.
      if (quiet || standup || liveReplay?.trip || flight) return
      const m = locate(button.dataset.peer || pair[+button.dataset.person]?.id)
      if (!m || m.p.id === selectedId) return
      const zone = floor(m.level).plan.zones[m.index]
      return {
        ...m,
        office,
        local,
        disconnected,
        zone,
        links: peekLinks(relatedDesks({ p: m.p, office, zone, local, disconnected }), office, overview),
        stage: local && story?.stages.get(m.p.id),
        metrics: local && usageFor(m.p),
        portrait: engine.castPortraits[floor(m.level).plan.looks[m.index]],
      }
    },
    open: visitRequest,
  })
  // On a phone the summary may be on the bottom edge. Reveal the first
  // helpers on a deliberate expansion, never on a live refresh.
  $('#profile').addEventListener('click', (event) => {
    const summary = event.target.closest('.family summary')
    if (!summary) return
    const details = summary.parentElement
    requestAnimationFrame(() => {
      if (!details.isConnected || !details.open) return
      const rows = details.querySelectorAll('button')
      rows[Math.min(1, rows.length - 1)]?.scrollIntoView({ block: 'nearest' })
    })
  })
  document.addEventListener('click', (e) => {
    if ((options.requests || options.stops) && !project.simulation) chimes.unlock()
    const button = e.target.closest('button')
    if (!button || button.closest('#conversation, .chat-setup')) return
    invalidate()
    // The attention button can change its action while a visit redraws the panel.
    const data = { ...button.dataset }
    if (data.followup) return chooseChapter(data.followup)
    if (data.command) {
      if (modal.open && data.command !== 'guide') modal.close()
      runCommand(data.command)
      return
    }
    if (button.id === 'quiet-need') {
      quietView(false, false)
      if (!data.visit && local && !disconnected && !selectedId) briefing()
    }
    if (button.id === 'levels') floorMenu()
    if (data.level !== undefined) changeFloor(+data.level)
    if (button.id === 'edit') layout()
    if (data.decision) {
      if (standup) standup.paused = true
      return answerDecision(data.decision, {
        notes: () => updates,
        canWrite: (u) => local && !project.hosted && !disconnected && writableBoard(u),
        sheet,
        request,
        refresh: async () => {
          await polling
          await poll()
          updatePanel()
        },
      })
    }
    if (data.reply) {
      showUpdates(+data.from, +data.reply)
      $('#kind').value = 'reply'
      $('#text').focus()
    }
    if (button.id === 'light') light()
    if (button.id === 'listen') sound.toggle()
    if (button.id === 'more') more()
    if (button.id === 'local' || button.id === 'example') source(button.id === 'local')
    if (data.person) inspect(+data.person)
    if (data.peer) visitDesk(data.peer, !e.detail)
    if (data.helperLog && local && !disconnected) {
      const ids = helperEvidence(historyLog, locate(selectedId)?.p, data.helperLog)
      if (ids.length) showJournal('all', false, ids)
    }
    if (data.view) showJournal(data.view, false, sourceIds)
    if (data.mark) markSeen(shownEvidence)
    if (data.chat && local && project.codex) {
      if (!disconnected && desktop?.threads?.some((t) => chatKey(t) === data.chat))
        prepareChat(data.chat, sheet, button)
      else
        sheet(
          'Return to Codex',
          '<section class="codex-target" role="status">This chat is no longer listed. Refresh Codex chats or check the original conversation.</section>',
        )
    }
    if (data.return) returnHost(data.return)
    if (data.visit) {
      modal.close()
      visitRequest(data.visit, !e.detail)
    }
    if (data.clip === 'lift') exampleTrip()
    else if (data.clip) changeStory(data.clip, true)
    if (data.act) handleAction(data.act)
    const field = ['region', 'sky', 'setting', 'season', 'minute'].find((key) => data[key] !== undefined)
    if (field) {
      options[field] = field === 'minute' ? clockPresets[data.minute] : data[field]
      environment()
      remember(field)
    }
  })
  modal.addEventListener('click', (e) => {
    if (sound.active && e.target === modal) return modal.close()
    const rect = modal.getBoundingClientRect()
    if (
      e.target === modal &&
      (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
    )
      modal.close()
  })
  reducedMotion.addEventListener('change', applyMotion)
  window.addEventListener('garden-material-change', () => syncDisplayControls(reducedMotion.matches))
  modal.addEventListener('change', ({ target: a }) => {
    // The sky follows the slider continuously. Commit once per gesture.
    if (a.id === 'hour') remember('minute')
  })
  modal.addEventListener('input', ({ target: a }) => {
    if (a.type === 'range' && !a.closest('#windowSound')) {
      a.nextElementSibling.textContent = display(a.id, a.valueAsNumber)
      if (a.id === 'hour') {
        options.minute = a.valueAsNumber
        environment()
      }
    }
    if (['daily', 'quietStart', 'quietEnd'].includes(a.id)) {
      options[a.id] = a.value
      remember(a.id)
    }
    if (a.id === 'edges') window.gardenDesktop?.setGlass(a.checked)
    if (a.id === 'motion') {
      preferredMotion = a.checked
      applyMotion()
      remember('motion')
      return
    }
    if (a.type === 'checkbox' && Object.hasOwn(defaults, a.id)) {
      options[a.id] = a.checked
      if (a.id === 'keys') keyHints()
      if (a.checked && ['requests', 'stops'].includes(a.id)) chimes.unlock()
      remember(a.id)
      updatePanel()
    }
  })
  modal.addEventListener('close', () => {
    invalidate()
    pump()
  })
  $('#timeline').oninput = (e) => {
    t = (e.target.valueAsNumber * engine.sequence.duration) / 1000
    playing = false
    controls()
    invalidate()
  }
  function roomAction(hit) {
    const action =
      hit?.action ??
      (driveAvailable() && Number.isInteger(hit?.index) && !pair[hit.index] ? 'invite' : undefined)
    if (!action || overview || flight || (modal.open && !decorEditor.active)) return
    if (action === 'pet') return options.motion ? action : undefined
    if (decorEditor.active) return
    if (action === 'records' || action === 'light') return action
    if (action === 'board') return commandAvailable(action) ? action : undefined
    if (action === 'windowSeat') return commandAvailable(action) ? action : undefined
    if (['food', 'water', 'marmalade'].includes(action))
      return options.motion && !standup && !liveReplay && !selectedId ? action : undefined
    if (selectedId || standup || liveReplay || quiet) return
    if (action === 'coffee' && (local || !options.motion || !pair[0])) return
    if (action === 'gather' && !commandAvailable(action)) return
    return action
  }
  function useObject(action) {
    if (action === 'pet') {
      if (engine.pet(performance.now() / 1000, !options.motion)) invalidate()
    } else if (['food', 'water', 'marmalade'].includes(action)) {
      if (local) {
        if (engine.inviteCat(elapsed, action === 'food')) invalidate()
      } else {
        changeStory('marmalade')
        engine.sequence.snack = action === 'food'
      }
    } else if (action === 'layout') layout()
    else if (action === 'coffee') changeStory('coffee')
    else runCommand(action)
  }
  const pointers = new Map()
  let moved = false
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    moved = pointers.size > 1
  }
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const q = [e.clientX, e.clientY]
    if (!moved && dist(p, q) < 3) return
    if (!decorEditor.active) direct(false)
    moved = true
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((v) => v !== p)
      zoom(Math.max(1, dist(q, other)) / Math.max(1, dist(p, other)))
    } else (e.shiftKey ? controller().pan : controller().orbit)(q[0] - p[0], q[1] - p[1])
    pointers.set(e.pointerId, q)
    invalidate()
  }
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (moved || e.button !== 0) return
    const r = canvas.getBoundingClientRect()
    const x = e.clientX - r.left,
      y = e.clientY - r.top
    const hit = controller().pick(x, y)
    const action = roomAction(hit)
    if (action === 'invite') return inviteAt(hit.index)
    if (action) return useObject(action)
    if (decorEditor.active) return
    if (overview) {
      if (hit) {
        const p = floor(hit.level).people[hit.index]
        if (p) {
          if (e.pointerType === 'touch' && peek.tap(buildingTag(hit))) return
          enter(p.id)
        } else changeFloor(hit.level)
      }
    } else {
      const i = pair[hit?.index] ? hit.index : -1
      if (e.pointerType === 'touch' && peek.tap(pickTag(i))) return
      inspect(i)
    }
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!decorEditor.active) direct(false)
      zoom(Math.exp(-e.deltaY * 0.0014))
      invalidate()
    },
    { passive: false },
  )
  document.addEventListener('keydown', (e) => {
    if (modal.open || e.defaultPrevented || e.isComposing) return
    if (byWindow && e.key === 'Escape') {
      e.preventDefault()
      return direct(false)
    }
    if (quiet && e.key === 'Escape') {
      e.preventDefault()
      quietView(false)
      return
    }
    const command = findDeskShortcut(e)
      ? 'find'
      : conversationShortcut(e) || (options.keys && shortcut(e, standup))
    if (command && commandAvailable(command)) {
      if (
        command === 'find' &&
        (e.target.isContentEditable || e.target.matches?.('input:not(#directory input),textarea,select'))
      )
        return
      e.preventDefault()
      runCommand(command)
      return
    }
    if (e.key === 'Escape') {
      if (standup) resume()
      else if (overview) {
        toggleBuilding()
        if (!selectedId) $('#building').focus({ preventScroll: true })
      } else dismiss()
    }
  })
  canvas.addEventListener('keydown', (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      (modal.open && !decorEditor.active)
    )
      return
    if (byWindow && options.motion && options.keys && !e.repeat && !e.shiftKey && e.key === 'Enter') {
      e.preventDefault()
      useObject('water')
      return
    }
    const angles = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }
    if (Object.hasOwn(angles, e.key)) controller().orbit(...angles[e.key])
    else if (['=', '+', '-'].includes(e.key)) zoom(e.key === '-' ? 1 / 1.2 : 1.2)
    else return
    if (!decorEditor.active) direct(false)
    e.preventDefault()
    invalidate()
  })
  if (!project.simulation)
    watchAbsence(
      storeKey + ':away',
      () => local,
      (visit, switched) => {
        if (visit.awaySince || !switched) {
          arrival = visit
          presented.clear()
        }
        if (local)
          poll().then(() => {
            if (local) updatePanel()
          })
      },
    )
}
async function start() {
  $$('[data-i]').forEach((b) => (b.innerHTML = icon(b.dataset.i)))
  const [mod, p, config] = await Promise.all([import('./scene.js'), api('project'), api('preferences')])
  project = p
  if (project.hosted) {
    Object.assign(defaults, { season: 'Spring', minute: 940, sky: 'partly' })
    $('header').insertAdjacentHTML(
      'beforeend',
      '<a class="repo" href="https://github.com/jbarnell1/garden-office">GitHub ' +
        icon('arrow-up-right', 14) +
        '</a>',
    )
  }
  prefs = config
  storeKey = 'atelier:' + project.id
  try {
    saved = JSON.parse(localStorage.getItem(storeKey)) || {}
  } catch {}
  options = { ...defaults, ...displayPrefs(saved), ...displayPrefs(config.display), example: saved.example }
  if (project.hosted && location.hash === '#iris')
    irisSample = (await import('./release-example.js')).exampleWatch()
  const portraitVisit = project.hosted && location.hash === '#portrait'
  const catVisit = project.hosted && location.hash === '#marmalade'
  const recordVisit = project.hosted && recordLink(location.hash)
  // Named records open on their matching postcard. The plain #listen
  // shortcut keeps the visitor's own room, as does changing a sleeve.
  const card =
    project.hosted &&
    (readPostcard(location.hash) || postcards.find(({ light }) => light.region === recordVisit))
  if (project.hosted) {
    window.addEventListener('hashchange', () => {
      if (
        postcardView ||
        recordVisit ||
        project.inside ||
        chapterFor(location.hash) ||
        readPostcard(location.hash) ||
        recordLink(location.hash) ||
        ['#campus', '#iris', '#portrait', '#marmalade', '#conversation'].includes(location.hash)
      )
        location.reload()
    })
  }
  // Only the hosted example accepts links. Preserve personal preferences,
  // including motion and audio, and never overwrite a saved layout on load.
  if (card) {
    postcardView = true
    Object.assign(options, { decor: {} }, card.light, { example: card.plan, setting: 'hillside' })
  }
  if (irisSample || portraitVisit || catVisit || (project.hosted && request.demoConversation)) {
    postcardView = true
    Object.assign(options, { example: {}, region: 'cascadia', setting: 'hillside' })
  }
  if (project.morning) Object.assign(options, { minute: 515, sky: 'partly', region: 'cascadia' })
  if (project.hosted && project.morning && location.hash === '#firstday')
    practice = firstDay($('#first-day'), updatePanel)
  preferredMotion = options.motion
  options.motion = motionEnabled(preferredMotion, reducedMotion.matches)
  engine = mod.createStudio(canvas)
  engine.setDecor(options.decor)
  decorEditor = furnishingEditor({ modal, canvas, engine, refresh: () => invalidate() })
  if (!card && saved.rain === true && !saved.sky && !config.display?.sky) options.sky = 'rain'
  refreshClimate()
  const beforeSwitch = () => saveQueue
  campus = campusView({
    project,
    desktop: window.gardenDesktop,
    sheet,
    canvas,
    engine,
    beforeSwitch,
    refresh: () => invalidate(),
    motion: () => options.motion,
    live: () =>
      local &&
      !disconnected &&
      story && {
        at: Date.now(),
        waiting: story.needs.length,
        working: sessions.filter(
          (p) => !p.resident && !['waiting', 'stale', 'end', 'idle', 'error'].includes(p.type),
        ).length,
      },
  })
  bindProjects({ project, sheet, title: $('#projectTitle'), beforeSwitch, showCampus: campus.open })
  source(project.explicit)
  environment()
  bind()
  window.gardenDesktop?.onResting?.(setResting)
  companion.bind(window, document.documentElement)
  invalidate = watchCanvas(canvas, draw)
  $('#loading').hidden = true
  if (project.hosted && location.hash === '#campus') campus.open()
  if (recordVisit) sound.open(recordVisit)
  if (catVisit) changeStory('marmalade')
  if (project.hosted && request.demoConversation) showSample(request.demoConversation)
  if (irisSample) {
    playing = false
    const index = pair.findIndex((p) => p?.name === 'Iris')
    if (index >= 0) inspect(index)
  }
  if (portraitVisit) {
    inspect(0)
    $('#profile [data-act=portrait]')?.focus({ preventScroll: true })
    handleAction('portrait')
  }
  poll().then(() => {
    if (project.hosted && project.inside && local && !modal.open && !selectedId) tour(false, true)
  })
  setInterval(environment, 30000)
  setInterval(() => {
    const now = new Date()
    if (
      overview ||
      selectedId ||
      byWindow ||
      peek?.active ||
      quiet ||
      !standupDue(options, now) ||
      chatVisit ||
      invitedVisit ||
      flight ||
      disconnected ||
      decorEditor.active ||
      canvas.matches(':active') ||
      modal.open ||
      document.hidden ||
      resting ||
      standup ||
      liveReplay ||
      $('#gather').disabled ||
      (local && offerStory()) ||
      (local && sessions.some((p) => p.type === 'waiting'))
    )
      return
    options.lastTour = localDay(now)
    remember('lastTour')
    tour()
  }, 5000)
  setInterval(() => {
    if (resting || document.hidden) return
    bubbles()
    pump()
  }, 500)
}
start().catch((error) => {
  console.error(error)
  $('#loading').textContent = project?.hosted
    ? 'This office needs WebGL 2. Enable hardware acceleration or try another browser.'
    : 'Unable to open the office. Check WebGL 2 and your local server.'
})
