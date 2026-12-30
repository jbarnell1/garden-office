import { bindWorkspace } from './workspace.js'
import { bindDocuments, showDocument } from './document-window.js'
import { cloudVisits, kiteTitle } from './cloud-visits.js'
import { roomHints } from './room-hints.js'
import { officeCat } from './contracts-cat.js'
import { skinTone } from './skin-tones.js'
import { walkPrefs } from './contracts-walk.js'
import { recordLink } from './record-session.js'
import { soundPanel } from './sound-panel.js'
import { frameRate, watchCanvas } from './frame-clock.js'
import { nameTags } from './nametags.js'
import { observedAction, observedKind } from './ambient-action.js'
import { displayControls, syncDisplayControls } from './display-controls.js'
import { standupDue } from './standup-schedule.js'
import { displayPrefs, localDay, motionEnabled } from './display.js'
import { outfitPicker, bindOutfit } from './outfit-picker.js'
import { changeCostume } from './example-cast.js'
import { portraitEditor } from './portrait-editor.js'
import { dressedLook, faceOf, outfit } from './wardrobe.js'
import { bindProjects, readerShortcut } from './projects.js'
import { campusView } from './campus-view.js'
import { demoLooks } from './campus.js'
import { officeLook, plainLight, wearRoom } from './look.js'
import { viewPicker } from './view-picker.js'
import { firstDay } from './first-day.js'
import { furnishingEditor } from './decor-editor.js'
import { behindTheBuild, chapterFor, chapterShelf } from './inside.js'
import { floorCards } from './miniature.js'
import { liftPanel } from './lift-panel.js'
import { tableNote } from './table-note.js'
import { modelNote, modelOffer } from './model-note.js'
import { goesHome, markHandled, sendHome, unansweredAt } from './settle.js'
import { contact } from './contact.js'
import { doorNote } from './door-note.js'
import { deskMarks, floorNews, markLabel } from './desk-marks.js'
import { createDirectory, findDeskShortcut } from './directory.js'
import { planningBoard } from './planning-board.js'
import { deskControls } from './drive.js'
import { conversationRequest, deskChat } from './desk-chat.js'
import { peoplePractice } from './people-practice.js'
import { headquartersVisit } from './hq-visit.js'
import { headquartersOnFoot } from './hq-walk.js'
import { receptionGuest } from './reception-guest.js'
import { headquartersDesk } from './headquarters.js'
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
import { briefMarkup, releaseBrief } from './release-brief.js'
import { projectSignals } from './release-fit.js'
import { releaseOffice } from './release-office.js'
import { pocketDesk } from './pocket-desk.js'
import { pocketCounts } from './pocket-link.js'
import { terraceVisit } from './terrace-visit.js'
import { seatTitle } from './terrace-seat.js'
import { finished, onTerrace, terraceTalks } from './terrace-talks.js'
import { postcards, readPostcard } from './postcards.js'
import { assignDesks } from './desk-assignments.js'
import { showChanges } from './changes.js'
import { showWorktreeOverview } from './worktree-overview.js'
import { followedPull, pullCue, refreshPullWatch } from './pull.js'
import { addReviewBeat } from './review-beat.js'
import { chatKey } from './codex-link.js'
import { codexLabel, codexThread, showCodex, prepareChat, refreshCodex } from './codex.js'
import { request } from './api.js'
import { journal } from './journal.js'
import { conversationWorker, dress, roster } from './roster.js'
import { validProvider } from './contracts-conversation.js'
import { projectWorker } from './contracts-presence.js'
import { noteList, answerDecision } from './desk-notes.js'
import { boardSeats } from './board.js'
import { connectionHint } from './hook-check.js'
import { openConnections } from './connections.js'
import { openLayout } from './layout-editor.js'

import { landscapeController } from './landscape-controller.js'
import { profile, profileFacts, relatedDesks } from './profile.js'
import { buildOffice, transitions, recap, combine, exchange, validLink } from './work.js'
import { isActive, rideSeconds, zoneNames } from './architect.js'
import { arrivalGuide } from './arrival-guide.js'
import { homeTools } from './home-tools.js'
import { receptionActions } from './office-reception.js'
import { esc, icon, secondary, display } from './studio-ui.js'
import { helperEvidence } from './helpers.js'
import { crewCount, crewRequest, gatherCrews, isSubagent } from './crew.js'
import { bindPeek, peekLinks, usageText } from './peek.js'
import { returnWindow, watchAbsence } from './arrival.js'
import { historyPanel } from './history-search.js'
import { createChimes, chimeFor } from './chimes.js'
import { returnStory } from './return-story.js'
import { sameDecision, sameRecovery, sameReply } from './contracts-turn.js'
import { liveStandup } from './standup.js'
import { standupController, renderStandup } from './standup-controller.js'
import { attentionRail, showBriefing } from './briefing.js'
import { byFolder, officeRound, quietFolders, roundMarkup } from './folder-round.js'
import { worktreePicker } from './worktree-picker.js'
import { activity, hosts, pressing } from './core.js'
import { arrive as arriveView } from './zoom-navigation.js'
import { cameraController } from './camera-controller.js'
import { walkMode } from './walk.js'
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
  terrace: ['Terrace break', 'A few minutes outside', 'leaf'],
  porch: ['Terrace review', 'Look over a change outside', 'sun'],
  patio: ['Terrace chat', 'Catch up outside', 'messages-square'],
  get marmalade() {
    return [officeCat(options.cat).name, 'A snack and a window seat', 'heart']
  },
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
  terrace: 'Out on the terrace',
  porch: 'Reviewing outside',
  patio: 'Talking outside',
  brief: 'Briefing',
  deliver: 'Handing over',
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let preferredMotion = true
const defaults = {
  ...plainLight,
  tags: true,
  keys: true,
  requests: false,
  stops: false,
  quietStart: '18:00',
  quietEnd: '08:00',
  weather: true,
  loop: true,
  illustrate: true,
  weekdays: false,
  deferStandup: false,
  motion: true,
}
const modal = $('#sheet'),
  canvas = $('#scene')
let engine,
  landscape,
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
  camera
// Setup may select a view before the scene and its first frame are ready.
let invalidate = () => {}
let voice
window.addEventListener('garden-voice', ({ detail }) => {
  voice = detail
  invalidate()
})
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
  minutes: () => landscape.minutes(),
  sheet,
  canvas,
  invalidate: () => invalidate(),
  keys: () => options.keys,
})
const playback = standupController({
  motion: () => options.motion,
  level: () => level,
  locate,
  present: presentMoment,
  finish: resume,
  refresh: updatePanel,
})
let arrival = returnWindow(),
  shownEvidence = []
