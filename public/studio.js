import icons from './icons.js'
import { timeLabel, currentSeason, activity, hosts, observe, signalRows } from './core.js'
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
  const res = await fetch('api/' + path)
  if (!res.ok) throw Error('Viewer disconnected')
  return res.json()
}
const actions = {
  visit: ['Desk visit', 'Maya checks in with Theo', 'messages-square'],
  review: ['Peer review', 'Compare notes at the table', 'notebook-pen'],
  coffee: ['Coffee break', 'A quiet moment at the bar', 'coffee'],
}
const captions = {
  board: [
    'At the desks',
    'Heading to the board',
    'Discussing the design',
    'Returning to work',
    'At the desks',
  ],
  visit: ['At the desks', 'Walking to Theo', 'Talking it through', 'Back to her desk', 'Resuming work'],
  review: ['At the desks', 'Meeting at the table', 'Reviewing the plan', 'Returning to work', 'At the desks'],
  coffee: ['At the desks', 'Walking to the café', 'Taking a sip', 'Back to her desk', 'Resuming work'],
}
const defaultLayout = { width: 10, depth: 7.6, glass: true, garden: true, deskShift: 0 }
const defaults = {
  layout: defaultLayout,
  minute: null,
  season: 'Auto',
  tags: true,
  weather: true,
  loop: true,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
}
const modal = $('#sheet')
const canvas = $('#scene')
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
  chosen = [],
  pair = [],
  liveReplay = false

