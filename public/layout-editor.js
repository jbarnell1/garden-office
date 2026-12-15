import { showPlan, ticketTeam } from './planning.js'
import { esc, secondary, range, check } from './studio-ui.js'
import { dimensions, capacityOf, zones, zoneNames, sampleRoles } from './architect.js'

// Keep drafts inside the open editor. Only an explicit Apply changes the office.
export function openLayout({ sheet, api, office, level, local, project, config, apply }) {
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
  function layout(reset = false) {
    const v = reset ? dimensions(local ? project.id : 'canopy', level, 4) : office.floors[level].plan
    const roles = reset ? (local ? [] : sampleRoles) : office.settings.roles
    sheet(
      'Office layout',
      `<div id="layoutEditor"><p>${local ? 'Plan your project or leave desks unreserved to follow active sessions.' : 'Try a new layout for the example office.'} Resizing applies to all floors.</p>
 ${range('width', 'Width', 9.6, 17.6, 0.2, v.width)}
 ${range('depth', 'Depth', 7.6, 12.6, 0.2, v.depth)}
 ${range('deskShift', 'Front bay', -0.28, 0.28, 0.14, v.deskShift)}
 ${check('glass', 'Glass study', reset ? true : (config().glass ?? true))}
 ${check('garden', 'Planter or drafting table', v.garden)}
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
    const cap = capacityOf($('#width').valueAsNumber, $('#depth').valueAsNumber)
    const valid = $('#count').value && $('#count').checkValidity()
    const total = Math.ceil(Math.max(1, count, ...office.occupied.keys()) / cap)
    $('#estimate').textContent = valid
      ? cap + ' desks per floor · ' + total + (total === 1 ? ' floor' : ' floors')
      : 'Choose a whole number up to 50'
    $('[data-act=apply]').disabled = !valid
    if (valid && selectedRoles().length !== count) {
      clearReservation()
      $('#proposal').replaceChildren()
      const roles = selectedRoles()
      $('#roles').innerHTML = roleRows(
        Array.from({ length: count }, (_, i) => roles[i] ?? sampleRoles[i] ?? 'studio'),
      )
    }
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
    root.oninput = ({ target: a }) => {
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
      const id = e.target.closest('button')?.dataset.act
      switch (id) {
        case 'default':
          layout(true)
          break
        case 'ticketTeam':
        case 'recommend':
        case 'suggest':
          suggest(id)
          break
        case 'apply': {
          const settings = {
            roles: selectedRoles(),
            cast: config().cast,
            titles: Array.from($$('[data-zone]'), (e) => e.dataset.title),
            pins: config().pins,
            assigned: config().assigned,
          }
          if ($('#reserveReview').checked) settings.reviewSeat = +$('#reserveReview').value
          for (const key of ['width', 'depth', 'deskShift']) settings[key] = $('#' + key).valueAsNumber
          for (const key of ['glass', 'garden']) settings[key] = $('#' + key).checked
          apply(settings)
          break
        }
      }
    }
  }
  layout()
}
