import { request } from './api.js'
import icons from './icons.js'
import {
  example,
  rooms,
  hosts,
  activity,
  observe,
  assign,
  daylight,
  currentSeason,
  timeLabel,
  names,
  sockets,
  places,
} from './core.js'
import { weather } from './weather.js'

const $ = (s) => document.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[<>&"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const icon = (name, size = 18) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${icons[name] || ''}</svg>`
const btn = (go, label, ico = '', css = '') =>
  `<button class="${css}" data-go="${go}">${ico ? icon(ico) : ''}${label}</button>`
const api = async (p, opts) => {
  const r = await request('api/' + p, opts)
  if (!r.ok) throw Error('Local viewer unavailable')
  return r.json()
}
const project = await api('project')
const modal = $('#dialog'),
  body = document.body
const prefs = await api('preferences')
let saveTimer
function save() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(
    () =>
      api('preferences', {
        method: 'POST',
        headers: { 'X-Garden': 'preferences' },
        body: JSON.stringify(prefs),
        keepalive: true,
      }).catch(() => toast('Settings could not be saved')),
    130,
  )
}
let mode = project.explicit ? 'local' : 'sample',
  floor = 0,
  selected = null,
  step = 0,
  answer = '',
  live = [],
  roster = [],
  search = '',
  filter = 'all',
  plan,
  preview = false,
  tab = 'claude',
  moving = true
let scale = 1,
  dx = 0,
  dy = 0,
  focus = null,
  drag = null,
  skipClick = false
let drafts = {},
  meeting = null,
  toastTimer,
  hostError = false,
  planSeq = 0,
  lastRun = ''