const loftDefault = { ...defaultLayout, width: 10.8, depth: 8.2, deskShift: 0.14, garden: true, glass: false }
const teams = [
  ['Maya', 'Theo'],
  ['Iris', 'Ben'],
]
let level = 0
const floorCount = () => (local ? Math.max(2, Math.ceil(sessions.length / 2), level + 1) : 2)
const floorTitle = (n) => (n % 2 ? 'Planning loft' : 'Garden studio')
const twoDigits = (n) => String(n).padStart(2, '0')
function layoutFor(n = level) {
  return options.plans[n] ?? (n % 2 ? loftDefault : defaultLayout)
}
function floorScenes() {
  const visible = { ...actions }
  visible.visit = ['Desk visit', exampleName(0) + ' checks in with ' + exampleName(1), 'messages-square']
  if (level % 2)
    return {
      board: ['Design huddle', 'Talk through the pinboard', 'clipboard-list'],
      review: ['Model review', 'Study the miniature together', 'notebook-pen'],
      coffee: actions.coffee,
    }
  return visible
}
function floorNeedsAttention(n) {
  return local && sessions.some((p) => p.type === 'waiting' && chosen.slice(n * 2, n * 2 + 2).includes(p.id))
}
function floorMenu() {
  sheet(
    'Choose a floor',
    Array.from({ length: floorCount() }, (_, n) => {
      const names = local
        ? chosen
            .slice(2 * n, 2 * n + 2)
            .map((id) => sessions.find((s) => s.id === id)?.name)
            .filter(Boolean)
        : teams[n]
      return `<button class="clip ${n === level ? 'on' : ''}" data-level="${n}"><span>${twoDigits(n + 1)}</span><div><b>${floorTitle(n)}${floorNeedsAttention(n) ? ' · Needs you' : ''}</b><small>${esc(names.join(' & ') || 'Open desks')}</small></div>${icon(n === level ? 'check' : 'chevron-right')}</button>`
    }).join(''),
  )
}
function changeFloor(n) {
  if (modal.open) modal.close()
  if (n === level) return
  const direction = n > level ? 1 : -1
  level = n
  liveReplay = false
  syncPair()
  engine.rebuild({ ...layoutFor(), floor: n % 2 }, season())
  changeStory(!local && n % 2 ? 'board' : 'visit', !local && options.motion)
  if (options.motion)
    $('#stage').animate(
      [
        { transform: 'translateY(' + direction * 23 + 'px)', opacity: 0.25 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      { duration: 420, easing: 'ease-out' },
    )
}

function remember() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(options))
  } catch {}
}
function changeStory(id, run = options.motion) {
  kind = id
  engine.setStory(kind)
  t = 0
  playing = run
  const following = director
  camera(-1)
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
  engine.changeSeason(s)
  label('#season', s)
  label('#clock', timeLabel(time))
  $('#sun').innerHTML = icon(
    time >= 1000 || time < 450 ? 'moon' : time >= 930 ? 'sunset' : time < 555 ? 'sunrise' : 'sun',
    19,
  )
  const main = $('main')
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
const isFeed = () => local && !liveReplay
function exampleName(i) {
  return teams[level % 2][i]
}
function nameAt(i) {
  return local ? pair[i]?.name : exampleName(i)
}
function updatePanel() {
  const feed = isFeed()
  label('#floor', 'Floor ' + twoDigits(level + 1) + ' of ' + twoDigits(floorCount()))
  label('#studioName', floorTitle(level))
  const waiting = local && sessions.some((p) => p.type === 'waiting')
  $('#levels').classList.toggle('attention', waiting)
  $('#levels').title = waiting ? 'Choose floor · A session needs you' : 'Choose floor'
  $('#example').classList.toggle('on', !local)
  $('#local').classList.toggle('on', local)
  $('#player').hidden = feed
  $('button[data-act=director]').hidden = feed
  $('#stories').hidden = local
  $('#observations').hidden = !local
  label('#projectTitle', local ? project.name : 'Canopy')
  $('#clips').innerHTML = Object.entries(floorScenes())
    .map(
      ([
        key,
        [name, desc, symbol],
      ]) => `<button class="clip ${kind === key ? 'on' : ''}" data-clip="${key}" aria-pressed="${kind === key}">
    <span>${icon(symbol, 19)}</span><div><b>${name}</b><small>${desc}</small></div>${icon(key === kind ? 'circle-dot' : 'chevron-right', 16)}</button>`,
    )
    .join('')
  $('#people').innerHTML = [0, 1]
    .map((i) => {
      const name = nameAt(i)
      const button = $('.label[data-person="' + i + '"]')
      button.hidden = !name || !options.tags
      button.textContent = name || ''
      button.classList.toggle('ask', feed && pair[i]?.type === 'waiting')
      if (!name) return ''
      return `<button class="person ${button.classList.contains('ask') ? 'ask' : ''} ${person === i ? 'on' : ''}" data-person="${i}"><img class="portrait" src="${engine.portraits[i]}" alt=""><span><b>${esc(name)}</b><small class="${feed ? 'hostInfo' : ''}" id="state${i}"></small></span><span class="pip"></span></button>`
    })
    .join('')
  if (local) {
    const inspect = pair.some(Boolean)
      ? '<button class="secondary" data-act="signals">' + icon('history') + ' Recent signals</button>'
      : ''
    const possible = pair[0] && pair[1] && (pair[0].parent === pair[1].id || pair[1].parent === pair[0].id)
    $('#observations').innerHTML = liveReplay
      ? '<h2>Illustrated handoff</h2><p>This staged visit shows a parent and subagent linked by their host. Conversation text stays in the host.</p>' +
        inspect +
        '<button class="secondary" data-act="feed">Return to live view</button>'
      : `<h2>${disconnected ? 'Feed unavailable' : sessions.length + ' recent sessions'}</h2>
      ${sessions.length ? [0, 1].map((i) => `<label>Desk ${level * 2 + i + 1}<select data-desk="${i}"><option value="">Empty</option>${sessions.map((p) => `<option value="${esc(p.id)}" ${pair[i]?.id === p.id ? 'selected' : ''}>${esc(p.name)} · ${hosts[p.host]} · ${p.seat ? '#' + p.seat : p.id.slice(0, 5)}</option>`).join('')}</select></label>`).join('') : ''}
      ${inspect}
      ${possible ? '<button class="secondary" data-act="handoff">Illustrate parent link</button>' : ''}
      <p>${sessions.length ? 'Observed signals only. Characters represent the two selected sessions. Check questions and approvals in the original host.' : 'Connect Claude Code or Codex in the classic office, then start a session in your usual app.'}</p>
      <a class="secondary" href="index.html">Classic office ${icon('arrow-up-right')}</a>`
  }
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
function syncPair() {
  const byId = new Map(sessions.map((p) => [p.id, p]))
  const count = local ? floorCount() : Math.max(2, Math.ceil(sessions.length / 2))
  const next = Array.from({ length: count * 2 }, (_, i) =>
    chosen[i] === '' || byId.has(chosen[i]) ? chosen[i] : undefined,
  )
  const available = sessions.filter((p) => !next.includes(p.id)).map((p) => p.id)
  chosen = next.map((id) => id ?? available.shift())
  pair = chosen.slice(2 * level, 2 * level + 2).map((id) => byId.get(id))
  if (local && person >= 0 && !pair[person]) camera(-1)
}
async function poll() {
  try {
    const history = await api('events')
    const rows = observe(history)
      .sort((a, b) => b.at - a.at)
      .map((p) => {
        const character = prefs.custom?.[p.seat ? 'seat' + (p.seat - 1) : p.id]
        return { ...p, name: character?.name || p.name }
      })
    const changed = disconnected || JSON.stringify(rows) !== JSON.stringify(sessions)
    disconnected = false
    sessions = rows
    if (local && !liveReplay && changed) {
      syncPair()
      updatePanel()
    }
  } catch {
    sessions = []
    disconnected = true
    if (local) {
      liveReplay = false
      syncPair()
      updatePanel()
    }
  }
  setTimeout(poll, document.hidden ? 10000 : 2400)
}
function source(useLocal) {
  local = useLocal
  liveReplay = false
  if (!local && level > 1) {
    changeFloor(0)
    return
  }
  syncPair()
  changeStory(!local && level % 2 ? 'board' : 'visit', !local && options.motion)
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
  const feed = isFeed()
  if (dirty) settle = wall + 1200
  if (wall > settle && (modal.open || !(feed ? options.motion : playing)) && !dirty) return
  const active = playing && !feed && !modal.open
  const { duration } = engine.sequence
  if (active) {
    t += dt * speed
    if (t >= duration) {
      if (options.loop && !liveReplay) t %= duration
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
    observed: feed ? [pair[0]?.type, pair[1]?.type] : null,
    weather: options.weather,
    instant: !options.motion,
    quiet: !options.motion,
    director,
  })
  const tags = $$('.label')
  const [a, b] = result.labels
  const overlap = Math.abs(a.left - b.left) < 100 && Math.abs(a.top - b.top) < 33
  result.labels.forEach(({ left, top }, i) => {
    const tag = tags[i]
    tag.style.transform = `translate(${left.toFixed(1)}px,${(top - (overlap && i ? 30 : 0)).toFixed(1)}px) translate(-50%,-100%)`
    if (!$('#state' + i)) return
    const actor = result.actors[i]
    const state = feed
      ? [hosts[pair[i].host], pair[i].model].filter(Boolean).join(' · ') + ' · ' + activity[pair[i].type]
      : actor.walk > 0.06
        ? 'Walking'
        : actor.coffee > 0.1
          ? 'Coffee break'
          : actor.talk > 0.1
            ? 'Speaking'
            : actor.listen > 0.1
              ? 'Listening'
              : actor.type > 0.1
                ? i
                  ? 'Developing'
                  : 'Planning'
                : actor.sit > 0.5
                  ? 'Seated'
                  : 'Standing'
    label('#state' + i, state)
  })
  if (!feed) {
    const fmt = (v) => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0')
    $('#timeline').value = (1000 * t) / duration
    const caption = captions[kind][result.stage].replace('Theo', exampleName(1))
    label('#phase', liveReplay ? 'Illustrated link' : caption)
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
function layout(v) {
  sheet(
    'Studio layout',
    `<p>Resize the floor or rearrange the work area. Walking paths adapt to the furniture.</p>
 ${range('width', 'Width', 9, 11.4, 0.2, v.width)}
 ${range('depth', 'Depth', 7.2, 8.6, 0.2, v.depth)}
 ${range('deskShift', 'Left desk', -0.42, 0.42, 0.14, v.deskShift)}
 ${check('glass', 'Glass study', v.glass)}
 ${check('garden', level % 2 ? 'Drafting station' : 'Indoor planter', v.garden)}
 <button class="primary" data-act="apply">Apply layout</button>
 <button class="secondary" data-act="default">Restore defaults</button>`,
  )
}
const done = '<button class="primary" data-act="close">Done</button>'
function light() {
  const choices = (key, items, val) =>
    `<div class="choices">${Object.entries(items)
      .map(([id, n]) => `<button class="${id === String(val) ? 'on' : ''}" data-${key}="${id}">${n}</button>`)
      .join('')}</div>`
  sheet(
    'Light and seasons',
    `<h2>Time of day</h2>
 ${choices('minute', { local: 'Local time', early: 'Morning', gold: 'Sunset' }, options.minute === null ? 'local' : options.minute === 480 ? 'early' : options.minute === 980 ? 'gold' : '')}
 ${range('hour', 'Preview', 480, 1020, 5, Math.max(480, Math.min(1020, minutes())))}
 <h2>Outside the windows</h2>
 ${choices('season', { Auto: 'Auto', Spring: 'Spring', Summer: 'Summer', Autumn: 'Autumn', Winter: 'Winter' }, options.season)}
 <p>Auto follows the local calendar in the northern hemisphere. Golden hour peaks at 4:20 PM.</p>${done}`,
  )
}
function more() {
  sheet(
    'Motion and display',
    check('motion', 'Ambient motion and camera easing', options.motion) +
      check('weather', 'Seasonal particles', options.weather) +
      check('tags', 'Name tags', options.tags) +
      check('loop', 'Loop example scenes', options.loop) +
      done,
  )
}

function showSignals() {
  const rows = signalRows(pair)
  const child = pair.find((p) => p?.parent && pair.some((parent) => parent?.id === p.parent))
  const stamp = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
  const when = liveReplay ? 'At the start of the illustration' : 'At the last refresh'
  const note = child
    ? `${esc(child.name)} is a subagent of ${esc(pair.find((p) => p.id === child.parent).name)}. `
    : ''
  sheet(
    'Recent signals',
    `<p>${note}${when}, these were the latest events for the selected desks. Times are local.</p>
  <ol class="signals">${rows
    .map(
      (
        r,
      ) => `<li><img src="${engine.portraits[r.desk]}" class="portrait" alt="Desk ${level * 2 + r.desk + 1}"><div><b>${esc(r.name)} · ${esc(r.title)}</b><small>${esc(r.host)}${r.model ? ' · <span>' + esc(r.model) + '</span>' : ''}</small></div>
    <time datetime="${new Date(r.at).toISOString()}">${esc(stamp.format(r.at))}</time></li>`,
    )
    .join('')}</ol>
    <p>Only activity labels are shown. Check the original app for current requests and approvals.</p>${done}`,
  )
}
function handleAction(id) {
  const seq = engine.sequence
  switch (id) {
    case 'nextFloor':
      changeFloor((level + 1) % floorCount())
      break
    case 'prevFloor':
      changeFloor((level + floorCount() - 1) % floorCount())
      break
    case 'default':
      layout(level % 2 ? loftDefault : defaultLayout)
      break
    case 'apply': {
      const v = { ...defaultLayout }
      for (const key of Object.keys(v)) {
        const input = $('#' + key)
        v[key] = input.type === 'checkbox' ? input.checked : input.valueAsNumber
      }
      engine.rebuild({ ...v, floor: level % 2 }, season())
      options.plans[level] = v
      remember()
      changeStory(kind, playing)
      modal.close()
      break
    }
    case 'signals':
      showSignals()
      break
    case 'handoff':
      liveReplay = true
      changeStory('visit', true)
      break
    case 'feed':
      source(true)
      break
    case 'play':
      if (t >= seq.duration) t = 0
      playing = !playing
      break
    case 'replay':
      t = 0
      playing = true
      break
    case 'next':
      t = seq.chapters.find((n) => n > t + 0.02) ?? 0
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
      camera(-1)
      direct(next)
      break
    }
    case 'in':
      direct(false)
      engine.zoomBy(1.2)
      break
    case 'out':
      direct(false)
      engine.zoomBy(1 / 1.2)
      break
    case 'reset':
      camera(-1)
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
    if (button.id === 'edit') layout(layoutFor())
    if (button.id === 'light') light()
    if (button.id === 'more') more()
    if (button.id === 'local' || button.id === 'example') source(button.id === 'local')
    if (data.person) camera(person === +data.person ? -1 : +data.person)
    if (data.clip) changeStory(data.clip, true)
    if (data.act) handleAction(data.act)
    if (data.season || data.minute) {
      if (data.season) options.season = data.season
      else options.minute = { early: 480, gold: 980, local: null }[data.minute]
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
    if (a.type === 'checkbox' && a.id in defaults) {
      options[a.id] = a.checked
      remember()
      updatePanel()
    }
  })
  $('#observations').addEventListener('change', ({ target: s }) => {
    const i = +s.dataset.desk + level * 2
    const other = chosen.indexOf(s.value)
    if (s.value && other >= 0) chosen[other] = chosen[i] ?? ''
    chosen[i] = s.value
    syncPair()
    updatePanel()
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
      engine.zoomBy(Math.max(1, dist(q, other)) / Math.max(1, dist(p, other)))
    } else (e.shiftKey ? engine.pan : engine.orbit)(q[0] - p[0], q[1] - p[1])
    pointers.set(e.pointerId, q)
    dirty = true
  }
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (moved) return
    const r = canvas.getBoundingClientRect()
    const i = engine.pick(e.clientX - r.left, e.clientY - r.top)
    camera(i === person ? -1 : i)
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      direct(false)
      engine.zoomBy(Math.exp(-e.deltaY * 0.0014))
      dirty = true
    },
    { passive: false },
  )
  document.addEventListener('keydown', (e) => {
    if (modal.open) return
    if (e.key === 'Escape') camera(-1)
    if (e.target !== canvas) return
    const angles = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }
    if (angles[e.key]) engine.orbit(...angles[e.key])
    else if (['=', '+', '-'].includes(e.key)) engine.zoomBy(e.key === '-' ? 1 / 1.2 : 1.2)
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
  prefs = config
  if (window.gardenDesktop && prefs.glass === false) window.gardenDesktop.setGlass(false)
  storeKey = 'atelier:' + project.id
  try {
    saved = JSON.parse(localStorage.getItem(storeKey)) || {}
  } catch {}
  options = { ...defaults, ...saved, layout: { ...defaultLayout, ...saved.layout } }
  options.plans = { 0: options.layout, ...saved.plans }
  engine = mod.createStudio(canvas)
  engine.rebuild(layoutFor(), season())
  environment()
  source(project.explicit)
  bind()
  draw(performance.now())
  $('#loading').hidden = true
  poll()
  setInterval(environment, 30000)
}
start().catch((error) => {
  console.error(error)
  $('#loading').innerHTML =
    '<p>Unable to open the studio. Check WebGL 2 and your local server.</p><a href="index.html">Open classic office</a>'
})