let peek,
  story,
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
let windowLight, beforeFind, visitOrigin, campus, hq, hqFoot, practice, decorEditor, views, shelf, walk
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
  playback.remember()
  if (playback.current || liveReplay) {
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
  // On foot, closing a conversation leaves you standing where you are.
  const prior = restore && !walk?.active && selectedId && visitOrigin
  visitOrigin = undefined
  selectedId = null
  label('#returnStatus', '')
  camera.follow(-1)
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
  if (playback.current || liveReplay) {
    camera.follow(index === camera.person ? -1 : index)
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
  camera.follow(index)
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
  playback.discard()
  liveReplay = null
  overview = true
  engine.building.reset()
  camera.follow(-1)
  sync()
  $('aside').scrollTop = 0
}
function canInspectGit(p) {
  return (
    projectWorker(p) &&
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
  const brief = sample ? { example: true, watch: irisSample } : input.p.resident && iris.brief(input.p.id, panel)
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
  const resume = panel.querySelector('[data-continue-here]')
  if (resume) resume.onclick = () => {
    if (selectedId !== input.p.id || !driveAvailable() || modal.open) return
    chats.continueHere(input.p, input.seat, input.codexSession, invitations.client)
  }
  const settle = panel.querySelector('[data-settle]')
  if (settle) settle.onclick = () => settleDesk(input.p, settle)
  const home = panel.querySelector('[data-send-home]')
  if (home) home.onclick = () => sayGoodbye(input.p, home)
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
async function settleDesk(p, button) {
  const ids = unansweredAt(p, sessions, historyLog)
  if (button.disabled || disconnected || !ids.length) return
  button.disabled = true
  try {
    const settled = await markHandled(ids)
    await polling
    await poll()
    if (selectedId === p.id) dismiss()
    label('#returnStatus', settled ? `Marked as handled. ${p.name}’s next request will light up again.` : 'That request has already changed.')
  } catch {
    button.disabled = false
    label('#returnStatus', 'Could not turn off the light. Try again.')
  }
}
async function sayGoodbye(p, button) {
  if (button.disabled || disconnected) return
  button.disabled = true
  try {
    const gone = await sendHome(p.id)
    await polling
    await poll()
    if (gone && selectedId === p.id) dismiss()
    else button.disabled = false
    label('#returnStatus', gone ? `${p.name} went home. They return if that session does something new.` : `${p.name} is working again.`)
  } catch {
    button.disabled = false
    label('#returnStatus', 'Could not free this desk. Try again.')
  }
}
function showContext() {
  const selected = locate(selectedId)
  newModels.hush(!!(selected || overview || playback.current || liveReplay || quiet || !driveAvailable()))
  if (introduction) {
    const empty = !chats.count && sessions.every(p=>p.resident)
    introduction.show(empty, atDoor())
    if (selected || overview || playback.current || liveReplay || quiet) $('#arrival-invite').hidden = true
  }
  const ownChat =
    driveAvailable() &&
    selected?.p.presence?.kind === 'conversation' &&
    selected.p.presence.visit === chats.person(selectedId)?.id
  if (ownChat && profileOnly !== selectedId && !playback.current && !overview && !liveReplay && !quiet)
    chats.select(selectedId)
  else chats.hide()
  const panel = $('#profile')
  panel.hidden = !selected
  $('#people').hidden = !!selected || overview || !!playback.current
  $('#labels').hidden = overview || !!hqFoot?.active
  $('#windows').hidden = $('#directory').hidden = !overview
  views.refresh(office.floors, level, overview)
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
      canContinue: driveAvailable() && p.presence?.kind === 'observed' && !p.parent &&
        validProvider(p.host) && !chats.person(p.id) && !playback.current && !liveReplay,
      owned: driveAvailable() && invitations.client.get(p.id),
      codexSession: local && project.codex && chatKey(codexThread(desktop, p)),
      returnGrant: returnable.get(p.history?.at(-1)?.session),
      stage: local && story?.stages.get(p.id),
      settles: local && unansweredAt(p, sessions, historyLog).length > 0,
      goesHome: local && !project.hosted && !project.simulation && goesHome(p, historyLog),
      writable: !project.hosted && writableBoard(p),
      board,
      usage: !disconnected && local && usageText(usageFor(p), Date.now()),
    })
    if (home?.terminal?.available && !p.parent && !panel.querySelector('[data-act=terminalHere]'))
      panel.insertAdjacentHTML('beforeend', secondary('terminalHere', 'Terminal at this desk', 'code-2'))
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
  for (const arrow of $$('.floorControls [data-act$="Floor"]')) arrow.hidden = overview || floorCount() === 1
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
  if (!modal.open && options.motion) {
    elapsed += dt
    terraceTime += dt
  }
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
    minutes: landscape.minutes(),
    time: elapsed,
    ...terrace.frame(terraceTime, options.region),
    terraceTime,
    weather: options.weather,
    air: landscape.atmosphere(elapsed),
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
// The desktop app opens on real work. Until a folder is chosen, that is an
// empty office with the question at its door.
const worksHere = () =>
  !project.hosted && !project.simulation && (project.explicit || !!window.gardenDesktop?.chooseProject)
const atDoor = () => local && worksHere() && !project.explicit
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
    if (playback.current || liveReplay) resume()
    if (selectedId !== id || overview) visitDesk(id)
  },
  discuss: (...args) => chats.discussRelease(...args),
  conversations: () => chats.discussion,
  signals: source => projectSignals(source, historyLog, worktrees),
  plan: (brief) => chats.team.draft(brief),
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
// Sessions working in the cloud. A kite in the garden stands for them.
const clouds = cloudVisits({
  sheet,
  modal,
  bring: () => chats.bring(),
  changed: () => loaded && updatePanel(),
  async call(body) {
    const response = await request('api/cloud', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Garden': 'cloud' },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw Error()
    return response.json()
  },
})
const newModels = modelNote({
  root: $('#model-note'),
  nameOf: (row) => chats.nameOf(row),
  move: (row) => chats.moveModel(row),
  seen: (id) => chats.seenModel(id),
})
const chats = deskChat({
  modelNews: (news, rows) => newModels.update(modelOffer(news, rows)),
  cloud: () => clouds.open(),
  experiments: () => iris.experiments(),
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
    workers: sessions.filter(projectWorker),
    git: project.git,
    cast: config().cast,
    occupied: office.occupied,
    capacity: office.capacity,
    levels: floorCount(),
  }),
  openFolder: () => introduction?.open(),
  desksChanged() {
    if (driveAvailable() && loaded && !playback.current && !liveReplay) sync()
  },
  changed() {
    if (!driveAvailable() || !loaded) return
    hq?.refreshVisitor()
    if (polling) polling.then(poll)
    else poll()
  },
  focus(id) {
    // The office poll can finish before the new provider row arrives.
    chatVisit = { id, until: Date.now() + 30000 }
    invitedVisit = profileOnly = undefined
    pending = []
    playback.remember()
    if (playback.current || liveReplay) resume()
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
    home?.mark(rows)
    const resident = iris.person()
    if (resident) rows.push(resident)
  }
  return gatherCrews(rows, project.simulation ? events.at(-1)?.at : undefined)
}
// Say what the room already shows, once. The desks themselves do the rest.
function deskNote(empty) {
  if (!driveAvailable() || !loaded) return ''
  const names = [...chats.desks.away().values()].map(chats.nameOf)
  if (names.length) {
    const shown = names.length > 3 ? [...names.slice(0, 2), names.length - 2 + ' others'] : names
    return new Intl.ListFormat('en').format(shown) + (names.length === 1 ? ' is' : ' are') + ' away. Visit their ' + (names.length === 1 ? 'desk' : 'desks') + ' to welcome them back.'
  }
  if (empty) return 'Every desk is free. Rest on one to bring someone in.'
  // Work from several folders is worth one line, and a way to see all of it.
  const busy = workRound().filter((f) => f.here.length).map((f) => f.title)
  return busy.length && chats.desks.folders().length > 1
    ? 'People are in from ' + new Intl.ListFormat('en').format(busy) + '.'
    : ''
}
// Empty desks on this floor, with whoever is away from them. Only a real
// office offers a desk, only once it knows who is already here, and never in
// the middle of a visit or a standup.
function openDesks() {
  if (!((driveAvailable() && loaded) || atDoor()) || selectedId || overview || playback.current || liveReplay || quiet || flight)
    return []
  const away = chats.desks.away()
  return pair.map((p, i) => {
    if (p) return
    const number = floor().base + i + 1
    const card = away.get(number)
    return { id: card?.id ?? 'desk-' + number, name: card && chats.nameOf(card), number, door: atDoor() }
  })
}
const claude = claudeWatch(() => {
  if (loaded && local && !playback.current && !liveReplay) updatePanel()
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
  // Nobody carries a notebook out into the rain. A clip already under way
  // keeps its place in the list until it finishes.
  const dry = dryOutside()
  if (!local) for (const key of pair.filter(Boolean).length > 1 ? ['terrace', 'porch'] : ['terrace'])
    if (dry || kind === key) keys.push(key)
  if (!local && floorCount() > 1) keys.push('lift')
  if (!local) keys.push('marmalade')
  return Object.fromEntries(keys.map((key) => [key, actions[key]]))
}
// The lift and the table carry their own controls while the whole room is in
// view. Keys and the side panel lead to the same places at any time.
const lift = liftPanel({
  stage: $('#stage'),
  all: () => floorMenu(),
  greet() {
    engine?.greet('lift')
    invalidate()
  },
  choose(next, animate) {
    const direction = Math.sign(next - level)
    changeFloor(next)
    if (animate && options.motion) engine.arriveByLift(direction)
    invalidate()
  },
})
const note = tableNote({ stage: $('#stage'), start: () => runCommand('gather') })
const entrance = doorNote({ stage: $('#stage'), enter: () => runCommand('inside') })
// A desk's lamp and vase show what is new there. Standing at it is looking.
const marks = deskMarks()
function noticeDesks(rows, row, notes) {
  const news = marks.update({ people: rows, rowOf: row, notes, owner: (note) => board.resolve(note) })
  lookAtDesk()
  if (!options.motion || !options.illustrate || document.hidden || overview || quiet) return
  for (const { id, flower } of news) {
    const spot = flower === 'pass' && locate(id)
    if (spot && spot.level === level) engine.cheer(spot.index)
  }
}
function lookAtDesk() {
  if (selectedId && !document.hidden && marks.seen(selectedId)) invalidate()
}
function deskMark(p) {
  if (!p || !local) return
  return { ...(!disconnected && options.illustrate && marks.get(p.id)), id: p.id }
}
// What is new on a floor, for the lift and the list of floors.
const storeyNews = (f) => (local && !disconnected ? floorNews(f.people.map((p) => p && marks.get(p.id))) : '')
const news = (p) => (p && local && !disconnected ? markLabel(marks.get(p.id)) : '')
// Real leads finish a turn while a helper asks. The person waiting comes first.
const headline = (p) => (observedType(p) !== 'waiting' && news(p)) || observedActivity(p) || ''
function roomControls(spots, detail) {
  const { current: standup } = playback
  const calm =
    spots && !quiet && !detail && !selectedId && !standup && !liveReplay && !flight && !overview && !camera.byWindow
  lift.place(calm ? spots.lift : undefined)
  note.place(calm ? spots.table : undefined)
  entrance.place(calm && !atDoor() && !options.walk?.been && canStepInside() ? spots.entrance : undefined)
  // While both are in view their twins in the side panel can rest.
  $('aside').classList.toggle('room-leads', !!(calm && spots.table && (spots.lift || floorCount() === 1)))
}
let pointed
function pointAt(action) {
  if (action !== pointed && action && !quiet && options.motion) {
    engine.greet(action)
    invalidate()
  }
  pointed = action
  lift.hover(action === 'lift')
}
function floorMenu() {
  sheet('Choose a floor', '<div id="floorCards"></div>')
  refreshFloors()
  $('#floorCards [aria-current]')?.focus()
}
function refreshFloors() {
  const list = modal.open && $('#floorCards')
  if (!list) return
  const cards = floorCards(office.floors, level, local && disconnected, storeyNews)
  if (cards === list.lastCards) return
  const focused = list.contains(document.activeElement) && document.activeElement.dataset.level
  list.innerHTML = cards
  list.lastCards = cards
  if (focused) list.children[Math.min(+focused, list.children.length - 1)]?.focus({ preventScroll: true })
}
let introduction
let home
let desks = []
const dryOutside = () => !landscape.air.rain && !landscape.air.snow
const talks = terraceTalks()
// A follow the viewer asked for can always go outside. Observed exchanges
// leave a pause between visits.
function placeFor(scene, ids, invited, plan = floor().plan) {
  return talks.place(scene, {
    plan: engine.layoutOf(plan),
    region: options.region,
    ids,
    open: dryOutside() && !plan.headquarters,
    now: Date.now(),
    invited,
  })
}
const terrace = terraceVisit()
let terraceTime = 0
function tendPlace() {
  return terrace.action(
    { region: options.region, level, byWindow: camera.byWindow, rain: landscape.air.rain, motion: options.motion },
    terraceTime,
  )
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
function footprint(plan, inside = walk?.active, { floors } = office) {
  if (options.setting === 'studio' && !inside) return plan
  return {
    floor: 0,
    groundFloor: floors[0].plan,
    form: plan.form,
    width: Math.max(...floors.map((f) => f.plan.width)),
    veranda: floors.some((f) => f.plan.veranda),
    depth: Math.max(...floors.map((f) => f.plan.depth)),
    interior: Math.max(...floors.map((f) => f.plan.interior ?? f.plan.depth)),
  }
}
function rebuild(reset = false) {
  campus?.remember(options.region, floorCount())
  pair = floor().people
  const plan = floor().plan
  const key = JSON.stringify({ ...plan, name: undefined })
  if (roomKey !== key) {
    const resumeVisit = hq?.suspend() ?? hqFoot?.suspend()
    engine.rebuild(plan, landscape.air.ground, landscape.air.region, footprint(plan))
    roomKey = key
    reset = true
    if (resumeVisit) {
      changeStory(Object.keys(floorScenes())[0], false)
      resumeVisit()
      return
    }
  }
  if (reset) changeStory(Object.keys(floorScenes())[0], !local && !playback.current && options.motion)
  else {
    if (camera.person >= 0 && !pair[camera.person]) camera.follow(-1)
    updatePanel()
  }
}
const keptDesks = () => (driveAvailable() ? [...chats.desks.away().keys()] : [])
const arrange = (settings) =>
  dress(buildOffice(project.id, settings, sessions, Date.now(), worktrees.some((t) => t.workspace), keptDesks()), office)
// Somebody walking about would feel a new wing or storey being built in one
// frame. Build it a little at a time out of sight, then move everyone at once.
let growing
function grow() {
  if (!walk.active || hqFoot.active || document.hidden) return sync()
  if (growing) return
  const patience = performance.now() + 4000
  const step = () => {
    growing = undefined
    if (!local || resting || disconnected || liveReplay || playback.current) return
    const next = arrange(config())
    const { plan } = next.floors[Math.min(level, next.floors.length - 1)]
    const { ground, region } = landscape.air
    if (!walk.active || hqFoot.active || performance.now() > patience || engine.prepare(plan, ground, region, footprint(plan, true, next))) sync()
    else growing = requestAnimationFrame(step)
  }
  step()
}
function sync(settings = config(), reset = false) {
  office = local ? arrange(settings) : buildOffice('canopy', settings, null)
  if (!local) home?.dress(office)
  engine.preparePortraits(office.floors)
  const dest = locate(selectedId)
  if (!dest && selectedId) {
    visitOrigin = undefined
    selectedId = null
    camera.follow(-1)
  }
  level = dest?.level ?? Math.min(level, floorCount() - 1)
  if (!local || loaded || (reset && settings !== prefs.studio && settings.roles)) persist(office.settings)
  rebuild(reset)
  if (dest && camera.person !== dest.index) camera.follow(dest.index)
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
  if (!touring) playback.discard()
  const direction = n > level ? 1 : -1
  liveReplay = null
  if (local && !touring) sync()
  level = Math.min(n, floorCount() - 1)
  rebuild(true)
  if (options.motion && !exterior && !walk?.active)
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
  const following = camera.director
  if (!docked) camera.follow(-1)
  else if (camera.person >= 0) camera.follow(first)
  camera.direct((following || id === 'marmalade') && !isFeed())
  invalidate()
  updatePanel()
}
// Keep the last roster through a lost connection, but drop live poses and cues.
function observedType(p) {
  if (local && disconnected && p) return 'stale'
  return p?.type === 'idle' && p.dependency ? 'dependency' : p?.type
}
function observedActivity(p) {
  const state = observedType(p)
  return state === 'dependency' ? p.dependency : (state === 'waiting' && crewRequest(p)) || activity[state]
}
// What the lantern by the front steps shows.
let followed
const isFeed = () => !!playback.current || (local && !liveReplay)
function updatePanel() {
  lookAtDesk()
  const { current: standup, saved: savedTour } = playback
  const feed = isFeed()
  refreshJournal()
  refreshFloors()
  engine.setNotice({
    sign: project.hosted || (!local && !atDoor()) ? 'Canopy' : atDoor() ? 'Garden Office' : project.title || project.name,
    mail: peopleWaiting().length > 0,
    review: followed,
    cloud: clouds?.rows.length,
  })
  lift.update(
    office.floors.map((f) => ({
      name: f.plan.name,
      waiting: !!(local && !disconnected && f.people.some((p) => p?.type === 'waiting')),
      news: storeyNews(f),
    })),
    level,
  )
  label('#floor', 'Floor ' + twoDigits(level + 1) + ' of ' + twoDigits(floorCount()))
  label('#studioName', floor().plan.name)
  $('#studioName').title = overview ? '' : floor().plan.name
  const waiting = local && !disconnected && sessions.some((p) => p.type === 'waiting')
  $('#levels').classList.toggle('attention', waiting)
  $('#levels').title = waiting ? 'Choose floor · A session needs you' : 'Choose floor'
  $('#example').classList.toggle('on', !local)
  $('#local').classList.toggle('on', local)
  // Real work needs no switch beside it. The example keeps a way back.
  const settled = worksHere()
  $('.choices').hidden = settled && local
  $('#example').hidden = settled
  if (settled) label('#local', project.explicit ? 'Back to ' + (project.title || project.name) : 'Back to your office')
  $('#add-chat').hidden = !driveAvailable() || !!standup || !!liveReplay
  $('#player').hidden = feed
  $('button[data-act=director]').hidden = feed
  $('#stories').hidden = local || !!standup || !!liveReplay
  $('#observations').hidden = atDoor() || (!local && !standup && !liveReplay)
  $('#people').classList.toggle('dense', pair.filter(Boolean).length > 4)
  const highlights = local && !chats.waiting().length && offerStory()
  $('#gather').disabled =
    !highlights && !office.floors.some((f) => f.people.some((p) => p && (!p.resident || p.resident.tag)))
  $('#gather').hidden = atDoor() || !!standup || !!liveReplay || (driveAvailable() && !sessions.length && $('#gather').disabled)
  $('#gather').innerHTML =
    icon('messages-square') +
    (highlights
      ? savedTour
        ? 'Resume standup'
        : 'Standup · ' + story.moments.length + (story.moments.length === 1 ? ' update' : ' updates')
      : 'Standup')
  note.say(
    highlights && !standup && !liveReplay
      ? savedTour
        ? 'Pick up the standup'
        : story.moments.length + (story.moments.length === 1 ? ' update' : ' updates')
      : '',
  )
  label('#projectTitle', project.hosted ? project.name + ' · Demo' : atDoor() ? 'No project open' : local ? project.title || project.name : 'Canopy')
  if (project.title && $('#projectSwitch')) $('#projectSwitch').title = 'Switch office · ' + project.name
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
  desks = openDesks()
  tags.sync(pair, selectedId, options.tags, desks)
  $('#people').innerHTML = pair
    .map((p, i) => {
      if (!p) return ''
      const desc = p.resident
        ? 'Iris’s watch · ' + p.resident.state
        : [hosts[p.host], p.model, observedActivity(p), crewCount(p.crew), news(p)].filter(Boolean).join(' · ')
      return `<button title="${esc('Desk ' + (floor().base + i + 1) + ' · ' + (zoneNames[floor().plan.zones[i]] ?? 'Visitor') + ' · ' + desc)}" class="person ${observedType(p) === 'waiting' ? 'ask' : ''} ${camera.person === i ? 'on' : ''}" data-person="${i}"><img class="portrait" src="${engine.portraits[i]}" alt=""><span><b>${esc(labelAt(p))}</b><small class="${local ? 'hostInfo' : ''}" id="state${i}"></small></span><span class="pip"></span></button>`
    })
    .join('')
  bubbles()
  const box = $('#observations')
  if (standup) {
    const current = standup.rows[standup.index]
    if (current.request && !chats.waiting().some((r) => sameDecision(current.request, r)))
      current.withdrawn = true
    if (current.reply && !chats.replies().some((r) => sameReply(current.reply, r)))
      current.withdrawn = true
    if (current.recovery && !chats.recoveries().some((r) => sameRecovery(current.recovery, r)))
      current.withdrawn = true
    const spot = locate(current.personId)
    if (
      current.release &&
      !sessions.some((p) => p.id === current.personId && p.resident?.tag === current.release)
    )
      current.withdrawn = true
    renderStandup(box, standup, {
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
  } else if (local || liveReplay) {
    const link = visibleLink()
    const child = pair.find((p) => p?.parent && pair.some((q) => q?.id === p.parent))
    const tools = [
      ...(home ? [secondary('home', 'Bring in my work', 'sprout')] : []),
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
    const reception = driveAvailable() && !project.simulation
    if (reception) tools.push(secondary('introduction', 'First visit', 'sprout'))
    if (worksHere()) tools.push(secondary('example', 'Visit the example', 'eye'))
    const actionsMarkup = reception
      ? receptionActions(engine.castPortraits[0], empty && !chats.count, tools, box.querySelector('[data-office-tools]')?.open)
      : '<div class="office-tools">' + tools.join('') + '</div>'
    const shortcut = welcome && project.explicit && window.gardenDesktop?.platform
    const hint =
      notice ||
      (chats.paused && 'Reconnecting to conversations…') ||
      claude.state.error ||
      (worktrees.some((t) => t.missing)
        ? 'A worktree is unavailable. Check host connections.'
        : empty && reception
          ? ''
          : !sessions.length &&
            !disconnected &&
            connectionHint(desktop, shortcut && readerShortcut(shortcut)))
    const markup = liveReplay
      ? `<h2>Illustration · ${actions[kind][0]}</h2><p>${esc(liveReplay.source)} · ${clockText(liveReplay.at)}. Movements are staged.</p>${liveReplay.trip ? '<p>' + esc(liveReplay.a.name) + ' · Floor ' + (liveReplay.a.level + 1) + ' → ' + esc(liveReplay.b.name) + ' · Floor ' + (liveReplay.b.level + 1) + '</p>' : ''}${secondary('feed', local ? 'Return to live view' : 'End visit')}`
      : `<h2${reception && empty ? ' hidden' : ''}>${disconnected ? 'Feed unavailable' : empty ? 'No one at a desk' : office.occupied.size + ' seated · ' + sessions.filter((p) => !isSubagent(p)).length + ' recent'}</h2>
   ${deskNote(empty && reception) ? `<p class="desk-note">${esc(deskNote(empty && reception))}${reception && chats.desks.folders().length > 1 ? ' <button data-act="briefing">See your folders</button>' : ''}</p>` : ''}
   ${chats.ended ? `<p role="status">${esc(chats.ended)}</p>${secondary('acknowledgeChat', 'Dismiss', 'x')}` : ''}
   ${actionsMarkup}
   ${link ? secondary('follow', 'Follow ' + esc(link.a.name) + ' → ' + esc(link.b.name) + ' · F' + (link.b.level + 1), 'layers') : ''}
   ${child ? secondary('handoff', 'Illustrate parent link') : ''}
   ${hint ? `<p>${esc(hint)}</p>` : ''}`
    const focused = box.contains(document.activeElement) ? document.activeElement : null
    box.innerHTML = markup
    if (focused) {
      const replacement = focused.matches('summary') ? box.querySelector('[data-office-tools] summary') :
        [...box.querySelectorAll('[data-act]')].find(el => el.dataset.act === focused.dataset.act)
      replacement?.focus({ preventScroll:true })
    }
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
    const lasting = local && talks.note(event, now)
    if (liveReplay && same(liveReplay)) return
    if (lasting && event.kind === 'visit') event.kind = 'patio'
  } else if (scene.target || scene.to) return
  if (options.motion && options.illustrate && !playback.current && !document.hidden)
    pending = combine(pending, event ?? scene, now)
}
const labelAt = (p) =>
  p?.name + (local && pair.filter((q) => q?.name === p?.name).length > 1 ? ' · ' + p.desk : '')
function bubbles() {
  const available = options.tags && !overview && !quiet && !resting && !selectedId &&
    !modal.open && !playback.current && !liveReplay && !disconnected && !document.hidden
  tags.update(pair, {
    name: labelAt,
    news,
    connections,
    standup: playback.current,
    disconnected,
    motion: options.motion,
    room: available ? (local ? 'local:' : 'example:') + level : undefined,
    inspecting: peek?.worker,
    action(p, index, pose, now) {
      if (local) return observedAction(p, chats.activityRow(p.id), now)
      // Match the authored Canopy profile, only while this character is
      // actually working at their desk in the example animation.
      if (!(pose?.type > 0.1) || pose.walk > 0.06) return
      const full = profileFacts({ p, local: false, zone: floor().plan.zones[index], seat: floor().base + index + 1 }).state
      return { short: full.split(' ')[0] + '…', full }
    },
  })
}
function replayLink(connection) {
  const home = level
  const { a, b } = connection
  if (local && sessions.some((p) => pressing(p))) {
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
  engine.rebuild(plan, landscape.air.ground, landscape.air.region, footprint(plan))
  roomKey = plan.guest === undefined ? JSON.stringify(plan) : null
  if (plan.guest !== undefined) {
    pair = [...destination.people, guest]
    const ids = [pair.length - 1, b.index]
    changeStory(placeFor(liveReplay, ids, true, plan), true, ...ids, true)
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
    // In dry weather the two of them look the change over on the terrace.
    kind: dryOutside() ? 'review' : 'brief',
    source: dryOutside() ? 'Example review' : 'Example briefing',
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
  changeStory(to ? placeFor(scene, [i, j], !!scene.example) : scene.kind, true, i, j)
  return true
}
function pump() {
  // A visit or a desk preview belongs to the viewer. Never take the
  // camera away mid-gesture to illustrate a queued background event.
  if (
    chatVisit ||
    (invitedVisit && locate(invitedVisit)) ||
    camera.byWindow ||
    peek?.active ||
    quiet ||
    overview ||
    walk.active ||
    selectedId ||
    !local ||
    liveReplay ||
    playback.current ||
    modal.open ||
    document.hidden ||
    !options.motion ||
    !options.illustrate ||
    engine.outside() ||
    sessions.some((p) => pressing(p))
  )
    return
  while (pending.length) {
    if (pending[0].ready > Date.now()) return
    const scene = pending.shift()
    if (Date.now() - scene.queued < 18000 && illustrate(scene)) break
  }
}
/** Back to the room as it is. Nothing queued may follow by itself. */
function endReplay() {
  if (liveReplay?.trip) level = liveReplay.home
  if (!local) connections = []
  const restore = playback.end()
  liveReplay = null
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
}
function resume() {
  endReplay()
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
const feedLine = contact()
async function readActivity() {
  try {
    const residentRevision = iris.revision
    const [feed, links] = await Promise.all([api('activity'), local ? api('return').catch(() => null) : null])
    if (resting) return
    feedLine.heard()
    if (feed.simulation) {
      // Each replay begins downstairs with the lead, even when a morning
      // visit or the last guided step ended at the upstairs developer.
      if (local && feed.simulation.index === 0 && $('#simulation').dataset.step !== '0') {
        level = 0
        playback.discard()
        liveReplay = selectedId = null
        pending = []
        connections = []
        camera.follow(-1)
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
          '.codex-target,.codex-list,#changes,#tree-overview,#desk-assignments,#connections,#notes[data-board],#owner-reply,#drive-invite,#drive-review,#planning-board,#project-duty,#base-office,#headquarters,#people-practice,.chat-setup',
        )
      )
        modal.close()
      followedPull.clear()
      playback.presented.clear()
      connections = []
      pending = []
      playback.forget()
      if (local && (liveReplay || playback.current)) {
        playback.discard()
        liveReplay = null
        camera.follow(-1)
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
      includeOwned = fresh?.status === 'ok' && invitations.client.active && supportsInvitations()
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
    if (scopeChanged || !loaded) marks.reset()
    if (local) noticeDesks(rows, chats.activityRow, notes)
    if (changed) playback.reconcile(history, notes, board, local)
    if (changed && modal.open && $('#notes')) {
      const list = $('#notes')
      list.innerHTML = updateList(list.boardScope)
    }
    if (!loaded && driveAvailable()) clouds.refresh()
    loaded = true
    disconnected = false
    if (local) {
      if (changed) notice = feed.notes ? '' : 'Local updates unavailable.'
      if (changed && playback.current) {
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
            e.kind === 'deliver' && e.from
              ? before
              : (current ??= buildOffice(project.id, config(), rows, Date.now(), office?.linkedWorkspace, keptDesks()))
          rememberEvent(e, building)
        }
      }
      const waiting = rows.some((p) => pressing(p))
      if (waiting || !rows.length) {
        pending = []
        if (liveReplay) {
          if (liveReplay.trip) level = liveReplay.home
          liveReplay = null
          camera.follow(-1)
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
        camera.follow(-1)
      }
      if (liveReplay && onTerrace(kind) && (!dryOutside() || finished(liveReplay, rows))) {
        if (liveReplay.trip) level = liveReplay.home
        liveReplay = null
        camera.follow(-1)
        sync(config(), true)
      }
      if (liveReplay && changed) {
        const latest = new Map(rows.map((p) => [p.id, p]))
        pair = pair.map((p) => (p ? { ...p, ...latest.get(p.id) } : p))
        updatePanel()
      }
      if (!playback.current && !liveReplay) {
        if (pending[0]?.kind === 'deliver') pump()
        if (!liveReplay) {
          const freed = Array.from(office.occupied).some(
            ([n, p]) =>
              ['idle', 'stale'].includes(p.type) && !isActive(p, Date.now()) && config().pins?.[n] !== p.id,
          )
          if (changed || freed) grow()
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
    // Keep everyone where they are through a hiccup. The next check is soon.
    if (loaded && local && !disconnected && !feedLine.missed()) return
    stopPocket()
    companion.reset()
    followedPull.clear()
    console.warn(error)
    if (!disconnected && local) {
      playback.remember()
      liveReplay = null
      playback.discard()
      playing = false
      disconnected = true
      chatVisit = undefined
      chats.hide()
      if (modal.open && $('.chat-setup,#resident-desk,#headquarters,#people-practice,#project-duty,#base-office')) modal.close()
      invitedVisit = undefined
      invitations.reset()
      if (modal.open && $('.codex-target,.codex-list,#changes,#tree-overview,#desk-assignments'))
        modal.close()
      connections = []
      pending = []
      rebuild(true)
      if (selectedId) camera.follow(locate(selectedId)?.index ?? -1)
    }
  }
}
function source(useLocal) {
  stopPocket()
  companion.reset()
  beforeFind = visitOrigin = undefined
  directory.reset()
  playback.remember()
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
  marks.reset()
  decorEditor?.setLocal(!!(local && project.explicit && !project.hosted && !project.simulation))
  chatVisit = profileOnly = undefined
  chats.enable(supportsInvitations())
  if (loaded) desktopView()
  playback.discard()
  level = 0
  liveReplay = null
  notice = ''
  pending = []
  sync(config(), true)
}
function offerStory() {
  return !disconnected && playback.offer(story, project.simulation)
}
function presentMoment(nextLevel, speaker) {
  if (nextLevel !== level) changeFloor(nextLevel, true)
  if (options.motion) camera.follow(speaker)
  updatePanel()
  if (matchMedia('(max-width:800px)').matches) $('main').scrollTop = 0
  else
    $('#observations').scrollIntoView({ block: 'nearest', behavior: options.motion ? 'smooth' : 'instant' })
}
function tour(highlights = false, inside = false) {
  const rows = inside
    ? behindTheBuild(office, location.hash)
    : highlights
      ? (playback.saved?.rows ?? story.moments)
      : byFolder(liveStandup(
          recap(office, updates, !local, board),
          local ? chats.waiting() : [],
          local ? chats.replies() : [],
          local ? chats.recoveries() : [],
        ))
  const quietly = !inside && !highlights && rows.length && quietFolders(workRound())
  if (quietly) rows.push(quietly)
  if (!rows.length || playback.current) return
  if (modal.open) modal.close()
  const restore = { level, overview, selectedId, visitOrigin, view: engine.saveView() }
  if (overview) overview = false
  selectedId = null
  pending = []
  liveReplay = null
  playing = false
  playback.start(rows, { story: highlights, inside, restore })
}
function draw(dt, dirty, reserve) {
  if (resting) return 0
  const focused = document.hasFocus()
  if (campus.draw(dt, dirty)) {
    walk.abort()
    return frameRate({ focused, reserve, campus: true, animated: options.motion })
  }
  if (walk.active && !canWalk()) walk.abort()
  const furnishing = decorEditor.active
  const player = sound.scene(performance.now() / 1000, options.motion)
  if (hq.active) {
    roomControls()
    const rate = hq.draw(dt, player)
    if (rate !== undefined) return rate
  }
  const detail = furnishing || player.focused
  if (!modal.open) playback.tick(dt)
  const standup = playback.current
  const feed = isFeed()
  const ambient = !modal.open && options.motion && !standup?.paused
  if (overview && !detail) {
    roomControls()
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
  const eye = walk.frame()
  const visiting = !!eye || ['garden', 'seat'].includes(camera.byWindow)
  if (ambient && (visiting || feed || active)) terraceTime += dt
  if (hqFoot.active) {
    const result = hqFoot.draw({ dt, now: elapsed, eye, player })
    walk.after(result, hqFoot.occupied)
    if (!options.motion || modal.open) return walk.moving ? 60 : 0
    return result.cameraMoving || result.catMoving || walk.moving ? 60 : 24
  }
  const result = engine.render({
    t,
    dt,
    now: feed ? elapsed : t,
    ambientTime: elapsed,
    ...terrace.frame(terraceTime, options.region),
    terraceTime,
    minutes: landscape.minutes(),
    player,
    invited: !!(local && !standup && !liveReplay && !selectedId && !quiet && !detail && offerStory()),
    trip: detail ? 0 : (liveReplay?.trip ?? 0),
    destination: !detail && liveReplay?.destination,
    live: local && options.illustrate && !standup && !liveReplay && !disconnected,
    connections,
    observed: feed ? pair.map(observedType) : null,
    evidence:
      local && feed && !standup && !disconnected && options.illustrate && options.motion
        ? pair.map((p) => p && observedKind(p, chats.activityRow(p.id)))
        : undefined,
    bystanders: local && !feed ? pair.map(observedType) : null,
    visitAge: selectedId && !detail && ambient ? player.time - visitStarted : undefined,
    speaker: detail ? undefined : standup?.speaker,
    tableVisit: detail || disconnected ? undefined : standup?.table,
    tableAge: standup?.age,
    voice:
      local && feed && ambient && voice && !standup && !detail && !disconnected
        ? { kind: voice.kind, seat: pair.findIndex((p) => p?.presence?.visit === voice.id) }
        : null,
    occupied: pair,
    floors: floorCount(),
    marks: pair.map(deskMark),
    away: desks.map((d) => d?.name),
    beckon: Number(peek?.anchor?.dataset.free ?? -1),
    rain: landscape.air.rain,
    setting: options.setting,
    level,
    weather: options.weather,
    air: landscape.atmosphere(elapsed),
    instant: !options.motion,
    quiet: !options.motion,
    labels: !quiet && !detail,
    byWindow: !detail && camera.byWindow,
    director: !detail && camera.director,
    eye,
  })
  walk.after(result, pair)
  roomControls(result.spots, detail)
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
    result.turning ||
    result.stirring ||
    (!feed && playing) ||
    (ambient && (standup || result.actors.some((p) => p.walk > 0 || p.departing)))
  const hz = frameRate({ focused, reserve, quiet, moving: !modal.open && (moving || (eye && walk.moving)), animated: (feed || visiting) && ambient })
  // Leave hidden name tags, playback and desk text alone. Exiting quiet
  // view schedules a fresh frame, also when ambient motion is off.
  invitations.position(
    pair,
    result.labels,
    driveAvailable() && !quiet && !standup && !liveReplay && !modal.open,
  )
  if (quiet) return hz
  tags.draw(result.labels, result.actors)
  result.labels.forEach((_, i) => {
    if (!pair[i]) return
    if (!$('#state' + i)) return
    const actor = result.actors[i]
    const resident = pair[i]?.resident
    const state =
      local && resident && !disconnected
        ? 'Iris’s watch · ' + (resident.tag ? 'New finding' : resident.state)
        : local
          ? [hosts[pair[i].host], pair[i].model].filter(Boolean).join(' · ') +
            ' · ' +
            [headline(pair[i]), disconnected ? '' : crewCount(pair[i].crew).replace(' ', '\u00a0')].filter(Boolean).join(' · ')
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
                    : actor.terrace
                      ? 'On the terrace'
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
    camera.byWindow || (camera.director && kind === 'marmalade')
      ? 'Room'
      : Math.round(result.zoom * 100) + '%',
  )
  return hz
}

function sheet(title, body) {
  hq?.stop()
  decorEditor?.close()
  label('#heading', title)
  $('#contents').innerHTML = body
  if (!modal.open) modal.showModal()
}

// Dress this office like another, or put it back. Desks, people, roles, names
// and conversations are not part of a look. The previous one is returned.
function wear(look) {
  const before = officeLook({ display: options, studio: config() })
  playback.discard()
  liveReplay = null
  visitOrigin = undefined
  Object.assign(options, look.light, { decor: look.decor })
  if (!project.simulation) savePreferences('display', { ...look.light, decor: look.decor }, 'Scenery')
  remember()
  landscape.refresh()
  roomKey = null
  engine.setDecor(options.decor)
  sync(wearRoom(config(), look.room), true)
  landscape.update()
  return before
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
      season: landscape.season(),
      minute: options.minute ?? 840,
      decor: options.decor ?? {},
    },
    furnish: decorEditor.open,
    apply: (settings, scene, decor) => {
      modal.close()
      visitOrigin = undefined
      playback.discard()
      liveReplay = null
      if (scene) {
        Object.assign(options, scene)
        if (!project.simulation) savePreferences('display', scene, 'Scenery')
        remember()
        landscape.refresh()
        roomKey = null
      } else if (decor) {
        options.decor = decor
        remember('decor')
      }
      engine.setDecor(options.decor)
      sync(settings, true)
      if (scene) landscape.update()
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

function applyMotion() {
  options.motion = motionEnabled(preferredMotion, reducedMotion.matches)
  if (!options.motion) {
    playing = false
    pending = []
    playback.pause()
    if (liveReplay) resume()
    camera.direct(false)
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

// The folders this office holds and who works in each one. Git is read when
// someone opens the sheet, never by the poll that keeps it current.
let gitRound = { rows: [], at: 0 }
const workRound = () =>
  driveAvailable() && loaded
    ? officeRound({
        folders: chats.desks.folders().map((f) => ({
          ...f,
          title: f.id === null ? project.name : f.title,
          checks: f.id === null || !f.path ? !!project.git : chats.desks.allows(f.id, 'git'),
        })),
        people: sessions
          .filter((p) => projectWorker(p) && !p.parent)
          .map((p) => ({
            id: p.id,
            name: labelAt(p),
            topic: chats.person(p.id)?.topic,
            type: p.type,
            at: p.at,
            tree: !p.linked ? null : p.worktree,
          })),
        away: chats.desks.saved(),
        git: gitRound.rows,
        nameOf: chats.nameOf,
      })
    : []
async function lookRound() {
  if (gitRound.looking || Date.now() - gitRound.at < 20000 || !workRound().some((f) => f.checks)) return
  gitRound = { ...gitRound, looking: true }
  let rows = []
  try {
    const response = await request('api/folder-round', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Garden': 'folder-round' },
      body: '{}',
    })
    if (response.ok) rows = (await response.json()).rows
  } catch {
    // The people are still worth showing without a Git reading.
  }
  gitRound = { rows, at: Date.now() }
  if (modal.open && $('#briefing')) briefing(true)
}
function briefing(refresh = false) {
  if (!refresh && local) {
    chats.desks.load()
    lookRound()
  }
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
      canTour:
        !playback.current && !liveReplay && !disconnected && !!(story.moments.length || playback.saved),
      savedTour: playback.saved,
      round: roundMarkup(workRound(), {
        looking: gitRound.looking,
        changes: (f) => f.checks && (f.id === null || !!f.path || worktrees.some((t) => t.id === f.id)),
      }),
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
  if (story.moments.every((row) => playback.presented.has(row.id))) story.invited = false
  if (!disconnected) addReviewBeat(story, followedPull.current, arrival, playback.presented, worktrees)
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
    canBrief: local && !playback.current && !liveReplay,
    source: !!sourceIds,
  })
}
async function markSeen(ids) {
  if (savingReview || disconnected) return
  savingReview = true
  if ($('[data-mark]')) $('[data-mark]').disabled = true
  const tour = playback.current
  playback.pause()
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
    if (tour && playback.current === tour) updatePanel()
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
        ${outfitPicker(style, engine.wardrobePortraits())}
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
  const current = config().cast?.[p.inheritedLook ?? worker]
  const chat = worker.startsWith('chat:')
  const prior = chat && chats.person(p.id)?.previousCharacter
  const restore = prior && config().cast?.['chat:' + prior] ? 'Restore prior look' : 'Restore default'
  const labelText = chat
    ? 'Conversation'
    : p.seat
      ? 'Host seat ' + p.seat
      : hosts[p.host] + (p.parent ? ' teammate ' : ' worker ') + worker.match(/\d+$/)[0]
  sheet(
    'Edit character',
    `<form id="worker">
  <p>${esc([p.worktreeLabel, labelText].filter(Boolean).join(' · '))} · ${chat ? 'Edits follow the next handover. Earlier conversations keep their own look.' : 'This look stays with the worker in this checkout.'}</p>
  <label>Name<input type="text" name="nickname" maxlength="${chat ? 32 : 20}" value="${esc(p.name)}" required></label>
  <label>Role<input type="text" name="role" maxlength="34" placeholder="${esc(p.role)}" value="${esc(current?.role || '')}"></label>
  ${outfitPicker(p, engine.wardrobePortraits())}
  <small>This look stays with your character even if someone else on the floor shares it.</small>
  <div class="wardrobe-actions"><button type="reset" class="secondary">${p.inheritedLook ? 'Cancel' : restore}</button><button type="submit" class="primary">Save character</button></div></form>`,
  )
  const form = $('#worker')
  bindOutfit(form, engine.previewOutfit)
  form.onsubmit = form.onreset = (e) => {
    e.preventDefault()
    if (e.type === 'reset' && p.inheritedLook) return modal.close()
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
  return Array.from(office.occupied.values()).filter(projectWorker)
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
  if (!playback.current?.inside || !chapterFor(hash)) return
  window.history.replaceState(null, '', hash)
  modal.close()
  playback.chapter(behindTheBuild(office, hash))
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
    release: project.hosted && location.hash === '#release',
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
    !playback.current &&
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
  if (id === 'home') return home?.open()
  if (id === 'terminalHere') return home?.here()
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
    case 'openCheckpoint':
    case 'openReply':
    case 'openDecision':
      playback.visit(
        id === 'openDecision' ? 'request' : id === 'openCheckpoint' ? 'recovery' : 'reply',
        (target, stillHere) => chats.visitMoment(target, stillHere),
        () => local && !modal.open && !disconnected,
      )
      break
    case 'reviewDesk': {
      const beat = followedPull.current?.beat
      const row = playback.row
      if (!beat || !row?.reviewBeat || beat.id !== row.id) return
      playback.pause()
      changesFor({ worktree: beat.tree, worktreeLabel: row.worktreeLabel }, true)
      updatePanel()
      break
    }
    case 'chapters':
      if (!playback.current?.inside) return
      playback.pause()
      updatePanel()
      sheet('Behind the build', chapterShelf(playback.current.rows[0].chapter))
      $('#chapters').onclick = (e) => chooseChapter(e.target.closest('[data-chapter]')?.dataset.chapter)
      break
    case 'tryPortrait': {
      if (!playback.current?.inside) return
      const id = playback.row.personId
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
      if (!playback.current?.inside) return
      resume()
      runCommand(
        { tryWindow: 'windowSeat', tryLandscape: 'light', tryRecords: 'records', tryShortcuts: 'guide' }[id],
      )
      break
    case 'worktreeOverview':
      if (playback.current?.inside) resume()
      if (canInspectGit({}))
        showWorktreeOverview({
          sheet,
          workers: () => office.occupied,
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
          region: landscape.air.region,
          render: engine.portraitPng,
          cat: options.cat,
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
      playback.advance()
      break
    case 'story':
      tour(true)
      break
    case 'restartTour':
      playback.seek(0)
      break
    case 'pauseTour':
      playback.toggle()
      break
    case 'sourceMoment':
      showJournal('all', false, playback.row.ids)
      break
    case 'reviewMoment':
      markSeen(playback.row.ids)
      break
    case 'example':
      source(false)
      break
    case 'introduction':
      introduction?.open()
      break
    case 'askMaya':
      if (driveAvailable()) chats.askMaya({here: () => !modal.open && !selectedId && !overview && !quiet && !playback.current && !liveReplay})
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
    case 'irisTalk':
      playback.pause()
      iris.talk(selectedId)
      break
    case 'resident':
      playback.pause()
      iris.open(playback.row)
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
      const next = !camera.director
      dismiss(false)
      camera.direct(next)
      break
    }
    case 'in':
      camera.direct(false)
      camera.zoom(1.2)
      break
    case 'out':
      camera.direct(false)
      camera.zoom(1 / 1.2)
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
          playback.forget()
          if (playback.current || liveReplay) resume()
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
// Everyone with a request, whether they are talking here or only observed.
function peopleWaiting() {
  if (!local || !loaded || disconnected) return []
  const ids = [...chats.waiting().map((row) => row.session), ...(story?.needs ?? []).map((row) => row.personId)]
  return [...new Set(ids)].filter((id) => id && locate(id))
}
// A raised flag leads to a person, then to the next one. Otherwise it's post.
function openLetterbox() {
  const ids = peopleWaiting()
  if (ids.length) visitRequest(ids[(ids.indexOf(selectedId) + 1) % ids.length])
  else briefing()
}
// The lantern opens the review it reports on, whoever is or isn't at a desk.
function openFollowed() {
  if (!followed) return
  const { tree } = followed.target
  changesFor({ worktree: tree, worktreeLabel: worktrees.find((t) => t.id === tree)?.label }, true)
}
// The board and the letterbox by the steps say what choosing them will do.
function outsideTitle(action) {
  if (action === 'letterbox') {
    const count = peopleWaiting().length
    return count ? (count === 1 ? 'Someone needs you' : count + ' people need you') : undefined
  }
  if (action === 'review') return followed?.title
  if (action === 'cloud') return kiteTitle(clouds.rows)
  if (action === 'sign') return project.hosted ? 'Explore the demos' : shelf?.unnamed() ? 'Name this office' : undefined
}
const canVisitCampus = () =>
  project.hosted || !!(project.explicit && !project.simulation && window.gardenDesktop?.campus)
function catTitle(action) {
  const cat = officeCat(options.cat).name
  const title = options.motion && {
    pet: 'Say hello to ' + cat,
    food: 'Invite ' + cat + ' for a snack',
    water: 'Invite ' + cat + ' for a drink',
    marmalade: 'Invite ' + cat + ' up the tree',
  }[action]
  return title ? { title } : undefined
}
// What E does with whatever is in front of someone on foot.
function insideTitle({ index, action, outside }) {
  if (hqFoot.active) return hqFoot.describe({ index, action }) ?? catTitle(action)
  if (index !== undefined) {
    const p = pair[index]
    if (!p) return driveAvailable() || atDoor() ? { title: 'Bring someone to this desk' } : undefined
    if (peopleWaiting().includes(p.id)) return { title: 'See what ' + p.name + ' needs', ask: true }
    return { title: (p.presence?.kind === 'conversation' ? 'Talk to ' : 'Visit ') + p.name }
  }
  if (action === 'lift') return floorCount() > 1 ? { title: 'Step into the lift' } : undefined
  const tend = action === 'tend' && tendInside(outside)
  if (tend) return { title: tend.title }
  const play = catTitle(action)
  if (play) return play
  if (action === 'sign') return shelf && { title: outsideTitle(action) ?? 'See your offices' }
  if (action === 'review') return followed && { title: outsideTitle(action) }
  if (action === 'cloud') return commandAvailable('cloud') ? { title: outsideTitle(action) } : undefined
  if (action === 'letterbox' && local && loaded && !disconnected && story && chats)
    return { title: outsideTitle(action) ?? 'Open the letterbox', ask: peopleWaiting().length > 0 }
  if (action === 'records') return { title: 'Look through the records' }
  if (action === 'library') return commandAvailable('library') ? { title: 'Read the project’s pages' } : undefined
  if (action === 'light') return { title: 'Light and landscape' }
  if (action === 'board' && commandAvailable('board')) return { title: 'Planning board' }
  if (action === 'gather' && commandAvailable('gather')) return { title: 'Step out and start standup' }
}
const tendInside = (outside) =>
  terrace.action(
    { region: options.region, level, byWindow: outside && 'garden', rain: landscape.air.rain, motion: options.motion },
    terraceTime,
  )
// The same actions the room offers from above. Returns something to say, or
// false when nothing happened.
function useInside({ index, action, outside }) {
  if (index !== undefined) return peek.pin(pickTag(index), true)
  if (action === 'tend') return tendInside(outside)?.use()
  if (action === 'sign') return shelf.open()
  if (action === 'letterbox') return openLetterbox()
  if (action === 'review') return openFollowed()
  if (action === 'pet') return engine.pet(performance.now() / 1000, !options.motion)
  if (action === 'marmalade' || action === 'food' || action === 'water') {
    const { name } = officeCat(options.cat)
    return engine.inviteCat(elapsed, action === 'food') ? name + ' is on the way.' : name + ' is already up and about.'
  }
  if (hqFoot.active) return hqFoot.use({ action })
  runCommand(action)
}
// Put the keyboard on the request itself, never on an answer to it.
function focusVisit(asked) {
  const target = asked
    ? chats.requestTarget()
    : $('#conversation:not([hidden]) .cv-entry textarea') ?? $('#profile:not([hidden]) [data-act=dismiss]')
  target?.focus({ preventScroll: true })
  return !!target && document.activeElement === target
}
// Walking needs a room of its own and enough window to see it. The companion
// view is for a glance, so it stays outside.
const canWalk = (scene = liveReplay) =>
  !overview && !flight && !quiet && !playback.current && !scene && !hq.active &&
  !decorEditor.active && !camera.byWindow && (walk.active || !sound.active)
// The office illustrates an exchange by itself, often just after somebody
// steps out. That gives way to anyone who wants to come back in.
const canStepInside = () =>
  canWalk(null) && !modal.open && innerWidth >= 320 && innerHeight >= 300 && document.documentElement.dataset.companion !== 'true'
function stepInside() {
  if (!canStepInside()) return false
  if (liveReplay) endReplay()
  return walk.enter()
}
function commandAvailable(action) {
  if (action === 'home') return !!home
  if (action === 'terminal' || action === 'terminalHere') return !!home?.terminal?.available
  if (action === 'findOffice')
    return !project.hosted && !project.simulation && !!window.gardenDesktop?.findOffice && !playback.current
  if(action==='askMaya')return driveAvailable()&&!playback.current&&!liveReplay&&!quiet&&!flight&&!modal.open
  if (action === 'focusDecision')
    return driveAvailable() && !playback.current && !liveReplay && !!chats.requestTarget()
  if (action === 'invite' || action === 'conversations' || action === 'cloud')
    return driveAvailable() && !playback.current && !liveReplay && !$('#conversation .cv-confirm')
  if (action === 'mute') return sound.enabled
  if (action === 'attention') return !!(local && !disconnected && story?.needs.length)
  if (['guide', 'quiet', 'light', 'records', 'companion'].includes(action)) return true
  const standup = playback.current
  if (standup) {
    if (action === 'pauseTour')
      return options.motion && (!standup.inside || standup.index + 1 < standup.rows.length)
    return captionTarget(standup, action) !== undefined
  }
  if (action === 'inside') return canStepInside()
  if (action === 'library')
    return !hq.active && !decorEditor.active && !quiet && !flight && !disconnected && (project.hosted || (project.explicit && !project.simulation))
  if (action === 'hq') return !flight && !quiet && !disconnected
  if (liveReplay || flight) return false
  if (action === 'board') return (!overview || hq.active) && !quiet && !disconnected
  if (action === 'seat')
    return !overview && !selectedId && !hq.active && !decorEditor.active && engine.canSit()
  if (action === 'garden' || action === 'tend')
    return !overview && !selectedId && !hq.active && !decorEditor.active &&
      (action === 'garden' || !!tendPlace())
  if (action === 'windowSeat') return !overview && !selectedId
  if (action === 'nextDesk' || action === 'prevDesk') return !!cycleTarget(action)
  if (action === 'worktreeOverview') return canInspectGit({})
  if (action === 'signals') return local
  if (action === 'gather') return !disconnected && !$('#gather').disabled
  if (action === 'prevFloor' || action === 'nextFloor') return !overview && floorCount() > 1
  return ['building', 'find', 'reset'].includes(action)
}
function visitHeadquarters(fromCampus = false) {
  if (playback.current || liveReplay) resume()
  quietView(false, false)
  if (fromCampus) hq.fromCampus()
  else hq.open()
}
function runCommand(action, preview = false) {
  if (!commandAvailable(action)) return
  if (action === 'home') return home.open(hq?.active === true)
  if (action === 'terminal') return home.terminal.toggle()
  if (action === 'terminalHere') return home.here()
  invalidate()
  if (action === 'guide') {
    const mac = (window.gardenDesktop?.platform ?? navigator.platform).toLowerCase().match(/mac|darwin/)
    sheet(
      'Keyboard shortcuts',
      shortcutGuide({
        terminalKey: home?.terminal?.shortcut,
        mac: !!mac,
        tour: playback.current,
        desktop: !!window.gardenDesktop?.setCompanion,
        conversations: supportsInvitations(),
        keys: options.keys,
        available: commandAvailable,
      }),
    )
    bindShortcuts($('#shortcuts'))
    return
  }
  const target = captionTarget(playback.current, action)
  if(action==='askMaya'){
    const from=selectedId
    return chats.askMaya({here:()=>commandAvailable('askMaya')&&selectedId===from})
  }
  if (action === 'invite') return chats.launch({ from: chats.person(selectedId) })
  if (action === 'conversations') return chats.list(chats.person(selectedId))
  if (action === 'findOffice') return $('#projectSwitch')?.click()
  if (action === 'focusDecision') return chats.requestTarget()?.focus()
  if (target !== undefined) return playback.seek(target, true)
  if (action === 'pauseTour') return handleAction(action)
  if (action === 'nextDesk' || action === 'prevDesk') return visitRequest(cycleTarget(action))
  if (action === 'gather') quietView(false, false)
  if (action === 'hq') return visitHeadquarters()
  if (action === 'attention') return visitRequest(waitingDesk(story.needs, selectedId))
  if (action === 'board')
    return planningBoard({
      sheet: hq.active ? hq.panel : sheet,
      atHQ: hq.active,
      office,
      local,
      hosted: project.hosted,
      git: canInspectGit({}),
      trees: () => worktrees,
      controls: invitations,
      team: chats.team,
      portraits: engine.castPortraits,
      plan: () => api('plan?size=auto' + (driveAvailable() ? '&refresh=1' : '&sample=1')),
      available: driveAvailable(),
      layout,
    }, preview === true)
  if (action === 'inside') return stepInside()
  if (action === 'lift') return floorMenu()
  if (action === 'light') return landscape.open()
  if (action === 'mute') return sound.mute()
  if (action === 'records') return sound.open()
  if (action === 'cloud') return clouds.open()
  // The bookcase holds what the project's own folder has to read.
  if (action === 'library')
    return showDocument(undefined, project.hosted ? { sample: true, place: 'Fictional project' } : { tree: null, place: project.name })
  if (action === 'garden') {
    camera.toggleWindow('garden')
    const gesture = tendPlace()
    $('#terrace-status').textContent = camera.byWindow === 'garden' && options.keys
      ? [gesture && gesture.title + ' with F.', commandAvailable('seat') && seatTitle(options.region, level) + ' with S.']
          .filter(Boolean).join(' ')
      : ''
    return
  }
  if (action === 'seat') {
    camera.toggleWindow('seat')
    const gesture = tendPlace()
    $('#terrace-status').textContent = camera.byWindow === 'seat' && gesture && options.keys
      ? gesture.title + ' with F.'
      : ''
    return
  }
  if (action === 'tend') {
    $('#terrace-status').textContent = tendPlace()?.use() ?? ''
    invalidate()
    return
  }
  if (action === 'windowSeat') {
    camera.toggleWindow()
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
  camera.refreshHints()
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
    playback.reviewChanged(watch)
    followed = pullCue(watch, followed)
    if (loaded && !disconnected) updatePanel()
  })
  keyHints()
  const hint = roomHints(canvas, options)
  peek = bindPeek({
    desk: chats.desks.view,
    highlight(input) {
      highlightWindows(input)
      invalidate()
    },
    pick(x, y) {
      if (walk.active) return
      const rect = canvas.getBoundingClientRect()
      const left = x - rect.left,
        top = y - rect.top
      const hit = camera.pick(left, top)
      if (hq.active) {
        const { action, title } = hq.affordance(hit)
        hint(action, left, top, false, title)
        return
      }
      const action = roomAction(hit)
      entrance.point(action === 'campus')
      pointAt(modal.open ? undefined : action)
      // The lift answers with its buttons. Only the pointer changes here.
      const title =
        (action === 'windowSeat'||action==='garden') && camera.byWindow
          ? 'Return to the room'
          : action === 'tend' ? tendPlace()?.title
          : action === 'seat' ? (camera.byWindow === 'seat' ? 'Return to the room' : seatTitle(options.region, level))
          : action === 'gather' ? $('#gather').textContent
          : outsideTitle(action)
      hint(action, left, top, quiet || modal.open || action === 'lift', title)
      if (action === 'invite') return pickTag(hit.index)
      if (
        !hit ||
        action ||
        quiet ||
        playback.current ||
        liveReplay?.trip ||
        flight ||
        modal.open ||
        selectedId
      )
        return
      if (overview) return buildingTag(hit)
      if (pair[hit.index]) return pickTag(hit.index)
    },
    resolve(button) {
      // A same-floor illustration can start just before a desk hover.
      // Keep its occupants inspectable. A lift has a temporary guest.
      if (quiet || playback.current || liveReplay?.trip || flight) return
      const free = button.dataset.free
      if (free !== undefined) {
        const place = desks[+free]
        return place && { p: { id: place.id }, desk: place }
      }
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
        activity: local && !disconnected ? observedAction(m.p, chats.activityRow(m.p.id)) : undefined,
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
      playback.pause()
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
    if (button.id === 'light') landscape.open()
    if (button.id === 'listen') sound.toggle()
    if (button.id === 'add-chat' && driveAvailable()) return chats.launch()
    if (button.id === 'more') more()
    if (button.id === 'local' || button.id === 'example') source(button.id === 'local')
    if (data.person) inspect(+data.person)
    if (data.peer) visitDesk(data.peer, !e.detail)
    if (data.helperLog !== undefined && local && !disconnected) {
      const ids = helperEvidence(historyLog, locate(selectedId)?.p)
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
    if (data.roundCard) {
      const card = chats.desks.saved().find((row) => row.id === data.roundCard)
      if (card) chats.launch({ card })
      return
    }
    if (data.roundChanges !== undefined) {
      const folder = chats.desks.folders().find((f) => (f.id ?? '') === data.roundChanges)
      if (folder) showChanges({
        sheet, practice, demo: false, trees: folder.path ? [] : worktrees, workers: workersAtDesks(),
        local: !!folder.path,
        person: { worktree: folder.id ?? worktrees.find((t) => t.current)?.id, worktreeLabel: folder.title },
      })
      return
    }
    if (data.visit) {
      modal.close()
      visitRequest(data.visit, !e.detail)
    }
    if (data.clip === 'lift') exampleTrip()
    else if (data.clip) changeStory(data.clip, true)
    if (data.act) handleAction(data.act)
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
  modal.addEventListener('input', ({ target: a }) => {
    if (a.type === 'range' && a.id !== 'hour' && !a.closest('#windowSound'))
      a.nextElementSibling.textContent = display(a.id, a.valueAsNumber)
    if (['daily', 'quietStart', 'quietEnd'].includes(a.id)) {
      options[a.id] = a.value
      remember(a.id)
    }
    if (a.id === 'edges') window.gardenDesktop?.setGlass(a.checked)
    if (a.id === 'cat') {
      options.cat = officeCat(a.value).id
      engine.setCat(options.cat)
      camera.refreshHints()
      remember('cat')
      updatePanel()
      invalidate()
    }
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
      ((driveAvailable() || atDoor()) && Number.isInteger(hit?.index) && !pair[hit.index]
        ? 'invite'
        : undefined)
    if (!action || overview || flight || (modal.open && !decorEditor.active)) return
    if (action === 'pet') return options.motion ? action : undefined
    if (decorEditor.active) return
    if (action === 'records' || action === 'light') return action
    if (action === 'board') return commandAvailable(action) ? action : undefined
    // From across the room the whole terrace is one place to visit. The
    // individual seats answer once the viewer is close enough to pick one.
    if (action === 'seat' && !(camera.byWindow && commandAvailable('seat')))
      return commandAvailable('garden') ? 'garden' : undefined
    if (action === 'seat') return action
    if (action === 'bowl' || action === 'pond') {
      if (!commandAvailable('garden')) return
      return ['garden', 'seat'].includes(camera.byWindow) && commandAvailable('tend') ? 'tend' : 'garden'
    }
    if (action === 'garden' || action === 'tend') return commandAvailable(action) ? action : undefined
    if (action === 'windowSeat') return commandAvailable(action) ? action : undefined
    if (['food', 'water', 'marmalade'].includes(action))
      return options.motion && !playback.current && !liveReplay && !selectedId ? action : undefined
    if (selectedId || playback.current || liveReplay || quiet) return
    if (action === 'coffee' && (local || !options.motion || !pair[0])) return
    if (['gather', 'library', 'cloud'].includes(action) && !commandAvailable(action)) return
    if (action === 'campus' && !canVisitCampus()) return
    if (action === 'letterbox' && !(local && loaded && !disconnected && story && chats)) return
    if (action === 'sign' && !shelf) return
    if (action === 'review' && !followed) return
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
    else if (action === 'lift' && lift.shown) lift.toggle()
    else if (action === 'campus') campus.visit()
    else if (action === 'letterbox') openLetterbox()
    else if (action === 'review') openFollowed()
    else if (action === 'sign') shelf.open()
    else runCommand(action)
  }
  camera.bind({
    modal,
    inviteCat: () => useObject('water'),
    select(hit, touch) {
      if (hq.active) return hq.select(hit)
      const action = roomAction(hit)
      if (action !== 'lift') lift.close()
      if (action === 'invite') return peek.pin(pickTag(hit.index))
      if (action) return useObject(action)
      if (decorEditor.active) return
      if (overview) {
        if (hit) {
          const p = floor(hit.level).people[hit.index]
          if (p) {
            if (touch && peek.tap(buildingTag(hit))) return
            enter(p.id)
          } else changeFloor(hit.level)
        }
      } else {
        const i = pair[hit?.index] ? hit.index : -1
        if (touch && peek.tap(pickTag(i))) return
        inspect(i)
      }
    },
  })
  document.addEventListener('keydown', (e) => {
    if (modal.open || e.defaultPrevented || e.isComposing) return
    if (camera.byWindow && e.key === 'Escape') {
      e.preventDefault()
      return camera.direct(false)
    }
    if (quiet && e.key === 'Escape') {
      e.preventDefault()
      quietView(false)
      return
    }
    const command = findDeskShortcut(e)
      ? 'find'
      : conversationShortcut(e) || (options.keys && shortcut(e, playback.current))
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
      if (playback.current) resume()
      else if (overview) {
        toggleBuilding()
        if (!selectedId) $('#building').focus({ preventScroll: true })
      } else dismiss()
    }
  })
  if (!project.simulation)
    watchAbsence(
      storeKey + ':away',
      () => local,
      (visit, switched) => {
        if (visit.awaySince || !switched) {
          arrival = visit
          playback.presented.clear()
        }
        if (local)
          poll().then(() => {
            if (local) updatePanel()
          })
      },
    )
}
async function start() {
  await bindWorkspace(() => options.motion)
  bindDocuments(() => options.motion)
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
  const crewVisit = project.hosted && location.hash === '#crew'
  const rooftopVisit = project.hosted && location.hash === '#observatory'
  const hqVisit = rooftopVisit || (project.hosted && location.hash === '#hq')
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
        ['#home', '#hq', '#observatory', '#crew', '#campus', '#iris', '#portrait', '#marmalade', '#conversation', '#release'].includes(location.hash)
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
  if (hqVisit || crewVisit || irisSample || portraitVisit || catVisit || (project.hosted && request.demoConversation)) {
    postcardView = true
    Object.assign(options, { example: {}, region: 'cascadia', setting: 'hillside' })
  }
  if (project.morning) Object.assign(options, { minute: 515, sky: 'partly', region: 'cascadia' })
  if (project.hosted && project.morning && location.hash === '#firstday')
    practice = firstDay($('#first-day'), updatePanel)
  preferredMotion = options.motion
  options.motion = motionEnabled(preferredMotion, reducedMotion.matches)
  engine = mod.createStudio(canvas)
  engine.setCat(options.cat)
  engine.setDecor(options.decor)
  decorEditor = furnishingEditor({ modal, canvas, engine, refresh: () => invalidate() })
  function approachBuilding() {
    if (resting || modal.open || decorEditor.active || hq?.active) return
    if (!overview) toggleBuilding()
    else engine.building.reset()
    camera.arriving()
    arriveView($('#stage'), true, options.motion)
    invalidate()
  }
  camera = cameraController({
    canvas,
    engine,
    options,
    editing: () => decorEditor.active || hq?.active,
    overview: () => overview,
    inHQ: () => !!hq?.active,
    canTravel: () => !flight && !decorEditor.active && (!modal.open || !!modal.querySelector('#hq-visit')),
    showBuilding() {
      toggleBuilding()
      arriveView($('#stage'), false, options.motion)
    },
    showCampus(atHQ) {
      if (atHQ) modal.querySelector('[data-hq-campus]')?.click()
      else if (canVisitCampus()) campus.zoom()
    },
    enterFloor(next = level) {
      changeFloor(next)
      arriveView($('#stage'), true, options.motion)
    },
    invalidate: () => invalidate(),
  })
  if (!card && saved.rain === true && !saved.sky && !config.display?.sky) options.sky = 'rain'
  landscape = landscapeController({
    options,
    modal,
    sheet,
    sound,
    remember,
    loadView: (region) => engine.loadView(region),
    changeGround(ground, region) {
      campus?.remember(region, floorCount())
      // Headquarters keeps its own grounds through a change of season.
      engine.changeSeason(ground, region, hq?.active || hqFoot?.active ? undefined : footprint(floor().plan))
    },
    looks: {
      // Only offices this computer already knows. Nothing is read until the
      // picture is opened.
      read: async () => (project.hosted ? demoLooks() : project.explicit && (await window.gardenDesktop?.looks?.())) || [],
      wear,
    },
    resting: () => resting,
    invalidate: () => invalidate(),
  })
  landscape.refresh()
  const beforeSwitch = () => saveQueue
  campus = campusView({
    project,
    desktop: window.gardenDesktop,
    sheet,
    canvas,
    engine,
    beforeSwitch,
    headquarters: () => visitHeadquarters(true),
    building: approachBuilding,
    currentDesign: () => ({ region: options.region, floors: floorCount() }),
    refresh: () => invalidate(),
    motion: () => options.motion,
    live: () =>
      local &&
      !disconnected &&
      story && {
        at: Date.now(),
        waiting: story.needs.length,
        working: sessions.filter(
          (p) => projectWorker(p) && !isSubagent(p) && !['waiting', 'stale', 'end', 'idle', 'error'].includes(p.type),
        ).length,
      },
  })
  const guest = receptionGuest({
    modal, chats, available: driveAvailable, refresh: () => hq?.refreshVisitor(),
    appearance(session) {
      const spot = locate(session)
      if (spot?.p?.presence?.kind !== 'conversation') return
      return { name: spot.p.name, look: floor(spot.level).plan.looks[spot.index] }
    },
  })
  // The same desk opens beside the department's room from above, and as a
  // sheet for someone standing in it.
  function hqAction(department, panel = hq.panel, back = hq.dismiss) {
    const example = !driveAvailable()
    const portraits = engine.castPortraits
    function board() {
      runCommand('board')
    }
    if (department === 0) return headquartersDesk({
      sheet, modal, chats, home, example, available: driveAvailable, panel,
      project: project.name, git: !!project.git, portraits,
      resident: () => iris.person(), visitResident: (card) => iris.open(card),
      request: conversationRequest, board, invite: guest.invite,
      desktop: commandAvailable('findOffice') ? window.gardenDesktop : null, beforeSwitch,
      findOffice: commandAvailable('findOffice') ? () => runCommand('findOffice') : null,
    })
    if (department === 1) return board()
    if (department === 2) return peoplePractice({ sheet: panel, example, portraits, back })
    if (department === 3) {
      if (!example) return iris.open()
      if (project.hosted) {
        panel('Release watch', '<div class="hq-watch">' + briefMarkup(true) + '</div>')
        const watch = modal.querySelector('.hq-watch')
        import('./release-example.js').then(({ exampleWatch }) => {
          if (watch.isConnected && modal.open) releaseBrief(watch, { example: true, watch: exampleWatch() })
        }).catch(() => { watch.textContent = 'The example could not load. Try again from the terrace.' })
      } else panel('Observatory', '<p>Look for Iris in a connected project to set up a release or research watch.</p>')
      return
    }
    runCommand(department)
  }
  hq = headquartersVisit({
    canvas, modal, sheet, engine, options, landscape, use: hqAction, refresh: () => invalidate(),
    visitor: guest.visitor, followVisitor: guest.followVisitor,
    campus: project.hosted || window.gardenDesktop?.campus ? () => campus.open() : undefined,
    stepIn: (floor) => walk.enter({ id: 'hq', floor }),
  })
  hqFoot = headquartersOnFoot({
    engine, landscape, options, run: runCommand, invalidate: () => invalidate(),
    open: (department) => hqAction(
      department,
      (title, html) => sheet(title, '<section class="hq-panel hq-on-foot">' + html + '</section>'),
      () => modal.close(),
    ),
  })
  walk = walkMode({
    canvas,
    stage: $('#stage'),
    engine,
    options,
    office: {
      available: canStepInside,
      level: () => (hqFoot.active ? hqFoot.level : level),
      floors: () => (hqFoot.active ? hqFoot.floors() : office.floors.map((f) => f.plan.name)),
      building: () => (hqFoot.active ? 'Headquarters · ' : ''),
      ways: () =>
        hqFoot.active
          ? [{ title: 'Your office', verb: 'Go back to your office' }]
          : commandAvailable('hq') ? [{ id: 'hq', title: 'Headquarters', verb: 'Take the boat to headquarters' }] : [],
      travel(id, floor) {
        if (id) hqFoot.enter(floor)
        else hqFoot.leave()
        $('#labels').hidden = hqFoot.active
      },
      clock: () => $('#clock').textContent,
      linked: () => !(local && disconnected),
      people: () => {
        const asking = peopleWaiting()
        const away = hqFoot.active
        const workers = office.floors.flatMap((f, level) =>
          f.people.flatMap((p, index) =>
            p ? [{ away, id: p.id, name: p.name, level, index, ask: asking.includes(p.id), detail: headline(p), usual: !news(p) && !['error', 'stale', 'waiting', 'dependency'].includes(observedType(p)) }] : [],
          ),
        )
        return away ? [...hqFoot.hosts(), ...workers] : workers
      },
      waiting: peopleWaiting,
      selected: () => selectedId,
      occupied: () => modal.open || !!home?.terminal?.open || !!selectedId || peek.active || !!document.querySelector('.ws-window[open]'),
      visit: (id) => (hqFoot.active && hqFoot.visit(id)) || (selectedId !== id && visitDesk(id, false)),
      focusVisit,
      changeFloor: (n) => (hqFoot.active ? hqFoot.changeFloor(n) : changeFloor(n)),
      describe: insideTitle,
      use: useInside,
      hands: () => skinTone(options.walk?.hands),
      prefs: () => options.walk,
      prefer: (patch) => {
        options.walk = walkPrefs({ ...options.walk, ...patch })
        remember('walk')
        invalidate()
      },
      dismiss,
      saveView: () => (visitOrigin?.level === level ? visitOrigin.view : engine.saveView()),
      grounds: (on) =>
        engine.changeSeason(landscape.air.ground, landscape.air.region, footprint(floor().plan, on)),
      invalidate: () => invalidate(),
    },
  })
  views = viewPicker({
    toggleBuilding, changeFloor, headquarters: visitHeadquarters,
    inside: { available: canStepInside, enter: stepInside },
    campus: canVisitCampus() ? campus.visit : undefined,
  })
  shelf = bindProjects({ project, sheet, catalog: () => conversationRequest({ action: 'catalog' }), title: $('#projectTitle'), beforeSwitch, showCampus: campus.open, showHQ: visitHeadquarters })
  if (project.explicit && !project.simulation && window.gardenDesktop?.office) {
    const named = (name) => {
      project.title = name
      document.title = name ? name + ' · Garden Office' : 'Garden Office'
      if (loaded) updatePanel()
      else label('#projectTitle', name || project.name)
    }
    // The bridge answers once this window is the open office. Don't wait for it.
    window.gardenDesktop.office().then((office) => office?.name && named(office.name)).catch(() => {})
    window.addEventListener('garden-office-named', ({ detail }) => named(detail.name))
  }
  if (!project.hosted && !project.simulation && (project.explicit || window.gardenDesktop?.chooseProject)) {
    introduction = arrivalGuide({
      invite: $('#arrival-invite'), project, portrait: engine.castPortraits[0],
      sheet, modal, desktop: window.gardenDesktop, chats, practice: practiceChat,
      beforeSwitch, available: driveAvailable, visitExample: () => source(false),
      canPractice: () => !local || (sessions.every(p => p.resident) && !chats.count),
      finished: () => options.visitedOffice,
      remember() {
        options.visitedOffice = true
        remember(project.explicit ? 'visitedOffice' : undefined)
      },
    })
  }
  home = homeTools({
    project, modal, sheet, beforeSwitch,
    restage: () => { if (project.hosted && !local && !playback.current) sync() },
    portrait: () => engine.castPortraits[0],
    manual: () => project.explicit ? chats.bring() : introduction?.open(),
    busy: () => !!document.querySelector('#conversation:not([hidden]) .cv-confirm') || !!chats.requestTarget(),
    changed: () => invalidate(),
    context: () => ({
      office:project.title || project.name,region:options.region,selected:selectedId,
      folder:chats.person(selectedId)?.workspace || '',
      name: (id) => locate(id)?.p?.name,
      recipients:driveAvailable() ? [{ id:'maya', name:'Maya' }, ...chats.terminalRecipients()] : [],
    }),
    async draft({id,text}) {
      if (!driveAvailable()) return false
      if (id === 'maya') { await chats.askMaya({draft:text}); return true }
      return chats.draftForDesk(id,text)
    },
    visit(row) {
      const id = project.hosted ? office.floors.flatMap((f) => f.people).find((p) => p?.name === row.name)?.id : row.session
      if (id && locate(id)) return visitDesk(id,true)
      if (row.recent && driveAvailable()) return chats.reviewRecent(row.recent)
      if (project.hosted) sheet('Sample desk', '<p>' + esc(row.name) + ' · ' + esc(row.role) + '</p><p>This is a fictional placement. No provider is connected.</p>')
      else if (driveAvailable()) chats.list()
    },
  })
  source(project.explicit || worksHere())
  landscape.update()
  bind()
  window.gardenDesktop?.onResting?.(setResting)
  window.gardenDesktop?.onApproach?.(approachBuilding)
  companion.bind(window, document.documentElement)
  // Everything beside the picture already works while the first one is readied.
  let ready = false
  invalidate = watchCanvas(canvas, (...frame) => {
    if (!ready) return 0
    const requested = draw(...frame)
    const rate = home?.terminal?.expanded && requested > 12 ? 12 : requested
    engine.paced(rate)
    return rate
  })
  const show = () => {
    ready = true
    $('#loading').hidden = true
    invalidate()
  }
  engine.readyPicture(() => draw(0, true, false)).then(show, show)
  if (project.hosted && history.state?.building === location.hash) {
    history.replaceState(null, '', location.href)
    approachBuilding()
  } else if (project.hosted && location.hash === '#campus') campus.open()
  if (crewVisit) runCommand('board', true)
  if (rooftopVisit) hq.open(3)
  else if (hqVisit) visitHeadquarters()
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
    if (project.hosted && location.hash === '#home' && !modal.open) home?.open()
    if (project.hosted && project.inside && local && !modal.open && !selectedId) tour(false, true)
  })
  setInterval(landscape.update, 30000)
  setInterval(() => {
    const now = new Date()
    if (
      overview ||
      walk.active ||
      selectedId ||
      camera.byWindow ||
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
      playback.current ||
      liveReplay ||
      $('#gather').disabled ||
      (local && offerStory()) ||
      (local && sessions.some((p) => pressing(p)))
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