const small = () => innerWidth < 820
let side = !small()
const reduced = () => prefs.motion === false || matchMedia('(prefers-reduced-motion: reduce)').matches
const levelNames = [
  'Garden studio',
  'Library loft',
  'Terrace studio',
  'Olive gallery',
  'Orchid studio',
  'The conservatory',
  'Palm gallery',
  'Fern studio',
  'Sky garden',
]
const seasons = ['Spring', 'Summer', 'Autumn', 'Winter']
const season = () => prefs.season || currentSeason(new Date().getMonth())
const toast = (message) => {
  const t = $('#toast')
  t.textContent = message
  t.classList.add('visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => t.classList.remove('visible'), 2700)
}
const copy = async (text) => {
  try {
    await navigator.clipboard.writeText(text)
    toast('Copied to clipboard')
  } catch {
    toast('Clipboard permission unavailable')
  }
}
const age = (at) => {
  let m = Math.max(0, Math.floor((Date.now() - at) / 60000))
  return m === 0 ? 'Just now' : m < 60 ? m + 'm ago' : Math.floor(m / 60) + 'h ago'
}
const status = (p) =>
  p.type === 'waiting'
    ? 'ask'
    : ['idle', 'end', 'stale', 'seat'].includes(p.type)
      ? 'rest'
      : p.type === 'error'
        ? 'issue'
        : 'busy'
const statusLabel = (p) =>
  ({ ask: 'Needs you', busy: 'Working', issue: 'Check host', rest: activity[p.type] })[status(p)]
const provider = (p) =>
  p.host
    ? `<span class="host ${p.host}" title="${hosts[p.host]}"><b>${p.host === 'claude' ? '✳' : icon('code-2', 18)}</b>${hosts[p.host]}${p.model ? ' · ' + esc(p.model) : ''}</span>`
    : 'Proposed role'
const avatar = (p) =>
  `<span class="avatar a${p.sprite}" style="--x:${[37, 23, 23, 29, 27, 30][p.sprite]};--col:${p.sprite % 3};--row:${Math.floor(p.sprite / 3)}"><i></i></span>`
const groupTitle = (t) => `<h3>${t}</h3>`
const pages = () => Math.max(1, ...roster.map((p) => p.floor + 1))
function drawHeader() {
  $('#nav').innerHTML =
    btn('office', 'Office', 'building-2', preview ? '' : 'active') +
    btn('plan', 'Team planner', 'users-round', preview ? 'active' : '') +
    btn('standup', 'Standup', 'messages-square')
  $('#project').innerHTML =
    icon('folder', 17) +
    `<span>${mode === 'sample' ? 'Canopy' : esc(project.name)}</span>` +
    icon('chevron-down', 15)
  $('#mode').innerHTML =
    `<i class="dot"></i>${preview ? 'Floor preview' : mode === 'sample' ? 'Example office' : hostError ? 'Disconnected' : 'Local office'}${icon('chevrons-up-down', 14)}`
  $('#floors').innerHTML =
    icon('layers') +
    '<span>Floor ' +
    (floor + 1) +
    '</span><i></i>' +
    levelNames[floor % levelNames.length] +
    icon('chevron-down', 15)
  $('#motion').innerHTML = icon(moving ? 'pause' : 'play', 16)
  $('#mode').querySelector('i').style.background =
    mode === 'local' && !preview ? (hostError ? '#c56b4e' : '#609674') : ''
  $('#motion').title = moving ? 'Pause animation' : 'Resume animation'
  $('#motion').ariaLabel = $('#motion').title
  $('#names').innerHTML = icon(prefs.noNames ? 'eye-off' : 'eye')
  body.classList.toggle('closed', !side)
  $('#side').setAttribute('aria-expanded', String(side))
  body.classList.toggle('paused', !moving || reduced())
}
function makeRoster() {
  let list = preview
    ? plan.roles.map((r, i) => ({
        id: 'seat' + i,
        sprite: i % 6,
        name: names[i % names.length],
        slot: places[r.room],
        role: r.title,
        type: 'seat',
        note: r.reason,
        voice: r.voice,
        action: r.title,
      }))
    : mode === 'local'
      ? live
      : example(step, answer)
  roster = assign(
    list.map((p) => {
      const profile = p.seat ? 'seat' + (p.seat - 1) : p.id
      const custom = prefs.custom?.[profile]
      if (preview)
        return {
          ...p,
          profile,
          ...(custom ? { name: custom.name, sprite: custom.sprite } : {}),
          ...drafts[p.id],
        }
      return { ...p, profile, ...custom }
    }),
  )
  if (!roster.some((x) => x.id === selected)) selected = null
  floor = Math.min(floor, pages() - 1)
}
function render() {
  endWalk()
  makeRoster()
  $('#sunlight img').src = floor % 2 ? 'assets/loft.png' : 'assets/day.png'
  drawHeader()
  body.classList.toggle('loft', floor % 2 === 1)
  const visible = roster.filter((p) => p.floor === floor)
  let seats = '',
    tags = ''
  for (const p of visible) {
    const [x, y, w] = sockets[p.slot]
    const active = p.id === selected
    const state = status(p)
    const cl = `${state} ${active ? 'selected' : ''} ${preview ? 'proposed' : ''}`
    const pos = `left:${x / 17.06}%;top:${y / 9.22}%;`
    const attr = `data-go="person:${p.id}" aria-label="${esc(p.name + ', ' + p.action)}"`
    seats += `<button ${attr} class="desk ${cl}" style="${pos}width:${w / 17.06}%;--col:${p.sprite % 3};--row:${Math.floor(p.sprite / 3)};--flip:${[2, 4, 5].includes(p.slot) ? '-1' : '1'};z-index:${y}" data-slot="${p.slot}"><span class="sprite ${active ? 'listen' : state === 'busy' ? 'work' : state === 'ask' ? 'listen' : 'idle'}"></span></button>`
    if (!prefs.noNames || active || state === 'ask') {
      tags += `<button tabindex="-1" ${attr} class="tag ${cl}" style="left:${(x + ([2, 4, 5].includes(p.slot) ? 1 : -1) * w * 0.14) / 17.06}%;top:${(y - w * 0.46) / 9.22}%">${state === 'ask' ? icon('hand', 14) : '<i class="dot"></i>'}${esc(preview ? +p.id.slice(4) + 1 + ' · ' + p.role : p.name)}</button>`
    }
  }
  if (!preview && visible.length < 4) {
    for (const i of [0, 1, 3, 5]) {
      if (visible.some((p) => p.slot === i)) continue
      const [x, y, w] = sockets[i]
      seats +=
        '<div aria-hidden="true" class="desk spare" style="left:' +
        x / 17.06 +
        '%;top:' +
        y / 9.22 +
        '%;width:' +
        w / 17.06 +
        '%;--col:' +
        (i % 3) +
        ';--row:' +
        Math.floor(i / 3) +
        ';--flip:' +
        (i === 5 ? -1 : 1) +
        '"><span class="sprite"></span></div>'
    }
  }
  const urgent = roster.find((p) => p.type === 'waiting')
  $('#quick').innerHTML = urgent
    ? btn(
        'person:' + urgent.id,
        avatar(urgent) +
          '<span><strong>' +
          esc(urgent.name) +
          ' needs you</strong><small>' +
          esc(urgent.action) +
          '</small></span>' +
          icon('arrow-right'),
        '',
        'quick',
      )
    : btn(
        roster.length ? 'roster' : 'connect',
        roster.length ? 'View ' + roster.length + ' people' : 'Connect sessions',
        'users-round',
        'secondary',
      )
  $('#links').innerHTML = visible
    .filter((p) => p.parent && (selected === p.id || selected === p.parent))
    .map((p) => {
      const parent = visible.find((a) => a.id === p.parent)
      if (!parent) return ''
      const [x, y] = sockets[p.slot],
        [u, v] = sockets[parent.slot]
      const path = 'M' + x + ',' + y + ' Q' + (x + u) / 2 + ',' + ((y + v) / 2 + 260) + ' ' + u + ',' + v
      return (
        '<path d="' +
        path +
        '" stroke="#fffcdf" stroke-width="11"/><path class="signal" d="' +
        path +
        '" stroke="#48816a" stroke-width="6" stroke-dasharray="8 16"/>'
      )
    })
    .join('')
  $('#seats').innerHTML = seats
  $('#tags').innerHTML = tags
  renderPeople()
  camera()
}
function renderPeople() {
  const box = $('#people')
  box.inert = !side
  const selectedPerson = roster.find((p) => p.id === selected)
  if (selectedPerson) {
    box.innerHTML = details(selectedPerson)
    return
  }
  box.innerHTML = `<div class="panelhead"><h1>${preview ? 'Seat plan' : 'People'}</h1><span class="count">${roster.length}</span><button data-go="search" aria-label="Search people">${icon('search', 19)}</button><button data-go="roster" class="mobile" aria-label="Close people">${icon('x')}</button></div>
    <div id="find" ${search ? '' : 'hidden'}><input type="search" placeholder="Find a name or role" value="${esc(search)}" aria-label="Search by name or role"></div>
    <div class="filters">${[
      ['all', 'All'],
      ['busy', 'Working'],
      ['ask', 'Needs you'],
    ]
      .map(([key, text]) => btn('filter:' + key, text, '', filter === key ? 'active' : ''))
      .join('')}</div>
    <div id="list" class="scroll"></div>
    <footer>${preview ? btn('bind', 'Save seat assignments', 'check', 'primary wide') + btn('office', 'End preview', '', 'wide') : btn('connect', project.hosted ? 'Use with your project' : 'Connect sessions', 'plug', 'primary wide')}</footer>`
  rows()
}
function rows() {
  const box = $('#list')
  if (!box) return
  const arr = roster.filter(
    (p) =>
      (filter === 'all' || status(p) === filter) &&
      [p.name, p.role, hosts[p.host], p.action, p.model]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  if (!arr.length) {
    box.innerHTML = `<div class="empty">${icon('sprout', 34)}<h2>${!roster.length ? 'A quiet studio' : 'No matches'}</h2><p>${!roster.length ? 'Connect Claude Code or Codex to see activity here.' : 'Try a different name or filter.'}</p>${!roster.length ? btn('sample', 'Visit example office', 'arrow-right') : btn('filter:all', 'Clear filters')}</div>`
    return
  }
  const groups = preview
    ? [['rest', 'Proposed']]
    : [
        ['ask', 'Needs you'],
        ['issue', 'Check host'],
        ['busy', 'Working'],
        ['rest', mode === 'sample' ? 'On a break' : 'Recent'],
      ]
  box.innerHTML = groups
    .map(([key, title]) => {
      const matches = arr.filter((p) => status(p) === key)
      return matches.length
        ? `<section class="group ${key}">${groupTitle(`<i class="dot"></i>${title} <span>${matches.length}</span>`)}${matches
            .map(
              (p) => `<button class="row" data-go="person:${p.id}">
      ${avatar(p)}<span class="persontext"><strong>${esc(p.name)}</strong><small>${esc(preview ? p.role : mode === 'local' ? (p.seat ? '#' + p.seat + ' · ' : '') + p.action + ' · ' + age(p.at) : p.action)}</small></span>
      ${preview ? '<small>#' + (+p.id.slice(4) + 1) + '</small>' : `<span class="vendor ${p.host}" aria-label="${hosts[p.host]}" title="${hosts[p.host]}">${p.host === 'claude' ? '✳' : icon('code-2', 18)}</span>`}
    </button>`,
            )
            .join('')}</section>`
        : ''
    })
    .join('')
}
function details(p) {
  const parent = roster.find((x) => x.id === p.parent),
    child = roster.find((x) => x.parent === p.id)
  return `<div class="panelhead">${btn('back', 'People', 'arrow-left')}<button title="Character settings" aria-label="Character settings" data-go="custom">${icon('pencil-ruler')}</button></div>
  <div class="scroll detail ${status(p)}">${avatar(p)}<h1>${esc(p.name)}</h1><p>${esc(p.role)}${p.seat ? ' · #' + p.seat : ''} · Floor ${p.floor + 1}</p>
    ${provider(p)}<div class="note">${groupTitle('<i class="dot"></i>' + statusLabel(p))}<h2>${esc(p.action)}</h2>
    <p>${esc(p.at ? age(p.at) + ' · ' + (p.type === 'waiting' ? 'Check the request in the original host. It may already be resolved.' : 'Only event categories are visible here.') : p.note)}</p>
    ${mode === 'sample' && p.type === 'waiting' ? btn('answer:Sunday', 'Sunday', '', 'secondary') + btn('answer:Monday', 'Monday', '', 'secondary') : ''}
    </div>
    ${groupTitle('Home base')}<p>${rooms[p.slot]}</p>
    ${[parent, child]
      .filter(Boolean)
      .map(
        (other) =>
          groupTitle(other === parent ? 'Parent session' : 'Subagent') +
          btn('person:' + other.id, esc(other.name), 'git-branch', 'secondary'),
      )
      .join('')}
    ${
      p.history
        ? groupTitle('Recent signals') +
          p.history
            .slice(-5)
            .reverse()
            .map((e) => `<p class="between">${activity[e.type]}<small>${age(e.at)}</small></p>`)
            .join('') +
          '<p>To reply or approve, return to ' +
          hosts[p.host] +
          '. This observer cannot control the original tab.</p>'
        : p.voice
          ? groupTitle('Optional voice') +
            '<p>' +
            esc(p.voice) +
            '</p>' +
            btn('voice', 'Copy sentence', 'copy', 'secondary')
          : '<p>Example activity from the fictional Canopy project.</p>'
    }
  </div><footer>${p.at ? btn('copyref', 'Copy local ID', 'copy', 'primary wide') : btn(preview ? 'plan' : 'standup', preview ? 'Edit seat plan' : 'Join standup', preview ? 'users-round' : 'messages-square', 'primary wide')}</footer>`
}
function camera() {
  const view = $('#viewport'),
    world = $('#world')
  const w = view.clientWidth,
    h = view.clientHeight
  const base = Math.min((w - 16) / 1706, (h - 96) / 922)
  let width = base * 1706 * scale
  if (focus !== null) {
    const [x, y] = sockets[focus]
    dx = width * (0.5 - x / 1706)
    dy = (width * (461 - y)) / 1706
  }
  const cap = (n, m) => Math.min(m, Math.max(-m, n))
  dx = cap(dx, width * 0.43)
  dy = cap(dy, width * 0.23)
  world.style.width = base * 1706 + 'px'
  world.style.transform = `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(${scale})`
  world.style.setProperty('--iz', 1 / scale)
  $('#zoom').textContent = Math.round(scale * 100) + '%'
}
function reset() {
  scale = 1
  dx = dy = 0
  focus = null
}
function selectPerson(id) {
  const p = roster.find((x) => x.id === id)
  if (!p) return
  selected = id
  floor = p.floor
  focus = p.slot
  scale = small() ? 2.35 : 1.84
  side = true

  render()
  $('#people .scroll')?.scrollTo(0, 0)
}
new ResizeObserver(camera).observe($('#viewport'))
const view = $('#viewport')
view.addEventListener('pointerdown', (e) => {
  if (e.button === 0) {
    drag = [e.clientX, e.clientY, dx, dy]
    skipClick = false
  }
})
view.addEventListener('pointermove', (e) => {
  if (!drag) return
  if (!skipClick && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 5) return
  if (!skipClick) view.setPointerCapture(e.pointerId)
  view.classList.add('dragging')
  skipClick = true
  focus = null
  dx = drag[2] + e.clientX - drag[0]
  dy = drag[3] + e.clientY - drag[1]
  camera()
})
for (const name of ['pointerup', 'pointercancel'])
  view.addEventListener(name, () => {
    drag = null
    view.classList.remove('dragging')
    setTimeout(() => (skipClick = false), 100)
  })
function zoomBy(f) {
  scale = Math.min(3.4, Math.max(0.68, scale * f))
  camera()
}
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    zoomBy(Math.exp(-e.deltaY * 0.0013))
  },
  { passive: false },
)

