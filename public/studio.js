import { request } from './api.js'
import { journal, journalMarkup } from './journal.js'
import { dress, roster } from './roster.js'
import { openConnections } from './connections.js'
import { showPlan } from './planning.js'

import { locations, skies, climate, passingLight } from './climate.js'
import { profile } from './profile.js'
import { buildOffice, transitions, recap, combine, exchange } from './work.js'
import { rideSeconds, dimensions, capacityOf, zones, zoneNames, sampleRoles } from './architect.js'
import icons from './icons.js'
import { timeLabel, currentSeason, activity, hosts } from './core.js'
import { dist } from './blocking.js'
const $ = (s) => document.querySelector(s)
const $$ = (s) => document.querySelectorAll(s)
const esc = (s) => String(s).replace(/[<>&"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const icon = (id, n = 17) =>
  `<svg width="${n}" height="${n}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${icons[id] || ''}</svg>`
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
const defaults = {
  minute: null,
  season: 'Auto',
  setting: 'hillside',
  tags: true,
  weather: true,
  region: 'cascadia',
  sky: 'auto',
  loop: true,
  illustrate: true,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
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
  last = 0,
  dirty = true
let director = false,
  settle = 0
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

let overview = false,
  selectedId = null,
  flight = null,
  returnable = new Set()
const controller = () => (overview ? engine.building : engine)
function locate(id) {
  if (!id) return
  for (const [level, f] of office.floors.entries()) {
    const index = f.people.findIndex((p) => p?.id === id)
    if (index !== -1) return { level, index, p: f.people[index], seat: f.base + index + 1 }
  }
}
function dismiss() {
  selectedId = null
  label('#returnStatus', '')
  camera(-1)
  updatePanel()
}
function inspect(index) {
  if (standup || liveReplay) {
    camera(index === person ? -1 : index)
    return
  }
  const p = pair[index]
  if (!p || p.id === selectedId) {
    dismiss()
    return
  }
  selectedId = p.id
  label('#returnStatus', '')
  camera(index)
  updatePanel()
  $('aside').scrollTop = 0
}
function enter(id, instant = false) {
  const dest = locate(id)
  if (!dest) return
  if (overview && options.motion && !instant) {
    flight = { id, progress: 0 }
    dirty = true
    return
  }
  if (overview || level !== dest.level) changeFloor(dest.level)
  const fresh = locate(id)
  if (fresh?.level === level) {
    inspect(fresh.index)
    if (instant && options.motion) engine.arriveAtWindow()
  }
}
function toggleBuilding() {
  if (overview) {
    changeFloor(level)
    return
  }
  selectedId = null
  standup = liveReplay = null
  overview = true
  engine.building.reset()
  camera(-1)
  sync()
  $('aside').scrollTop = 0
}
function zoom(factor) {
  if (!overview && factor < 1 && $('#percent').textContent === '75%') toggleBuilding()
  else controller().zoomBy(factor)
}
function showContext() {
  const selected = locate(selectedId)
  const panel = $('#profile')
  panel.hidden = !selected
  $('#people').hidden = !!selected || overview
  $('#labels').hidden = overview
  $('#windows').hidden = $('#directory').hidden = !overview
  $('#building').setAttribute('aria-pressed', String(overview))
  $('#building').title = overview ? 'Back to floor' : 'Whole building'
  if (selected || overview) for (const node of $$('#stories,#observations,#gather')) node.hidden = true
  if (selected) {
    const { p, index, seat } = selected
    panel.innerHTML = profile({
      p,
      index,
      seat,
      level,
      zone: floor().plan.zones[index],
      portrait: engine.portraits[index],
      office,
      local,
      updates,
      disconnected,
      desktopReturn: project.windows,
      canReturn: returnable.has(p.history?.at(-1)?.session),
    })
  } else {
    panel.replaceChildren()
    label('#returnStatus', '')
  }
  for (const arrow of $$('.floorControls [data-act]')) arrow.hidden = overview
  if (!overview) return
  $('#player').hidden = $('button[data-act=director]').hidden = true
  label('#floor', floorCount() + (floorCount() === 1 ? ' floor' : ' floors'))
  label('#studioName', 'Whole building')
  const btns = []
  const rows = office.floors.map(({ people, plan, base }, i) => {
    const desks = people
      .map((p, j) => {
        if (!p) {
          btns.push('<span hidden></span>')
          return ''
        }
        const needs = p.type === 'waiting' && !disconnected
        const attr = `data-peer="${esc(p.id)}" title="Floor ${i + 1} · Desk ${base + j + 1}"`
        const state = local
          ? disconnected
            ? 'Offline'
            : needs
              ? 'Needs you'
              : activity[p.type]
          : zoneNames[plan.zones[j]]
        btns.push(
          `<button class="label ${needs ? 'ask windowAsk' : ''}" ${attr}>${esc(p.name)}${needs ? ' · Needs you' : ''}</button>`,
        )
        return `<button class="directoryDesk ${needs ? 'ask' : ''}" ${attr}><small>${twoDigits(base + j + 1)}</small><span>${esc(p.name)}</span><small>${esc(state)}</small></button>`
      })
      .join('')
    return `<button class="directoryFloor" data-level="${i}"><b>${twoDigits(i + 1)} · ${esc(plan.name)}</b>${icon('chevron-right')}</button>${desks || '<small>Open desks</small>'}`
  })
  $('#windows').innerHTML = btns.join('')
  $('#directory').innerHTML =
    `<p>${local && disconnected ? 'Feed unavailable. Showing last known desks.' : 'Choose a window to visit a desk.'}</p>` +
    rows.reverse().join('') +
    (local ? secondary('connect', 'Connect a host', 'monitor') : '')
}
function drawBuilding(dt) {
  if (!modal.open && options.motion) elapsed += dt
  if (flight) {
    if (modal.open || !locate(flight.id)) flight = null
    else if (!options.motion || (flight.progress += dt / 0.58) >= 1) {
      const id = flight.id
      flight = null
      enter(id, true)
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
    flight,
    disconnected: local && disconnected,
  })
  if (!result) return
  const buttons = $('#windows').children
  result.labels.forEach(({ left, top, wide }, i) => {
    const tag = buttons[i]
    if (!tag?.dataset.peer) return
    tag.hidden =
      !options.tags ||
      !!flight ||
      wide < 66 ||
      top < 36 ||
      top > canvas.clientHeight ||
      left < 15 ||
      left > canvas.clientWidth - 15
    tag.style.maxWidth = Math.max(62, wide - 6) + 'px'
    tag.style.transform = `translate(${left}px,${top}px) translate(-50%,-50%)`
  })
  label('#percent', Math.round(result.zoom * 100) + '%')
  dirty = false
}
async function returnHost(session = locate(selectedId)?.p.history?.at(-1)?.session) {
  const id = selectedId
  const out = modal.open && $('#journalStatus') ? '#journalStatus' : '#returnStatus'
  if (!local || !session || !returnable.has(session) || disconnected) return
  let selected = false
  try {
    const res = await request('api/return', {
      method: 'POST',
      headers: { 'X-Garden': 'return', 'Content-Type': 'application/json' },
      body: JSON.stringify({ session }),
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
function connect(host = 'claude') {
  openConnections({
    api,
    sheet,
    project,
    host,
    esc,
    icon,
    getEvents: () => (disconnected ? null : historyLog),
  })
}
function floorScenes() {
  const keys =
    pair.filter(Boolean).length > 1
      ? [floor().plan.floor ? 'board' : 'visit', 'review', 'coffee', 'read']
      : ['coffee', 'read']
  if (!local && floorCount() > 1) keys.push('lift')
  return Object.fromEntries(keys.map((key) => [key, actions[key]]))
}
function floorMenu() {
  sheet(
    'Choose a floor',
    office.floors
      .map(({ plan, people }, i) => {
        const names = people.filter(Boolean).map((p) => p.name)
        return `<button class="clip ${level === i ? 'on' : ''}" data-level="${i}"><span>${twoDigits(i + 1)}</span><div><b>${plan.name}${people.some((p) => p?.type === 'waiting') ? ' · Needs you' : ''}</b><small>${esc(names.join(' · ') || 'Open desks')}</small></div>${icon(level === i ? 'check' : 'chevron-right')}</button>`
      })
      .join(''),
  )
}
function remember() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(options))
  } catch {}
}
function persist(settings) {
  if (!local) {
    options.example = settings
    remember()
    return
  }
  if (JSON.stringify(settings) === JSON.stringify(prefs.studio)) return
  prefs.studio = settings
  saveQueue = saveQueue
    .then(async () => {
      const r = await request('api/studio', {
        method: 'POST',
        headers: { 'X-Garden': 'preferences', 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
        keepalive: true,
      })
      if (!r.ok) throw Error()
    })
    .catch(() => {
      notice = 'Layout could not be saved.'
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
  pair = floor().people
  const plan = floor().plan
  const key = JSON.stringify(plan)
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
  const dest = locate(selectedId)
  if (!dest && selectedId) {
    selectedId = null
    camera(-1)
  }
  level = dest?.level ?? Math.min(level, floorCount() - 1)
  if (!local || loaded || (reset && settings !== prefs.studio && settings.roles)) persist(office.settings)
  rebuild(reset)
  if (dest && person !== dest.index) camera(dest.index)
}
function changeFloor(n, touring = false) {
  const exterior = overview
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
  direct(following && !isFeed())
  dirty = true
  updatePanel()
}
function direct(enabled) {
  director = enabled
  $('button[data-act=director]').setAttribute('aria-pressed', String(enabled))
  dirty = true
}
function camera(who) {
  direct(false)
  person = who
  if (who < 0) engine.reset()
  else engine.followActor(who)
  $$('[data-person]').forEach((b) => b.classList.toggle('on', +b.dataset.person === who))
  dirty = true
}
function season() {
  return options.season === 'Auto' ? currentSeason(new Date().getMonth()) : options.season
}
function minutes() {
  const d = new Date()
  return options.minute ?? 60 * d.getHours() + d.getMinutes()
}
function environment() {
  const time = minutes(),
    s = season()
  refreshClimate()
  engine.changeSeason(air.ground, air.region, footprint(floor().plan))
  label('#place', locations[air.region])
  $('#light').title = locations[air.region] + ' · ' + air.condition + ' · ' + s
  if ($('#forecast')) label('#forecast', air.condition)
  label('#season', s)
  label('#clock', timeLabel(time))
  $('#sun').innerHTML = icon(
    time >= 1000 || time < 450 ? 'moon' : time >= 930 ? 'sunset' : time < 555 ? 'sunrise' : 'sun',
    19,
  )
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
  dirty = true
}

const isFeed = () => !!standup || (local && !liveReplay)
const secondary = (id, title, symbol = '') =>
  `<button class="secondary" data-act="${id}">${symbol ? icon(symbol) : ''}${title}</button>`
function updatePanel() {
  const feed = isFeed()
  label('#floor', 'Floor ' + twoDigits(level + 1) + ' of ' + twoDigits(floorCount()))
  label('#studioName', floor().plan.name)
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
  $('#gather').disabled = !office.floors.some((f) => f.people.some(Boolean))
  label('#projectTitle', project.hosted ? 'Canopy · Demo' : local ? project.name : 'Canopy')
  $('#simulation').hidden = !local || !project.simulation
  if (project.simulation) label('#local', project.hosted ? 'Guided demo' : 'Simulation')
  $('#clips').innerHTML = Object.entries(floorScenes())
    .map(
      ([key, [name, desc, symbol]]) =>
        `<button class="clip ${kind === key ? 'on' : ''}" data-clip="${key}" aria-pressed="${kind === key}"><span>${icon(symbol, 19)}</span><div><b>${name}</b><small>${desc}</small></div>${icon(key === kind ? 'circle-dot' : 'chevron-right', 16)}</button>`,
    )
    .join('')
  $('#labels').innerHTML = pair
    .map(
      (p, i) =>
        `<button class="label ${p?.id === selectedId ? 'on' : ''} ${p?.type === 'waiting' ? 'ask' : ''}" data-person="${i}" ${!p || !options.tags ? 'hidden' : ''}>${esc(p?.name ?? '')}</button>`,
    )
    .join('')
  $('#people').innerHTML = pair
    .map((p, i) => {
      if (!p) return ''
      const desc = [hosts[p.host], p.model, activity[p.type]].filter(Boolean).join(' · ')
      return `<button title="${esc('Desk ' + (floor().base + i + 1) + ' · ' + (zoneNames[floor().plan.zones[i]] ?? 'Visitor') + ' · ' + desc)}" class="person ${p.type === 'waiting' ? 'ask' : ''} ${person === i ? 'on' : ''}" data-person="${i}"><img class="portrait" src="${engine.portraits[i]}" alt=""><span><b>${esc(labelAt(p))}</b><small class="${local ? 'hostInfo' : ''}" id="state${i}"></small></span><span class="pip"></span></button>`
    })
    .join('')
  bubbles()
  const box = $('#observations')
  if (standup) {
    const { rows, index } = standup
    const row = rows[index]
    box.innerHTML = `<h2>Standup · ${index + 1} of ${rows.length}</h2><b>${esc(row.name)} · Desk ${row.seat}</b><small>${esc(row.source)} ${row.at ? clockText(row.at) : ''}</small><p class="note">${esc(row.text)}</p><div class="duo">${secondary('advance', 'Next') + secondary('leave', 'End tour')}</div>`
  } else if (local || liveReplay) {
    const link = visibleLink()
    const child = pair.find((p) => p?.parent && pair.some((q) => q?.id === p.parent))
    const inspect = pair.some(Boolean) ? secondary('signals', 'Signals', 'history') : ''
    box.innerHTML = liveReplay
      ? `<h2>Illustration · ${actions[kind][0]}</h2><p>${esc(liveReplay.source)} · ${clockText(liveReplay.at)}. Movements are staged.</p>${liveReplay.trip ? '<p>' + esc(liveReplay.a.name) + ' · Floor ' + (liveReplay.a.level + 1) + ' → ' + esc(liveReplay.b.name) + ' · Floor ' + (liveReplay.b.level + 1) + '</p>' : ''}${secondary('feed', local ? 'Return to live view' : 'End visit')}`
      : `<h2>${disconnected ? 'Feed unavailable' : office.occupied.size + ' seated · ' + sessions.length + ' recent'}</h2>
   <div class="duo">${inspect}${secondary('updates', 'Updates' + (updates.length ? ' · ' + updates.length : ''), 'messages-square')}</div>
   ${link ? secondary('follow', 'Follow ' + esc(link.a.name) + ' → ' + esc(link.b.name) + ' · F' + (link.b.level + 1), 'layers') : ''}
   ${sessions.length ? secondary('desks', 'Assign desks', 'layers') : ''}
   ${child ? secondary('handoff', 'Illustrate parent link') : ''}
   <p>${esc(notice || (waiting ? 'A session needs you. Respond in its original app.' : sessions.length ? 'Questions and approvals stay in the original app.' : 'Connect Claude Code or Codex, then start a session in your usual app.'))}</p>
   ${secondary('connect', 'Connect a host', 'monitor')}`
  }
  showContext()
  if (project.simulation) for (const el of document.querySelectorAll('[data-act=connect]')) el.hidden = true
  refreshJournal()
  controls()
  dirty = true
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
  const event = exchange(building, scene, now)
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
  const now = Date.now()
  for (const [i, tag] of Array.from($$('#labels .label')).entries()) {
    const p = pair[i]
    if (!p) continue
    const event = connections.find((e) => e.expires > now && (e.from === p.id || e.to === p.id))
    const show = event && p.type !== 'waiting' && !standup
    tag.classList.toggle('message', !!show)
    let value = labelAt(p)
    if (show) {
      const sent = event.from === p.id,
        other = sent ? event.b : event.a
      const verb = {
        deliver: 'Handoff',
        brief: 'Briefing',
        review: 'Review',
        visit: event.source.includes('reply') ? 'Reply' : 'Request',
      }[event.kind]
      value = event.finishedBetweenPolls
        ? event.finishedBetweenPolls + ' finished'
        : verb + (sent ? ' → ' : ' ← ') + other.name + (event.across ? ' · F' + (other.level + 1) : '')
    }
    if (tag.textContent !== value) {
      tag.textContent = value
      dirty = true
    }
  }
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
  if (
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
  liveReplay = null
  standup = null
  sync(config(), true)
  pump()
}
let polling = null,
  pollTimer
function poll() {
  if (polling) return polling
  clearTimeout(pollTimer)
  polling = readActivity().finally(() => {
    polling = null
    if (!project.hosted) pollTimer = setTimeout(poll, document.hidden ? 10000 : 2400)
  })
  return polling
}
function simCard(step) {
  const card = $('#simulation')
  if (card.dataset.step === String(step.index)) return
  card.dataset.step = step.index
  card.innerHTML = `<div class="eyebrow">Simulation · ${step.index + 1} of ${step.total}</div><p>${esc(step.text)}</p><button data-act="step">${esc(step.action)} ${icon('chevron-right', 15)}</button>`
}
async function simulate() {
  const button = $('#simulation button')
  if (!button || button.disabled) return
  button.disabled = true
  try {
    const res = await request('api/advance?from=' + $('#simulation').dataset.step, {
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
async function readActivity() {
  try {
    const [feed, links] = await Promise.all([api('activity'), local ? api('return').catch(() => null) : null])
    if (feed.simulation) simCard(feed.simulation)
    const notes = feed.notes ?? updates
    const history = feed.events
    const reviewChanged = feed.reviewed && feed.reviewed.at > review.at
    if (reviewChanged || (!history.length && !notes.length && feed.reviewed)) review = feed.reviewed
    const nextReturn = new Set(links?.sessions ?? [])
    const linkChange =
      nextReturn.size !== returnable.size || [...nextReturn].some((id) => !returnable.has(id))
    returnable = nextReturn
    const rows = roster(history, prefs, project.simulation ? history.at(-1)?.at : undefined)
    const changed =
      reviewChanged ||
      JSON.stringify(historyLog) !== JSON.stringify(history) ||
      linkChange ||
      disconnected ||
      !loaded ||
      JSON.stringify(rows) !== JSON.stringify(sessions) ||
      JSON.stringify(notes) !== JSON.stringify(updates)
    const events = loaded && local ? transitions(sessions, rows, notes, updates) : []
    sessions = rows
    historyLog = history
    updates = notes
    if (changed && modal.open && $('#notes')) $('#notes').innerHTML = updateList()
    loaded = true
    disconnected = false
    if (local) {
      if (changed) notice = feed.notes ? '' : 'Local updates unavailable.'
      if (changed && standup) refreshJournal()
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
        if (liveReplay || (standup && changed)) {
          const attention = rows.find((p) => p.type === 'waiting')
          if (attention && office.assigned[attention.id])
            level = Math.floor((office.assigned[attention.id] - 1) / office.capacity)
          liveReplay = null
          standup = null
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
            ([n, p]) => p.type === 'idle' && Date.now() - p.at >= 120000 && config().pins?.[n] !== p.id,
          )
          if (changed || freed) sync()
          pump()
        }
      }
    }
  } catch (error) {
    console.warn(error)
    if (!disconnected && local) {
      liveReplay = null
      standup = null
      playing = false
      disconnected = true
      rebuild(true)
      if (selectedId) camera(locate(selectedId)?.index ?? -1)
    }
  }
}
function source(useLocal) {
  overview = false
  flight = null
  selectedId = null
  connections = []
  local = useLocal
  standup = null
  level = 0
  liveReplay = null
  notice = ''
  pending = []
  sync(config(), true)
}
function advance() {
  const row = standup.rows[++standup.index]
  if (!row) {
    resume()
    return
  }
  standup.delay = Math.max(5, Math.min(22, row.text.length / 14))
  if (level !== row.level) changeFloor(row.level, true)
  camera(row.index)
  updatePanel()
}
function tour() {
  const rows = recap(office, updates, !local)
  if (!rows.length) return
  standup = { rows, index: -1 }
  liveReplay = null
  playing = false
  advance()
}
function draw(wall) {
  requestAnimationFrame(draw)
  if (document.hidden) {
    last = 0
    return
  }
  if (wall - last < 1000 / 61 && !dirty) return
  const dt = last ? Math.min(0.08, (wall - last) / 1000) : 0
  last = wall
  if (standup && !modal.open && options.motion && (standup.delay -= dt) <= 0) advance()
  const feed = isFeed()
  if (dirty) settle = wall + 1200
  if (overview) {
    if (dirty || flight || (!modal.open && options.motion)) drawBuilding(dt)
    return
  }
  if (wall > settle && (modal.open || !(feed ? options.motion : playing)) && !dirty) return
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
  if (options.motion && (active || (feed && !modal.open))) elapsed += dt * (feed ? 1 : speed)
  const result = engine.render({
    t,
    dt,
    now: feed ? elapsed : t,
    ambientTime: elapsed,
    minutes: minutes(),
    trip: liveReplay?.trip ?? 0,
    destination: liveReplay?.destination,
    live: local && options.illustrate && !standup && !liveReplay && !disconnected,
    connections,
    observed: feed ? pair.map((p) => p?.type) : null,
    speaker: standup?.rows[standup.index]?.index,
    occupied: pair,
    rain: air.rain,
    setting: options.setting,
    level,
    weather: options.weather,
    air: atmosphere(),
    instant: !options.motion,
    quiet: !options.motion,
    director,
  })
  const tags = $$('#labels .label')
  const placed = []
  result.labels.forEach(({ left, top, opacity }, i) => {
    const tag = tags[i]
    if (!pair[i]) return
    while (
      placed.some(
        ([x, y]) => Math.abs(x - left) < (canvas.clientWidth < 530 ? 50 : 82) && Math.abs(y - top) < 25,
      )
    )
      top -= 26
    if (opacity > 0.15) placed.push([left, top])
    tag.style.opacity = String(opacity)
    tag.style.pointerEvents = opacity < 0.2 ? 'none' : ''
    tag.style.transform = `translate(${left.toFixed(1)}px,${top.toFixed(1)}px) translate(-50%,-100%)`
    if (!$('#state' + i)) return
    const actor = result.actors[i]
    const state = local
      ? [hosts[pair[i].host], pair[i].model].filter(Boolean).join(' · ') + ' · ' + activity[pair[i].type]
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
    const caption = ['At the desks', 'On the way', captions[kind], 'Heading back', 'At the desks'][
      result.stage
    ]
    const docked = liveReplay?.trip && kind !== 'lift' && t < 1.8
    label(
      '#phase',
      liveReplay?.destination && t >= duration - rideSeconds ? captions.lift : docked ? 'Arriving' : caption,
    )
    label('#timer', fmt(t) + ' / ' + fmt(duration))
  }
  label('#percent', Math.round(result.zoom * 100) + '%')
  dirty = false
}

const range = (id, title, min, max, step, value) =>
  `<label class="formrow">${title}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><output>${display(id, value)}</output></label>`
function display(id, v) {
  return id === 'hour' ? timeLabel(v) : Number(v).toFixed(id === 'deskShift' ? 2 : 1) + ' m'
}
const check = (id, title, val) =>
  `<label class="formrow">${title}<input id="${id}" type="checkbox" ${val ? 'checked' : ''}></label>`
function sheet(title, body) {
  label('#heading', title)
  $('#contents').innerHTML = body
  if (!modal.open) modal.showModal()
}

function roleRows(roles, recommendation) {
  return roles
    .map(
      (zone, i) =>
        `<label class="role"><span>${i + 1} · ${esc(recommendation?.roles[i].title ?? ((office.settings.roles[i] === zone && office.settings.titles?.[i]) || 'Desk'))}${recommendation ? '<small>' + esc(recommendation.roles[i].reason) + '</small>' : ''}</span><select data-title="${esc(recommendation?.roles[i]?.title ?? (office.settings.roles[i] === zone ? office.settings.titles?.[i] || '' : ''))}" data-zone="${i}">${zones.map((z) => `<option value="${z}" ${zone === z ? 'selected' : ''}>${zoneNames[z]}</option>`).join('')}</select></label>`,
    )
    .join('')
}
function layout(reset = false) {
  const v = reset ? dimensions(local ? project.id : 'canopy', level, 4) : floor().plan
  const roles = reset ? (local ? [] : sampleRoles) : office.settings.roles
  sheet(
    'Office layout',
    `<p>${local ? 'Plan your project or leave desks unreserved to follow active sessions.' : 'Try a new layout for the example office.'} Resizing applies to all floors.</p>
 ${range('width', 'Width', 9.6, 17.6, 0.2, v.width)}
 ${range('depth', 'Depth', 7.6, 12.6, 0.2, v.depth)}
 ${range('deskShift', 'Front bay', -0.28, 0.28, 0.14, v.deskShift)}
 ${check('glass', 'Glass study', reset ? true : (config().glass ?? true))}
 ${check('garden', 'Planter or drafting table', v.garden)}
 <h2>Team plan</h2>
 <label class="role">${local ? 'Reserved desks' : 'People'}<input type="number" id="count" min="${local ? 0 : 1}" max="50" value="${roles.length}"></label>
 <div class="duo">${secondary('suggest', 'Suggest team') + secondary('recommend', 'Fit roles to size')}</div>
 <small id="reason">${local && !project.simulation ? 'Suggestions use local Git history and recent activity labels. This never starts a session.' : 'Suggestions use example history.'}</small>
 <div id="proposal"></div><div id="roles">${roleRows(roles)}</div><div class="sticky"><strong id="estimate"></strong>
 <button class="primary" data-act="apply">Apply layout</button></div>${secondary('default', 'Preview defaults')}`,
  )
  estimate()
}
const selectedRoles = () => Array.from($$('[data-zone]'), (e) => e.value)
function estimate() {
  const count = $('#count').valueAsNumber
  const cap = capacityOf($('#width').valueAsNumber, $('#depth').valueAsNumber)
  const valid = $('#count').value && $('#count').checkValidity()
  const total = Math.ceil(Math.max(1, count, ...office.occupied.keys()) / cap)
  label(
    '#estimate',
    valid
      ? cap + ' desks per floor · ' + total + (total === 1 ? ' floor' : ' floors')
      : 'Choose a whole number up to 50',
  )
  $('[data-act=apply]').disabled = !valid
  if (valid && selectedRoles().length !== count) {
    $('#proposal').replaceChildren()
    const roles = selectedRoles()
    $('#roles').innerHTML = roleRows(
      Array.from({ length: count }, (_, i) => roles[i] ?? sampleRoles[i] ?? 'studio'),
    )
  }
}
async function suggest(auto) {
  const reason = $('#reason')
  const size = auto ? 'auto' : $('#count').valueAsNumber
  if (!auto && (!Number.isInteger(size) || size < 1 || size > 50)) {
    reason.textContent = 'Choose 1–50 desks first.'
    return
  }
  reason.textContent = 'Checking the change history…'
  try {
    const rec = await api('plan?refresh&size=' + size + (local ? '' : '&sample=1'))
    if (!reason.isConnected) return
    reason.textContent = rec.reason
    $('#count').value = rec.count
    $('#roles').innerHTML = roleRows(
      rec.roles.map((r) => (r.room === 'front' ? 'intake' : r.room)),
      rec,
    )
    estimate()
    showPlan($('#proposal'), rec, local && !project.hosted)
  } catch {
    reason.textContent = 'Could not read the team plan.'
  }
}
function assignDesks() {
  sheet(
    'Assign desks',
    `<p>Pin a recent session to keep it here, even after it finishes. Automatic seating frees desks after two idle minutes. Host seat numbers take priority over automatic placement.</p>${pair
      .map((p, i) => {
        const n = floor().base + i + 1
        return `<label>Desk ${n} · ${zoneNames[floor().plan.zones[i]]}<select data-desk="${n}"><option value="">Automatic ${p ? '· ' + esc(p.name) : ''}</option>${sessions.map((q) => `<option value="${esc(q.id)}" ${config().pins?.[n] === q.id ? 'selected' : ''}>${esc(q.name)} · ${hosts[q.host]} · ${q.seat ? '#' + q.seat : q.id.slice(0, 5)} · ${activity[q.type]}</option>`).join('')}</select></label>`
      })
      .join('')}<button class="primary" data-act="pin">Save assignments</button>`,
  )
}
function updateList() {
  if (!updates.length) return '<li><p>No updates yet.</p></li>'
  return updates
    .slice()
    .reverse()
    .map(
      (u) =>
        `<li class="note"><small>Desk ${u.seat}${u.to ? ' → ' + u.to : ''} · ${esc(u.kind)} · ${clockText(u.at)}</small>${esc(u.text)}${u.to && !project.hosted ? `<button class="reply" data-reply="${u.seat}" data-from="${u.to}">Reply</button>` : ''}</li>`,
    )
    .join('')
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
    `<p>Only the notes you choose to share appear here. Messages stay on this machine. A person or agent must explicitly read the inbox. Nothing enters a prompt automatically.</p>
 <form id="message">
 <div class="duo"><label>From desk<input type="number" min="1" max="50" required id="from" value="${from}"></label><label>To desk<input type="number" min="1" max="50" required id="to" value="${to}"></label>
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
      const note = await result.json()
      if (!updates.some((u) => u.id === note.id)) {
        for (const scene of transitions([], [], [note], [])) rememberEvent(scene)
        updates = [...updates, note].slice(-120)
      }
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
          dirty = true
        }
      })
      .catch(() => {
        views.delete(current)
        if (air.region === current) label('#place', locations[current] + ' · Artwork unavailable')
      })
  }
  air.painting = views.get(current)
}
function light() {
  const choices = (key, items, val) =>
    `<div class="choices">${Object.entries(items)
      .map(
        ([id, n]) =>
          `<button class="${id === String(val) ? 'on' : ''}" data-${key}="${id}" aria-pressed="${id === String(val)}">${n}</button>`,
      )
      .join('')}</div>`
  const cards = Object.entries(locations)
    .map(
      ([id, name]) =>
        `<button class="postcard" aria-pressed="${id === air.region}" data-region="${id}"><img alt="" src="${id}.webp"><b>${name}</b></button>`,
    )
    .join('')
  sheet(
    'Light & landscape',
    `<div id="landscapes">${cards}</div>
 <div class="between"><h2>Weather</h2><small id="forecast">${air.condition}</small></div>
 ${choices('sky', skies, air.sky)}
 <small>Auto simulates regional weather through the day. No location access.</small>
 <h2>Time of day</h2>
 ${choices('minute', { local: 'Local time', early: 'Morning', day: 'Noon', gold: 'Sunset' }, options.minute === null ? 'local' : options.minute === 480 ? 'early' : options.minute === 720 ? 'day' : options.minute === 980 ? 'gold' : '')}
 ${range('hour', 'Preview', 480, 1020, 5, Math.max(480, Math.min(1020, minutes())))}
 <h2>Season</h2>
 ${choices('season', { Auto: 'Auto', Spring: 'Spring', Summer: 'Summer', Autumn: 'Autumn', Winter: 'Winter' }, options.season)}
 <h2>Setting</h2>
 ${choices('setting', { hillside: 'Hillside', studio: 'Studio' }, options.setting)}
 ${done}`,
  )
}

function more() {
  sheet(
    'Motion and display',
    check('motion', 'Ambient motion and camera easing', options.motion) +
      check('weather', 'Seasonal particles and birds', options.weather) +
      check('illustrate', 'Illustrate local events and breaks', options.illustrate) +
      check('tags', 'Name tags', options.tags) +
      check('loop', 'Loop example scenes', options.loop) +
      '<label class="formrow">Daily standup<input type="time" id="daily" value="' +
      esc(options.daily ?? '') +
      '"></label><small>Plays once at local time while this project is visible and free of requests. Clear the time to turn it off.</small>' +
      done,
  )
}

let historyLog = [],
  review = { ids: [], at: 0 },
  book,
  journalView = 'all',
  savingReview = false
function refreshJournal() {
  $('#catchup').hidden = !local
  if (!local) return
  book = journal({
    events: historyLog,
    sessions,
    notes: updates,
    reviewed: review,
    office,
    offline: disconnected,
  })
  const badge = $('#catchup')
  badge.classList.toggle('urgent', !!book.needs)
  const content = `${icon('history', 18)}<span>While you were away</span><b>${disconnected ? 'Offline' : book.needs ? book.needs + (book.needs === 1 ? ' needs you' : ' need you') : book.fresh ? book.fresh + ' new' : 'All floors'}</b>`
  if (badge.innerHTML !== content) badge.innerHTML = content
  if (modal.open && $('#journal')) showJournal(journalView, true)
}
function showJournal(tab = 'all', refresh = false) {
  journalView = tab
  const y = $('.j-rows')?.scrollTop || 0
  const open = new Set([...$$('#journal details[open]')].map((el) => el.dataset.thread))
  const focus = document.activeElement
  const status = refresh ? $('#journalStatus')?.textContent : ''
  sheet(
    'While you were away',
    journalMarkup(book, tab, {
      reviewed: review,
      offline: disconnected,
      icon,
      returnable,
      desktopReturn: project.windows,
    }),
  )
  for (const face of $$('#journal [data-portrait]')) face.src = engine.castPortraits[face.dataset.portrait]
  for (const el of $$('#journal details')) el.open = open.has(el.dataset.thread)
  if (savingReview) $('[data-mark]').disabled = true
  label('#journalStatus', status || '')
  if (refresh) {
    const match = [...$$('#journal button, #journal summary')].find(
      (el) =>
        el.tagName === focus.tagName &&
        (el.tagName === 'SUMMARY'
          ? el.parentElement.dataset.thread === focus.parentElement?.dataset.thread
          : JSON.stringify(el.dataset) === JSON.stringify(focus.dataset)),
    )
    match?.focus({ preventScroll: true })
  } else $('#journal [aria-pressed=true]').focus({ preventScroll: true })
  $('.j-rows').scrollTop = refresh ? y : 0
}
async function markSeen() {
  if (savingReview || disconnected) return
  savingReview = true
  $('[data-mark]').disabled = true
  try {
    const r = await request('api/review', {
      method: 'POST',
      headers: { 'X-Garden': 'review', 'Content-Type': 'application/json' },
      body: JSON.stringify(book.ids),
    })
    if (!r.ok) throw Error()
    review = await r.json()
    if ($('#journalStatus')) label('#journalStatus', 'Reviewed. Pending requests stay visible.')
  } catch {
    if ($('#journalStatus')) label('#journalStatus', 'Could not save your review. Try again.')
  } finally {
    savingReview = false
    refreshJournal()
  }
}
function editWorker() {
  const p = locate(selectedId)?.p
  if (!p?.worker || !local) return
  const worker = p.worker
  const current = config().cast?.[worker]
  const labelText = p.seat
    ? 'Host seat ' + p.seat
    : hosts[p.host] + (p.parent ? ' subagent ' : ' worker ') + worker.match(/\d+$/)[0]
  sheet(
    'Worker identity',
    `<form id="worker">
  <p>${esc(labelText)} · This project reuses this character for the next session in this slot. Only the appearance and labels carry over.</p>
  <label>Name<input type="text" name="nickname" maxlength="20" value="${esc(p.name)}" required></label>
  <label>Role<input type="text" name="role" maxlength="34" placeholder="${esc(p.role)}" value="${esc(current?.role || '')}"></label>
  <div class="cast-options">${engine.castPortraits.map((src, i) => `<label><input type="radio" name="look" aria-label="Appearance ${i + 1}" value="${i}" ${p.sprite === i ? 'checked' : ''}><img alt="" src="${src}"></label>`).join('')}</div>
  <small>Each floor uses six distinct looks. A free one fills in if yours is taken. For a dedicated worker, set GARDEN_SEAT in the host.</small>
  <button type="submit" class="primary">Save character</button><button type="reset" class="secondary">Restore default</button></form>`,
  )
  const form = $('#worker')
  form.onsubmit = form.onreset = (e) => {
    e.preventDefault()
    const cast = { ...config().cast }
    if (e.type === 'reset') delete cast[worker]
    else {
      const fields = new FormData(form)
      const name = fields.get('nickname').trim()
      if (!name) return form.elements.nickname.focus()
      cast[worker] = { name, role: fields.get('role').trim(), sprite: Number(fields.get('look')) }
    }
    const settings = { ...config(), cast }
    sessions = roster(
      historyLog,
      { ...prefs, studio: settings },
      project.simulation ? historyLog.at(-1)?.at : undefined,
    )
    modal.close()
    sync(settings)
  }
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
    case 'returnHost':
      returnHost()
      break
    case 'deskNotes': {
      const n = locate(selectedId)?.seat
      if (local && n) {
        showUpdates(n === 1 ? 2 : 1, n)
        $('#text').focus()
      }
      break
    }
    case 'connect':
      connect()
      break
    case 'step':
      simulate()
      break
    case 'journal':
      showJournal(book.needs ? 'needs' : book.fresh ? 'fresh' : 'all')
      break
    case 'worker':
      editWorker()
      break
    case 'nextFloor':
      changeFloor((level + 1) % floorCount())
      break
    case 'prevFloor':
      changeFloor((level + floorCount() - 1) % floorCount())
      break
    case 'default':
      layout(true)
      break
    case 'recommend':
    case 'suggest':
      suggest(id === 'suggest')
      break
    case 'apply': {
      const settings = {
        roles: selectedRoles(),
        cast: config().cast,
        titles: Array.from($$('[data-zone]'), (e) => e.dataset.title),
        pins: config().pins,
        assigned: config().assigned,
      }
      for (const key of ['width', 'depth', 'deskShift']) settings[key] = $('#' + key).valueAsNumber
      for (const key of ['glass', 'garden']) settings[key] = $('#' + key).checked
      modal.close()
      standup = liveReplay = null
      sync(settings, true)
      break
    }
    case 'follow': {
      const link = visibleLink()
      if (link) replayLink(link)
      break
    }
    case 'desks':
      assignDesks()
      break
    case 'pin': {
      const pins = { ...config().pins }
      for (const s of $$('[data-desk]')) {
        delete pins[s.dataset.desk]
        if (s.value) {
          for (const [n, id] of Object.entries(pins)) if (id === s.value) delete pins[n]
          pins[s.dataset.desk] = s.value
        }
      }
      modal.close()
      sync({ ...config(), pins })
      break
    }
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
    case 'gather':
      tour()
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
    case 'tags':
      options.tags = !options.tags
      remember()
      updatePanel()
      break
    case 'director': {
      const next = !director
      dismiss()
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
      } else dismiss()
      break
    case 'close':
      modal.close()
      break
  }
  controls()
}
function bind() {
  document.addEventListener('click', (e) => {
    const button = e.target.closest('button')
    if (!button) return
    dirty = true
    const data = button.dataset
    if (button.id === 'levels') floorMenu()
    if (data.level !== undefined) changeFloor(+data.level)
    if (button.id === 'edit') layout()
    if (data.reply) {
      showUpdates(+data.from, +data.reply)
      $('#kind').value = 'reply'
      $('#text').focus()
    }
    if (button.id === 'light') light()
    if (button.id === 'more') more()
    if (button.id === 'local' || button.id === 'example') source(button.id === 'local')
    if (data.person) inspect(+data.person)
    if (data.peer) enter(data.peer)
    if (data.view) showJournal(data.view)
    if (data.mark) markSeen()
    if (data.return) returnHost(data.return)
    if (data.visit) {
      modal.close()
      if (liveReplay || standup) {
        pending = []
        resume()
      }
      if (data.visit !== selectedId) enter(data.visit)
    }
    if (data.clip === 'lift') exampleTrip()
    else if (data.clip) changeStory(data.clip, true)
    if (data.act) handleAction(data.act)
    if (data.region || data.sky || data.season || data.minute || data.setting) {
      if (data.region) options.region = data.region
      else if (data.sky) options.sky = data.sky
      else if (data.setting) options.setting = data.setting
      else if (data.season) options.season = data.season
      else options.minute = { early: 480, day: 720, gold: 980, local: null }[data.minute]
      environment()
      remember()
      light()
    }
  })
  modal.addEventListener('click', (e) => {
    const rect = modal.getBoundingClientRect()
    if (
      e.target === modal &&
      (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
    )
      modal.close()
  })
  modal.addEventListener('input', ({ target: a }) => {
    if (a.type === 'range') {
      a.nextElementSibling.textContent = display(a.id, a.valueAsNumber)
      if (a.id === 'hour') {
        options.minute = a.valueAsNumber
        $$('[data-minute]').forEach((b) => b.classList.remove('on'))
        environment()
        remember()
      }
    }
    if (a.dataset.zone !== undefined) {
      a.dataset.title = ''
      a.previousElementSibling.textContent = +a.dataset.zone + 1 + ' · Desk'
      $('#proposal').replaceChildren()
    }
    if ($('#estimate')) estimate()
    if (a.id === 'daily') {
      options.daily = a.value
      remember()
    }
    if (a.type === 'checkbox' && a.id in defaults) {
      options[a.id] = a.checked
      remember()
      updatePanel()
    }
  })
  modal.addEventListener('close', () => {
    dirty = true
    pump()
  })
  $('#timeline').oninput = (e) => {
    t = (e.target.valueAsNumber * engine.sequence.duration) / 1000
    playing = false
    controls()
    dirty = true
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
    direct(false)
    moved = true
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((v) => v !== p)
      zoom(Math.max(1, dist(q, other)) / Math.max(1, dist(p, other)))
    } else (e.shiftKey ? controller().pan : controller().orbit)(q[0] - p[0], q[1] - p[1])
    pointers.set(e.pointerId, q)
    dirty = true
  }
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (moved) return
    const r = canvas.getBoundingClientRect()
    const i = controller().pick(e.clientX - r.left, e.clientY - r.top)
    if (overview) {
      if (i) {
        const p = floor(i.level).people[i.index]
        if (p) enter(p.id)
        else changeFloor(i.level)
      }
    } else inspect(i)
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      direct(false)
      zoom(Math.exp(-e.deltaY * 0.0014))
      dirty = true
    },
    { passive: false },
  )
  document.addEventListener('keydown', (e) => {
    if (modal.open) return
    if (e.key === 'Escape') {
      if (overview) toggleBuilding()
      else dismiss()
    }
    if (e.target !== canvas) return
    const angles = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }
    if (angles[e.key]) controller().orbit(...angles[e.key])
    else if (['=', '+', '-'].includes(e.key)) zoom(e.key === '-' ? 1 / 1.2 : 1.2)
    else return
    direct(false)
    e.preventDefault()
    dirty = true
  })
  new ResizeObserver(() => (dirty = true)).observe(canvas)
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
  if (window.gardenDesktop && prefs.glass === false) window.gardenDesktop.setGlass(false)
  storeKey = 'atelier:' + project.id
  try {
    saved = JSON.parse(localStorage.getItem(storeKey)) || {}
  } catch {}
  options = { ...defaults, ...saved }
  if (!Object.hasOwn(locations, options.region) || Object.hasOwn(options, 'horizon')) {
    if (!Object.hasOwn(locations, options.region)) options.region = defaults.region
    delete options.horizon
    remember()
  }
  engine = mod.createStudio(canvas)
  if (saved.rain === true && !saved.sky) options.sky = 'rain'
  refreshClimate()
  source(project.explicit)
  environment()
  bind()
  draw(performance.now())
  $('#loading').hidden = true
  poll()
  setInterval(environment, 30000)
  setInterval(() => {
    const now = new Date()
    if (
      overview ||
      selectedId ||
      options.daily !== now.toTimeString().slice(0, 5) ||
      options.lastTour === now.toDateString() ||
      modal.open ||
      document.hidden ||
      standup ||
      liveReplay ||
      $('#gather').disabled ||
      (local && sessions.some((p) => p.type === 'waiting'))
    )
      return
    options.lastTour = now.toDateString()
    remember()
    tour()
  }, 5000)
  setInterval(() => {
    if (document.hidden) return
    bubbles()
    pump()
  }, 500)
}
start().catch((error) => {
  console.error(error)
  $('#loading').innerHTML = project?.hosted
    ? '<p>This view needs WebGL 2. Try the illustrated demo instead.</p><a href="classic.html">Open classic office</a>'
    : '<p>Unable to open the studio. Check WebGL 2 and your local server.</p><a href="index.html">Open classic office</a>'
})
