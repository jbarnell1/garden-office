import { bindPostcards, postcardControls } from './postcards.js'
import { bindRooms, roomControls } from './room-templates.js'
import { miniature } from './miniature.js'
import { floorNames } from './floor-names.js'
import { buildOffice } from './work.js'
import { showPlan, ticketTeam } from './planning.js'
import { esc, icon, secondary, range, check, display } from './studio-ui.js'
import { dimensions, zones, zoneNames, sampleRoles } from './architect.js'

const sliders = ['width', 'depth', 'deskShift']
const switches = ['glass', 'garden', 'veranda']

// Keep drafts inside the open editor. Only an explicit Apply changes the office.
export function openLayout({
  sheet,
  api,
  office,
  level,
  local,
  project,
  sessions,
  config,
  apply,
  light,
  furnish,
}) {
  const $ = (s) => document.querySelector(s),
    $$ = (s) => document.querySelectorAll(s)
  function roleRows(roles, recommendation) {
    return roles
      .map(
        (zone, i) =>
          `<label class="role"><span>${i + 1} · ${esc(recommendation?.roles[i].title ?? ((office.settings.roles[i] === zone && office.settings.titles?.[i]) || 'Desk'))}${recommendation ? '<small>' + esc(recommendation.roles[i].reason) + '</small>' : ''}</span><select data-title="${esc(recommendation?.roles[i]?.title ?? (office.settings.roles[i] === zone ? office.settings.titles?.[i] || '' : ''))}" data-zone="${i}">${zones.map((z) => `<option value="${z}" ${zone === z ? 'selected' : ''}>${zoneNames[z]}</option>`).join('')}</select></label>`,
      )
      .join('')
  }
  let draftLevel = level,
    names,
    draft,
    initial,
    scene,
    decor,
    useFrame,
    clearRoom,
    edited
  function geometry() {
    const plan = {}
    for (const key of sliders) plan[key] = $('#' + key).valueAsNumber
    for (const key of switches) plan[key] = $('#' + key).checked
    return plan
  }
  function resize(plan) {
    for (const k of sliders) {
      const slider = $('#' + k)
      slider.value = plan[k]
      slider.nextElementSibling.textContent = display(k, slider.value)
    }
    for (const k of switches) $('#' + k).checked = plan[k]
  }
  function layout(reset = false) {
    scene = undefined
    decor = undefined
    useFrame = undefined
    draftLevel = level
    names = reset ? [] : floorNames(config().floorNames)
    const v = reset
      ? { ...dimensions(local ? project.id : 'canopy', level, 4), veranda: !local }
      : office.floors[level].plan
    const roles = reset ? (local ? [] : sampleRoles) : office.settings.roles
    sheet(
      'Office layout',
      `<div id="layoutEditor"><p>${local ? 'Plan your project or leave desks unreserved to follow active sessions.' : 'Try a new layout for the example office.'} Resizing applies to all floors.</p>
 <div id="draftFloor">
  <div id="draftModel"></div>
  <div><div class="between">
  <button data-flip="-1" aria-label="Preview previous floor">${icon('chevron-left')}</button>
  <label for="floorName" id="draftLabel" aria-live="polite"></label>
  <button data-flip="1" aria-label="Preview next floor">${icon('chevron-right')}</button>
  </div><input type="text" id="floorName" aria-label="Floor name" maxlength="20" autocomplete="off"></div>
 </div>
 <button type="button" data-furnish>${icon('palette', 18)}<span>Furnishings</span><small>Decorate in 3D</small>${icon('chevron-right', 15)}</button>
 ${roomControls()}
 ${postcardControls()}
 ${range('width', 'Width', 9.6, 17.6, 0.2, v.width)}
 ${range('depth', 'Depth', 7.6, 12.6, 0.2, v.interior ?? v.depth)}
 ${range('deskShift', 'Front bay', -0.28, 0.28, 0.14, v.deskShift)}
 ${check('glass', 'Glass study', reset ? true : (config().glass ?? true))}
 ${check('garden', 'Planter or drafting table', v.garden)}
 ${check('veranda', 'Meeting terrace', !!v.veranda)}
 <h2>Team plan</h2>
 <label class="role">${local ? 'Reserved desks' : 'People'}<input type="number" id="count" min="${local ? 0 : 1}" max="50" value="${roles.length}"></label>
 <div class="duo">${secondary('suggest', 'Suggest team') + secondary('recommend', 'Fit roles to size')}</div>
 <details class="team-preset"><summary>Ticket team preset</summary>
 <div class="team-types"><label for="workers">Workers</label><input id="workers" type="number" min="1" max="48" value="${Math.min(48, Math.max(1, roles.length > 2 ? roles.length - 2 : 3))}"><button class="secondary" data-act="ticketTeam">Preview team</button></div>
 <small>One lead, one desk per worker and an independent reviewer.</small></details>
 <div id="reserveLine" ${!reset && config().reviewSeat ? '' : 'hidden'}>${check('reserveReview', 'Keep the review desk free', !reset && !!config().reviewSeat)}</div>
 <small id="reason">${local && !project.simulation ? 'Suggestions use local Git history and recent activity labels. This never starts a session.' : 'Suggestions use example history.'}</small>
 <div id="proposal"></div><div id="roles">${roleRows(roles)}</div><div class="sticky"><strong id="estimate"></strong>
 <button class="primary" data-act="apply">Apply layout</button></div>${secondary('default', 'Preview defaults')}</div>`,
    )
    $('#reserveReview').value = reset ? '' : (config().reviewSeat ?? '')
    initial = reset ? null : JSON.stringify(controls())
    clearRoom = bindRooms($('#room-templates'), {
      current: () => ({ plan: geometry(), decor: decor ?? light.decor }),
      preview(room) {
        const label = $('#layoutEditor [data-furnish] small')
        const before = { plan: geometry(), decor, initial, draftLevel, label: label.textContent }
        edited()
        initial = null
        resize(room.plan)
        decor = room.decor
        label.textContent = 'Room preview'
        estimate()
        return () => {
          resize(before.plan)
          decor = before.decor
          initial = before.initial
          draftLevel = before.draftLevel
          label.textContent = before.label
          estimate()
        }
      },
    })
    edited = bindPostcards($('#postcards'), {
      current() {
        if (!$('#count').checkValidity() || !$('#count').value) throw RangeError()
        return { plan: controls(), light: { ...(scene ?? light), decor: decor ?? light.decor } }
      },
      preview({ plan, light }) {
        recommendation++
        clearRoom()
        scene = light
        decor = light.decor ?? {}
        $('#layoutEditor [data-furnish] small').textContent = 'From postcard'
        initial = null
        draftLevel = 0
        clearReservation()
        resize(plan)
        $('#count').value = plan.roles.length
        $('#roles').innerHTML = roleRows(plan.roles)
        $('#proposal').replaceChildren()
        $('#reason').textContent =
          'Desk roles from the postcard. Your own names and pinned workers stay here.'
        estimate()
      },
    })
    estimate()
    bindEditor()
  }
  const selectedRoles = () => Array.from($$('[data-zone]'), (e) => e.value)
  function clearReservation() {
    $('#reserveLine').hidden = true
    $('#reserveReview').checked = false
    $('#reserveReview').value = ''
  }
  function estimate() {
    const count = $('#count').valueAsNumber
    const valid = $('#count').value && $('#count').checkValidity()
    $('[data-act=apply]').disabled = !valid
    if (!valid) {
      $('#estimate').textContent = 'Choose a whole number up to 50'
      return
    }
    if (selectedRoles().length !== count) {
      clearReservation()
      $('#proposal').replaceChildren()
      const roles = selectedRoles()
      $('#roles').innerHTML = roleRows(
        Array.from({ length: count }, (_, i) => roles[i] ?? sampleRoles[i] ?? 'studio'),
      )
    }
    draft = buildOffice(
      local ? project.id : 'canopy',
      { ...readDraft(), floorNames: [] },
      local ? sessions : null,
      Date.now(),
      office.linkedWorkspace,
    )
    const total = draft.floors.length
    $('#estimate').textContent =
      draft.capacity + ' desks per floor · ' + total + (total === 1 ? ' floor' : ' floors')
    preview()
  }
  function preview() {
    const total = draft.floors.length
    draftLevel = Math.min(Math.max(draftLevel, 0), total - 1)
    const model = draft.floors[draftLevel]
    $('#draftModel').innerHTML = miniature(model, true)
    $('#draftLabel').textContent = 'Floor ' + (draftLevel + 1) + ' of ' + total
    $('#floorName').placeholder = model.plan.name
    $('#floorName').value = names[draftLevel] || ''
    for (const b of $$('[data-flip]')) b.disabled = total === 1
  }
  // Renaming a room must not apply the current floor's dimensions to the
  // others or move desks whose positions were preserved by an earlier visit.
  function readDraft() {
    const changed = controls()
    const settings = JSON.stringify(changed) === initial ? config() : changed
    return { ...settings, assigned: config().assigned, floorNames: floorNames(names) }
  }
  function controls() {
    const settings = {
      ...geometry(),
      roles: selectedRoles(),
      cast: config().cast,
      ...(!local && config().costumes && { costumes: config().costumes }),
      titles: Array.from($$('[data-zone]'), (e) => e.dataset.title),
      pins: config().pins,
      ...(config().homes && { homes: config().homes }),
    }
    if ($('#reserveReview').checked) settings.reviewSeat = +$('#reserveReview').value
    return settings
  }
  let recommendation = 0
  async function suggest(mode) {
    const reason = $('#reason')
    const version = ++recommendation
    const preset = mode === 'ticketTeam'
    const size = mode === 'suggest' ? 'auto' : $('#count').valueAsNumber
    if (preset && (!$('#workers').checkValidity() || !Number.isInteger($('#workers').valueAsNumber))) {
      reason.textContent = 'Choose 1–48 workers.'
      return
    }
    if (!preset && size !== 'auto' && (!Number.isInteger(size) || size < 1 || size > 50)) {
      reason.textContent = 'Choose 1–50 desks first.'
      return
    }
    reason.textContent = 'Checking the change history…'
    try {
      const rec = preset
        ? ticketTeam($('#workers').valueAsNumber)
        : await api('plan?refresh&size=' + size + (local ? '' : '&sample=1'))
      if (!reason.isConnected || recommendation !== version) return
      edited()
      reason.textContent = rec.reason
      $('#count').value = rec.count
      $('#roles').innerHTML = roleRows(
        rec.roles.map((r) => (r.room === 'front' ? 'intake' : r.room)),
        rec,
      )
      clearReservation()
      if (rec.reviewSeat && local) {
        $('#reserveLine').hidden = false
        $('#reserveReview').value = rec.reviewSeat
        $('#reserveReview').checked = true
      }
      estimate()
      showPlan($('#proposal'), rec, local && !project.hosted)
    } catch {
      if (recommendation === version) reason.textContent = 'Could not read the team plan.'
    }
  }

  function bindEditor() {
    const root = $('#layoutEditor')
    root.querySelector('[data-furnish]').onclick = () =>
      furnish({
        original: light.decor,
        value: decor ?? light.decor,
        change: (value, commitFrame) => {
          decor = value
          useFrame = commitFrame
          clearRoom()
          edited()
          root.querySelector('[data-furnish] small').textContent = 'Ready to apply'
        },
      })
    root.oninput = ({ target: a }) => {
      if (a.closest('#postcards, #room-templates')) return
      if (sliders.includes(a.id) || switches.includes(a.id)) clearRoom()
      if (a.id === 'floorName') {
        names[draftLevel] = a.value
        return
      }
      edited()
      if (a.id === 'count' || a.id === 'workers') recommendation++
      if (a.dataset.zone !== undefined) {
        if (+a.dataset.zone + 1 === +$('#reserveReview').value && a.value !== 'review') clearReservation()
        a.dataset.title = ''
        a.previousElementSibling.textContent = +a.dataset.zone + 1 + ' · Desk'
        $('#proposal').replaceChildren()
      }
      if ($('#estimate') && a.id !== 'workers') estimate()
    }
    root.onclick = (e) => {
      const button = e.target.closest('button')
      if (button?.dataset.flip) {
        const total = draft.floors.length
        draftLevel = (draftLevel + Number(button.dataset.flip) + total) % total
        preview()
        return
      }
      const id = button?.dataset.act
      switch (id) {
        case 'default':
          layout(true)
          break
        case 'ticketTeam':
        case 'recommend':
        case 'suggest':
          suggest(id)
          break
        case 'apply':
          useFrame?.()
          apply(readDraft(), scene && { ...scene, decor }, decor)
          break
      }
    }
  }
  layout()
}