function open(title, content, wide = false) {
  modal.className = wide ? 'large' : ''
  modal.innerHTML = `<div class="modalhead"><h1>${title}</h1><button data-go="close" aria-label="Close">${icon('x', 20)}</button></div><div class="modalbody">${content}</div>`
  if (!modal.open) modal.showModal()
}
function pick(go, text, desc, ico, active = false) {
  return `<button class="option ${active ? 'chosen' : ''}" data-go="${go}">${icon(ico, 21)}<span><strong>${esc(text)}</strong><small>${esc(desc)}</small></span>${icon(active ? 'check' : 'chevron-right', 16)}</button>`
}
function projectMenu() {
  if (project.hosted)
    return open(
      'Canopy',
      '<p>This is an example project with six fictional workers.</p><a class="primary wide" href="./">Explore the 3D studio</a>',
    )
  open(
    'Projects',
    pick('sample', 'Canopy', 'Example office · six fictional workers', 'sprout', mode === 'sample') +
      pick(
        'local',
        project.name,
        'Local project · ' + live.length + ' recent sessions',
        'folder',
        mode === 'local',
      ) +
      (window.gardenDesktop
        ? btn('folder', 'Open another folder', 'folder-open', 'secondary wide')
        : '<p>To watch another folder, start the viewer from the Garden Office checkout with</p><code>npm start -- --project "/path/to/project"</code>'),
  )
}
function custom() {
  const p = roster.find((x) => x.id === selected)
  open(
    'Character',
    `<p>Only the viewer uses these settings. Your host and its instructions stay unchanged.</p><label>Display name<input id="nick" maxlength="20" value="${esc(p.name)}"></label>
    <label>Role<input id="role" maxlength="34" value="${esc(p.role)}"></label>
    ${groupTitle('Character')}<div class="avatars">${sockets.map((_, i) => btn('sprite:' + i, avatar({ sprite: i }), '', i === p.sprite ? 'chosen' : '')).join('')}</div>
    <label>Preferred room<select id="seat">${rooms.map((r, i) => `<option value="${i}" ${i === p.slot ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    <p>A nearby desk is used if this room is full.</p>
    <div class="between">${btn('random', 'Randomize', 'shuffle', 'secondary')}${btn('saveperson', 'Save character', 'check', 'primary')}</div>`,
  )
  modal.dataset.sprite = p.sprite
}
function connect() {
  if (project.hosted)
    return open(
      'Run Garden Office locally',
      '<p>The public demo uses fictional workers. To see your own sessions, run Garden Office on your computer.</p><a class="primary wide" href="https://github.com/jbarnell1/garden-office">View on GitHub</a>',
    )
  open(
    'Connect sessions',
    `<p>Watch <strong>${esc(project.name)}</strong> on this machine. Approvals, replies and tools stay in the host. No API key needed.</p>
  <div class="tabs">${Object.entries(hosts)
    .map(([key, label]) => btn('host:' + key, label, '', key === tab ? 'active' : ''))
    .join('')}</div>
  <ol><li>Review the background hooks below. They save activity categories locally, without prompt text, commands or file names.</li>
    <li>Merge these entries into <code>${tab === 'claude' ? '.claude/settings.local.json' : '.codex/hooks.json'}</code> in the watched project. Keep existing hooks and exclude local settings from Git.</li>
    <li>Review them in your host, then start a normal session. Check <code>/hooks</code> for support. Managed clients may restrict hooks.</li></ol>
    <details><summary>Review configuration</summary><pre id="config">Loading…</pre></details>
    <details><summary>Keep a familiar face</summary><p>For terminal sessions, set <code>GARDEN_SEAT</code> to a number from 1 to 50 in that tab before starting your host. Give each tab a different number. See docs/CONNECT.md for examples.</p></details>
    <p>Remove these entries to disconnect. See docs/CONNECT.md for compatibility and local retention.</p>
    <div class="between">${btn('config', 'Copy JSON', 'copy', 'secondary')}${btn('local', 'View local office', 'arrow-right', 'primary')}</div>`,
  )
  const target = $('#config')
  api('hooks?host=' + tab)
    .then((data) => {
      target.textContent = JSON.stringify(data, null, 2)
      target.dataset.ready = '1'
    })
    .catch(() => (target.textContent = 'Use the setup CLI in docs/CONNECT.md.'))
}
async function requestPlan(size, refresh = false) {
  const seq = ++planSeq
  $('#preview').disabled = true
  const p = await api(
    'plan?size=' + size + '&sample=' + (mode === 'sample' ? 1 : 0) + (refresh ? '&refresh=1' : ''),
  )
  if (seq !== planSeq || !$('#roles')) return
  plan = p
  const s = p.summary
  if (document.activeElement !== $('#size') || Number($('#size').value) !== p.count)
    $('#size').value = p.count
  $('#rationale').innerHTML =
    `<strong>${p.suggested} suggested</strong> · ${s.commits} ${s.status === 'sample' ? 'example ' : ''}commits over ${s.days} days<p>${esc(p.reason)}</p>
   <div class="chips">${s.areas
     .slice(0, 6)
     .map((a) => `<span>${esc(a.name)} · ${a.commits}</span>`)
     .join('')}</div>`
  $('#roles').innerHTML = p.roles
    .map(
      (r, i) =>
        `<article>${avatar({ sprite: i % 6 })}<div><strong>${esc(r.title)}</strong><small>${esc(r.reason)}</small><details><summary>Voice suggestion</summary>${esc(r.voice)} ${btn('copyvoice:' + i, 'Copy', 'copy')}</details></div></article>`,
    )
    .join('')
  $('#preview').disabled = false
}
function planner() {
  open(
    'Team planner',
    `<p>${mode === 'sample' ? 'Canopy · fictional project' : esc(project.name) + ' · local Git history'} · Preview a roster without creating sessions or changing instructions.</p>
    <div class="planner"><section><div class="between"><b>Seats</b><div class="stepper">${btn('less', '', 'minus')}<input id="size" type="number" min="1" max="50" aria-label="Number of seats">${btn('more', '', 'plus')}</div>${btn('auto', 'Auto', 'sparkles', 'secondary')}</div>
    <div id="rationale">Reading history…</div>
    <small>Estimates use file categories from up to 120 non-merge commits. A commit can touch several areas. Voice suggestions are yours to copy.</small>
    </section><div id="roles"></div></div>
    <div class="between end">${btn('copyplan', 'Copy roles', 'copy', 'secondary')}<button id="preview" class="primary" data-go="preview" disabled>${icon('layers')}Preview floors</button></div>`,
    true,
  )
  requestPlan(preview ? plan.count : 'auto', true)
}
function light() {
  open(
    'Light & seasons',
    `<div class="tabs">${btn('autoTime', 'Local time', 'clock-3', prefs.minute == null ? 'active' : '')}${btn('fixed', 'Set the sun', 'sun', prefs.minute != null ? 'active' : '')}</div>
    <div class="between"><b>Studio light</b><b id="sampleTime"></b></div>
    <input aria-label="Time of day" type="range" id="minute" min="480" max="1020" step="5" value="${minutes()}">
    <div class="between times">${btn('time:480', '8 am', 'sunrise')}${btn('time:980', '4:20 pm', 'sunset')}${btn('time:1020', '5 pm', 'moon')}</div>
    <p>Golden hour starts at 3:45 pm. The sun sets at 4:40 pm. Adjusting light leaves the work clock alone.</p>
    ${groupTitle('Season')}<div class="seasons">${['Auto', ...seasons].map((s, i) => btn('season:' + s, s, ['rotate-ccw', 'flower-2', 'sun', 'leaf', 'snowflake'][i], (prefs.season || 'Auto') === s ? 'chosen' : '')).join('')}</div>
    <p>Seasonal details follow the northern hemisphere by default.</p>${btn('close', 'Done', '', 'primary wide')}`,
  )
  illuminate()
}
function minutes() {
  const now = new Date()
  return prefs.minute ?? now.getHours() * 60 + now.getMinutes()
}
function illuminate() {
  const m = minutes(),
    s = season(),
    { gold, dusk } = daylight(m)
  $('#gold').style.opacity = gold
  $('#dusk').style.opacity = dusk
  body.dataset.season = s
  body.style.setProperty('--late', dusk)
  body.style.setProperty('--warm', gold * (1 - dusk))
  $('#clock').innerHTML =
    icon(dusk > 0.5 ? 'moon' : gold > 0.45 ? 'sunset' : m < 540 ? 'sunrise' : 'sun', 20) +
    `<b>${timeLabel(m)}</b><i></i>${s}${icon('chevron-down', 15)}`
  if ($('#sampleTime')) $('#sampleTime').textContent = timeLabel(m)
  weather(s, moving && !reduced() && prefs.weather !== false)
}
function settings() {
  const toggle = (key, title, on) =>
    `<button data-go="toggle:${key}" class="toggle" role="switch" aria-checked="${on}">${title}<i></i></button>`
  open(
    'Studio settings',
    pick(
      'light',
      'Light & seasons',
      season() + ' · ' + (prefs.minute == null ? 'Local time' : timeLabel(minutes())),
      'sun',
    ) +
      toggle('motion', 'Character motion', prefs.motion !== false) +
      toggle('weather', 'Seasonal details', prefs.weather !== false) +
      (window.gardenDesktop?.platform === 'darwin'
        ? toggle('glass', 'Translucent edges', prefs.glass !== false)
        : '') +
      pick('connect', 'Connect sessions', 'Claude Code and Codex', 'plug') +
      (project.hosted
        ? ''
        : pick('clear', 'Clear local activity', 'Only this project’s viewer history', 'history')) +
      '<p>Garden Office · v0.1<br>Single-user viewer. Changes here never instruct agents.</p>',
  )
}
function standup() {
  open(
    'Garden standup',
    `<p>${preview ? 'Leave the seat preview to recap actual activity.' : mode === 'sample' ? 'A short illustrated recap from Canopy’s example team.' : 'A recap of recent local activity signals. No prompts, transcripts or new agent calls.'}</p>
    <div class="between"><b>${roster.length} participants</b> <small>6 seconds each</small></div>
    <label>Daily time while open<input id="reminder" type="time" value="${esc(prefs.reminder || '')}"></label>
    <label class="autoRecap"><input type="checkbox" id="autoRecap" ${prefs.autoRecap ? 'checked' : ''}> Play automatically when the office is visible</label>
    <div class="between">${btn('remind', 'Save schedule', 'clock-3', 'secondary')}${preview ? btn('office', 'Back to office', 'arrow-left', 'primary') : roster.length ? btn('join', 'Join standup', 'play', 'primary') : btn('connect', 'Connect', 'plug', 'primary')}</div>`,
  )
}
function speak(n) {
  if (meeting) clearTimeout(meeting.timer)
  if (n >= roster.length || n < 0) {
    $('#meeting').hidden = true
    meeting = null
    selected = null
    reset()
    render()
    return
  }
  const p = roster[n]
  meeting = { n }
  selectPerson(p.id)
  if (small()) {
    side = false
    drawHeader()
    $('#people').inert = true
  }
  const el = $('#meeting')
  el.hidden = false
  el.innerHTML = `${avatar(p)}<div><b>${esc(p.name)} · ${n + 1} / ${roster.length}</b><p>${esc(p.note)}${p.at ? ' · ' + age(p.at) : ''}</p></div>${btn('next', n + 1 === roster.length ? 'Finish' : 'Next', 'skip-forward')}${btn('leave', '', 'x')}`
  meeting.timer = setTimeout(() => speak(n + 1), 6000)
}

function setMode(next) {
  if (meeting) speak(-1)
  modal.close()
  mode = next
  step = 0
  preview = false
  floor = 0
  selected = null
  filter = 'all'
  search = ''
  reset()
  render()
}
async function action(go) {
  const [key, value] = go.split(':')
  if (meeting && !['next', 'leave'].includes(key)) speak(-1)
  switch (key) {
    case 'close':
      modal.close()
      break
    case 'settings':
      settings()
      break
    case 'project':
      projectMenu()
      break
    case 'folder':
      await window.gardenDesktop.chooseProject()
      break
    case 'local':
    case 'sample':
      setMode(key)
      break
    case 'office':
      setMode(mode)
      break
    case 'roster':
      side = !side
      drawHeader()
      $('#people').inert = !side
      break
    case 'back':
      selected = null
      reset()
      render()
      break
    case 'names':
      prefs.noNames = !prefs.noNames
      save()
      render()
      break
    case 'motion':
      moving = !moving
      drawHeader()
      illuminate()
      break
    case 'person':
      selectPerson(value)
      break
    case 'filter':
      filter = value
      search = ''
      renderPeople()
      break
    case 'search':
      $('#find').hidden = !$('#find').hidden
      if (!$('#find').hidden) $('#find input').focus()
      else {
        search = ''
        $('#find input').value = ''
        rows()
      }
      break
    case 'floors':
      open(
        'Floors',
        Array.from({ length: pages() }, (_, i) =>
          pick(
            'floor:' + i,
            'Floor ' + (i + 1) + ' · ' + levelNames[i % levelNames.length],
            roster.filter((p) => p.floor === i).length + ' of 6 seats',
            'layers',
            floor === i,
          ),
        ).join('') +
          '<p>Each floor holds six desks. Preview a larger building with the team planner.</p>' +
          btn('plan', 'Team planner', 'users-round', 'primary wide'),
      )
      break
    case 'floor':
      modal.close()
      selected = null
      floor = +value
      reset()
      render()
      break
    case 'reset':
    case 'fit':
      reset()
      camera()
      break
    case 'in':
      zoomBy(1.22)
      break
    case 'out':
      zoomBy(1 / 1.22)
      break
    case 'connect':
      connect()
      break
    case 'host':
      tab = value
      connect()
      break
    case 'config':
      if ($('#config').dataset.ready) copy($('#config').textContent)
      else toast('Configuration unavailable')
      break
    case 'copyref':
      copy(selected)
      break
    case 'clear':
      open(
        'Clear activity?',
        `<p>Remove observation history, review markers and all local updates for ${esc(project.name)}. This also erases and turns off daily trends. New events will still appear while hooks are installed. Original sessions are unaffected.</p><div class="between">${btn('close', 'Cancel')}${btn('confirmClear', 'Clear history', '', 'primary')}</div>`,
      )
      break
    case 'confirmClear':
      await api('clear', { method: 'POST', headers: { 'X-Garden': 'clear' } })
      live = []
      modal.close()
      render()
      toast('Local history cleared')
      break
    case 'plan':
      planner()
      break
    case 'auto':
      requestPlan('auto')
      break
    case 'more':
    case 'less':
      requestPlan(Math.min(50, Math.max(1, Number($('#size').value) + (key === 'more' ? 1 : -1))))
      break
    case 'bind':
      open(
        'Save seat assignments?',
        '<p>Use these ' +
          plan.count +
          ' names, roles and preferred rooms for matching numbered local terminals in <strong>' +
          esc(project.name) +
          '</strong>. This replaces any existing character settings for these seats. No agent instructions or voice suggestions will be sent.</p><p>Assign a terminal with <code>GARDEN_SEAT=1</code> before starting the host. See docs/CONNECT.md.</p>' +
          btn('confirmBind', 'Save to local project', 'check', 'primary wide'),
      )
      break
    case 'confirmBind':
      prefs.custom ??= {}
      for (const p of roster)
        prefs.custom[p.id] = { name: p.name, role: p.role, slot: p.slot, sprite: p.sprite }
      save()
      modal.close()
      toast('Local seats saved')
      break
    case 'copyvoice':
      copy(plan.roles[+value].voice)
      break
    case 'copyplan':
      if (plan) copy(plan.roles.map((r) => r.title + ' — ' + r.reason).join('\n'))
      break
    case 'preview':
      drafts = {}
      preview = true
      selected = null
      floor = 0
      filter = 'all'
      search = ''
      reset()
      modal.close()
      side = !small()
      render()
      break
    case 'voice':
      copy(roster.find((p) => p.id === selected).voice)
      break
    case 'answer':
      answer = value
      render()
      toast('Example updated')
      break
    case 'custom':
      custom()
      break
    case 'random':
      $('#nick').value = names[Math.floor(Math.random() * names.length)]
      return action('sprite:' + Math.floor(Math.random() * 6))
    case 'sprite':
      modal.dataset.sprite = value
      document
        .querySelectorAll('.avatars button')
        .forEach((el, i) => el.classList.toggle('chosen', i === +value))
      break
    case 'saveperson':
      prefs.custom ??= {}
      const profiles = preview ? drafts : prefs.custom
      profiles[roster.find((x) => x.id === selected).profile] = {
        name: $('#nick').value.trim() || 'Guest',
        role: $('#role').value.trim() || 'Worker',
        sprite: +modal.dataset.sprite,
        slot: +$('#seat').value,
      }
      save()
      modal.close()
      makeRoster()
      selectPerson(selected)
      break
    case 'standup':
      standup()
      break
    case 'remind':
      prefs.autoRecap = $('#autoRecap').checked
      prefs.reminder = $('#reminder').value
      save()
      modal.close()
      toast(prefs.reminder ? 'Daily reminder saved' : 'Reminder removed')
      break
    case 'join':
      modal.close()
      speak(0)
      break
    case 'next':
      speak(meeting.n + 1)
      break
    case 'leave':
      speak(-1)
      break
    case 'light':
      light()
      break
    case 'fixed':
    case 'autoTime':
    case 'time':
      prefs.minute =
        key === 'autoTime' ? null : key === 'time' ? +value : Math.min(1020, Math.max(minutes(), 480))
      save()
      light()
      break
    case 'season':
      prefs.season = value === 'Auto' ? null : value
      save()
      light()
      break
    case 'toggle':
      prefs[value] = prefs[value] === false
      save()
      if (value === 'glass') await window.gardenDesktop.setGlass(prefs.glass)
      drawHeader()
      illuminate()
      settings()
      break
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]')
  if (b && !(skipClick && view.contains(b)))
    action(b.dataset.go).catch(() => toast('Could not finish this action'))
  if (e.target === modal) {
    const r = modal.getBoundingClientRect()
    if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) modal.close()
  }
})
document.addEventListener('input', (e) => {
  const el = e.target
  if (el.id === 'minute') {
    prefs.minute = +el.value
    save()
    illuminate()
    modal.querySelectorAll('.tabs button').forEach((b, i) => b.classList.toggle('active', i === 1))
  }
  if (el.id === 'size') {
    planSeq++
    $('#preview').disabled = true
    if (el.value && el.validity.valid) requestPlan(+el.value)
  }
  if (el.type === 'search') {
    search = el.value
    rows()
  }
})
document.addEventListener('keydown', (e) => {
  if (modal.open) return
  if (e.key === 'Escape') {
    if (meeting) speak(-1)
    else if (selected) action('back')
    else if (small() && side) action('roster')
    else {
      reset()
      camera()
    }
  }
})
let last = ''
async function poll() {
  try {
    const next = observe(await api('events'))
    const signature = JSON.stringify(next)
    live = next
    if (last === '' && live.length && !selected && !modal.open && !preview && !meeting) mode = 'local'
    if ((hostError || last !== signature) && !meeting) {
      hostError = false
      if (mode === 'local' && !preview) {
        const prev = selected
        render()
        if (prev && !selected) {
          reset()
          camera()
        }
      }
      last = signature
    }
  } catch {
    hostError = true
    drawHeader()
  }
  setTimeout(poll, document.hidden ? 12000 : 2400)
}
let walkFrame,
  walking = false
function endWalk() {
  if (!walking) return
  walking = false
  cancelAnimationFrame(walkFrame)
  $('#walker').hidden = true
  document.querySelector('.away')?.classList.remove('away')

  const tag = $('.tag[data-go="person:sample4"]')
  if (tag?.classList.contains('travel')) {
    tag.classList.remove('travel')
    tag.style.cssText = tag.dataset.previous
  }
}
// June's coffee loop is decorative and only plays in the fictional studio.
// Advance feet by distance travelled, using an authored strip of eight poses.
function coffee() {
  const june = roster.find((p) => p.id === 'sample4')
  if (walking || selected || !june || june.sprite !== 4 || june.slot !== 4 || floor || mode !== 'sample')
    return
  const desk = $('.desk[data-slot="4"]'),
    walker = $('#walker'),
    tag = $('.tag[data-go="person:sample4"]')
  const start = performance.now()
  desk.classList.add('away')
  walker.hidden = false
  walking = true
  if (tag) {
    tag.dataset.previous = tag.style.cssText
    tag.classList.add('travel')
  }
  function tick(now) {
    const t = (now - start) / 1000
    if (t >= 8 || !moving || document.hidden || reduced()) return endWalk()
    const returning = t > 5
    const d = Math.min(1, (returning ? 8 - t : t) / 3)
    const x = (1060 + 193 * d) / 17.06 + '%',
      y = (749 - 222 * d) / 9.22 + '%'
    walker.style.left = x
    walker.style.top = y
    const index = d === 1 ? 2 : Math.floor((returning ? 1 - d : d) * 23) % 8
    const figure = walker.firstElementChild
    figure.style.backgroundPosition = ((index % 4) * 100) / 3 + '% ' + (index > 3 ? 100 : 0) + '%'
    figure.style.transform = 'scaleX(' + (returning ? -1 : 1) + ')'
    if (tag) {
      tag.style.left = x
      tag.style.top = 'calc(' + y + ' - 25%)'
    }
    walkFrame = requestAnimationFrame(tick)
  }
  walkFrame = requestAnimationFrame(tick)
}
function animate() {
  if (!moving || reduced() || document.hidden || meeting || modal.open || preview) return
  step++
  if (mode === 'sample' && step % 6 === 2 && !preview) coffee()
  if (mode === 'sample' && !selected && step % 4 === 0 && !search && !$('#find input:focus')) {
    makeRoster()
    rows()
  }
  const candidates = roster.filter((p) => p.floor === floor && status(p) === 'busy' && p.id !== selected)
  if (!candidates.length) return
  const p = candidates[step % candidates.length]
  const sprite = $(`.desk[data-slot="${p.slot}"] .sprite`)
  if (sprite) {
    sprite.className = 'sprite idle'
    setTimeout(() => (sprite.className = 'sprite work'), 2250)
  }
}
document.querySelectorAll('[data-icon]').forEach((b) => (b.innerHTML = icon(b.dataset.icon, 19)))
if (window.gardenDesktop?.platform === 'darwin') {
  const materialChanged = () => {
    const requested = document.documentElement.dataset.requestedGlass
    if (requested !== undefined) prefs.glass = requested === 'true'
  }
  window.addEventListener('garden-material-change', materialChanged)
  materialChanged()
}
render()
illuminate()
if (!project.hosted) poll()
setInterval(animate, 4100)
setInterval(() => {
  illuminate()
  const d = new Date(),
    today = d.toDateString()
  if (
    prefs.reminder === d.toTimeString().slice(0, 5) &&
    lastRun !== today &&
    !meeting &&
    !modal.open &&
    !preview
  ) {
    lastRun = today
    if (prefs.autoRecap && roster.length && !document.hidden && !selected) speak(0)
    else standup()
  }
}, 15000)
