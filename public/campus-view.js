import {
  demoCampus,
  officeLabel,
  describeOffice,
  activityLabel,
  intakeReason,
  officeReading,
} from './campus.js'
import { arrive, bindCampusZoom } from './zoom-navigation.js'
import { visitMast } from './visit-controls.js'
import { esc, icon } from './studio-ui.js'

function surveyButton(rows, hosted, claude) {
  if (claude)
    return claude.length > 6
      ? '<button type="button" class="secondary" data-next-offices>Next six</button>'
      : ''
  if (hosted)
    return rows[0].active
      ? ''
      : `<button class="secondary" data-sample-check>${icon('eye')} Try a check</button>`
  return `<button class="secondary" data-survey title="Check open desks and local hooks once in visited offices and their connected worktrees">${icon('eye')} Check other offices</button>`
}

function markup(rows, hosted, claude, title) {
  const maps = rows
    .map((office, i) => {
      const label = officeLabel(office)
      return `<button class="campus-stop" data-site="${i}" title="${esc(label)} · ${esc(describeOffice(office))}" ${office.active ? 'aria-current="location"' : ''}>
      <span class="campus-pin"><b dir="auto">${esc(label)}</b><span class="campus-hint" hidden></span></span>
    </button>`
    })
    .join('')
  return `<section id="campus">
    <div id="campus-plot">${maps}</div>
    ${visitMast(title, false, true)}
    <div class="campus-dock">
      <div class="campus-readout" aria-live="polite"></div>
      ${surveyButton(rows, hosted, claude)}
      <button class="primary" data-visit-site></button>
    </div>
    <div class="campus-status" role="status"></div>
  </section>`
}

// A single 3D renderer serves the room, building and campus. The map keeps
// focus within the existing sheet. Moving the canvas preserves its context.
export function campusView({
  project,
  desktop,
  sheet,
  canvas,
  engine,
  beforeSwitch,
  live,
  motion,
  refresh,
  headquarters,
  building,
  currentDesign,
}) {
  const modal = document.getElementById('sheet')
  let view,
    readKey,
    opening = false
  function remember(region, floors) {
    if (!project.explicit || project.simulation || !desktop?.officeDesign) return
    const design = region + ':' + floors
    if (design === readKey) return
    readKey = design
    desktop.officeDesign(region, floors).catch(() => {
      if (readKey === design) readKey = undefined
    })
  }
  function stop(paging = false) {
    if (!view) return
    const { model, root, tab, anchor, timer } = view
    if (!paging && view.claude) desktop.leaveClaudeCampus().catch(() => {})
    view = undefined
    clearInterval(timer)
    anchor.after(canvas)
    anchor.remove()
    canvas.tabIndex = tab
    root.remove()
    model.dispose()
    if (!project.hosted && !modal.open && document.activeElement === document.body) {
      document.getElementById('projectSwitch')?.focus({ preventScroll: true })
    }
    if (project.hosted && location.hash === '#campus')
      history.replaceState(null, '', location.pathname + location.search)
    refresh()
  }
  modal.addEventListener('close', () => {
    if (!modal.open) stop()
  })

  function canCheck() {
    const active = document.activeElement
    return !modal.open && !active?.isContentEditable && !active?.matches('input, textarea, select')
  }

  if (!project.hosted && project.explicit && desktop?.checkOffices) {
    window.addEventListener('garden-campus-check', () => {
      if (view) return view.check?.(true)
      if (canCheck()) open('check')
    })
  }

  async function open(shortcut = false, claude, offset = 0) {
    if (view || opening) return
    opening = true
    const hosted = !!project.hosted
    const canShow = () =>
      hosted || (shortcut ? canCheck() : modal.open && (claude || modal.querySelector('#projectShelf,#hq-visit')))
    try {
      const rows = hosted
        ? demoCampus(location.hash)
        : claude
          ? claude.slice(offset, offset + 6)
          : await desktop.campus()
      // A new dialog might have opened while the shelf was loading. Never
      // replace another editor, or reopen a sheet the user just closed.
      if (!canShow()) return
      if (!rows?.length) {
        if (shortcut === 'visit') sheet('Project campus', '<p>Open a project folder to place it on campus.</p>')
        return
      }
      if (hosted && shortcut === 'zoom' && !rows.some((row) => row.active)) {
        const design = currentDesign()
        const home = rows.find((row) => row.region === design.region) ?? rows[0]
        Object.assign(home, design, { active: true, description: 'Return to your building.' })
      }
      const title = claude ? 'Claude campus' : 'Project campus'
      // The shared island has no project key and never participates in a survey.
      const sites =
        claude || !headquarters
          ? rows
          : [
              ...rows,
              {
                name: 'Headquarters',
                headquarters: true,
                floors: 4,
                region: 'atlantic',
                description: 'Meet Maya and explore four floors.',
              },
            ]
      sheet(title, markup(sites, hosted, claude, title))
      const root = document.querySelector('#campus')
      const plot = root.querySelector('#campus-plot')
      const model = engine.createCampus(sites)
      const anchor = document.createComment('office canvas')
      canvas.before(anchor)
      const tab = canvas.tabIndex
      canvas.tabIndex = -1
      plot.before(canvas)
      const pins = [...root.querySelectorAll('[data-site]')]
      const go = root.querySelector('[data-visit-site]')
      const survey = root.querySelector('[data-survey], [data-sample-check]')
      const status = root.querySelector('.campus-status')
      const target = root.querySelector('.campus-readout')
      let chosen = Math.max(
          0,
          rows.findIndex((r) => r.active),
        ),
        busy = false
      let reading,
        selection = 0
      const state = (view = { root, model, anchor, tab, pins, time: 0, claude: !!claude })
      const current = () => view === state && modal.open && root.isConnected
      function describe(index) {
        selection++
        chosen = index
        const row = sites[index]
        for (const [i, pin] of pins.entries()) pin.classList.toggle('selected', i === index)
        const reason = row.headquarters
          ? 'Four floors · Meet Maya'
          : intakeReason(reading?.counts.get(row.key))
        target.innerHTML = `<strong dir="auto">${esc(officeLabel(row))}</strong><span>${esc(reason ?? describeOffice(row))}</span>`
        if (hosted && !reading) status.textContent = row.description
        go.innerHTML =
          (row.headquarters
            ? 'Enter HQ'
            : claude
              ? 'Review folder'
              : row.active
                ? 'Back to office'
                : row.duplicate
                  ? 'Check location'
                  : 'Visit office') + icon('arrow-up-right')
      }
      function counts() {
        const now = Date.now()
        if (claude && !activityLabel(rows[0].counts, now)) {
          stop()
          sheet('Claude campus', '<p>Folder list expired. Choose Claude across folders again to refresh.</p>')
          modal.querySelector('[data-act="close"]')?.focus()
          return
        }
        if (reading && !reading.fresh(now)) {
          reading = undefined
          describe(chosen)
          status.textContent = 'Counts expired. Check again for a fresh view.'
        }
        for (const [i, row] of rows.entries()) {
          const info = claude ? row.counts : row.active && !hosted ? live() : reading?.counts.get(row.key)
          const label = hosted && !info?.waiting ? undefined : activityLabel(info, now)
          const hint = pins[i].querySelector('.campus-hint')
          let text = label
          if (claude && !info.waiting && !info.working) text = 'Idle'
          if (row.active) text = label && (info.waiting || info.working) ? 'Here · ' + label : 'Here'
          if (hint.textContent !== (text ?? '')) {
            hint.textContent = text ?? ''
            pins[i].setAttribute('aria-label', officeLabel(row) + (text ? ' · ' + text : ''))
          }
          hint.hidden = !text
          pins[i].classList.toggle('waiting', !!(label && info?.waiting))
        }
      }
      async function visit(i, approach = false) {
        if (busy || !current()) return
        if (sites[i].headquarters) {
          stop()
          headquarters()
          return
        }
        const row = rows[i]
        if (row.active) {
          modal.close()
          if (approach) {
            stop()
            building()
          }
          return
        }
        if (hosted) {
          if (approach) {
            // Only authored demo routes reach here. Consume the arrival hint
            // once on load so a later refresh follows the ordinary deep link.
            history.replaceState({ building: row.key }, '', row.key)
            location.reload()
            return
          }
          location.hash = row.key
          return
        }
        busy = true
        try {
          await beforeSwitch()
          if (!current()) return
          if (claude) {
            if (!(await desktop.visitClaude(row.key)))
              status.textContent = 'Folder not opened. Check again if the session changed.'
          } else await desktop.visitProject(row.key, approach)
        } catch {
          status.textContent = 'Open this folder again from Project offices.'
        } finally {
          busy = false
        }
      }
      for (const [i, pin] of pins.entries()) {
        pin.onfocus = pin.onpointerenter = () => describe(i)
        pin.onclick = () => visit(i)
        pin.onkeydown = (e) => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
          e.preventDefault()
          const delta = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1
          pins[(i + delta + pins.length) % pins.length].focus()
        }
      }
      if (!claude) bindCampusZoom(plot, (index) => visit(index, true))
      if (shortcut === 'zoom') arrive(root, false, motion())
      go.onclick = () => visit(chosen)
      if (claude) {
        const pager = root.querySelector('[data-next-offices]')
        if (pager) {
          const next = offset + rows.length < claude.length ? offset + rows.length : 0
          pager.textContent = next ? 'Next folders' : 'First folders'
          pager.onclick = () => {
            if (!busy && current()) {
              stop(true)
              open(false, claude, next)
            }
          }
        }
        const summary = pager
          ? `${offset + 1}–${offset + rows.length} of ${claude.length} folders`
          : 'Active Claude sessions'
        status.textContent = summary + ' · Snapshot clears in one minute'
        state.timer = setInterval(counts, 1000)
      }
      if (survey) {
        survey.disabled = rows.length < 2
        status.textContent =
          rows.length < 2
            ? 'Open another project to add its building.'
            : 'Check open desks and local hooks once, including connected worktrees.'
        function focusWaiting(from = pins.indexOf(document.activeElement)) {
          const next = reading.next(from)
          if (next === undefined) return
          const prior = selection
          pins[next].focus({ preventScroll: true })
          // An already focused pin or a background window gets no focus event.
          if (selection === prior) describe(next)
        }
        state.check = async (shortcut) => {
          if (busy || survey.disabled || !current()) return
          if (shortcut && reading?.fresh(Date.now())) return focusWaiting()
          const prior = document.activeElement
          survey.disabled = true
          reading = undefined
          describe(chosen)
          const startingSelection = selection
          counts()
          status.textContent = 'Checking other offices…'
          try {
            const result = hosted
              ? rows.map(({ key }) => {
                  const approvals = Number(key === '#morning')
                  return { key, counts: { at: Date.now(), working: 0, waiting: approvals, approvals } }
                })
              : await desktop.checkOffices()
            if (!current()) return
            reading = officeReading(rows, result)
            counts()
            if (!reading) return
            const key = desktop?.platform === 'darwin' ? '⌘⇧L' : 'Ctrl+Shift+L'
            const partial = reading.missing || reading.partial
            const summary =
              reading.waiting === 0
                ? partial
                  ? 'Partial check'
                  : 'No other requests found'
                : reading.waiting === 1
                  ? '1 other office needs you'
                  : reading.waiting + ' other offices need you'
            const hint = partial
              ? 'Some counts unavailable'
              : reading.waiting > 1
                ? key + ' for next'
                : reading.overlap
                  ? 'Shared checkouts counted once'
                  : 'Counts clear in one minute'
            status.textContent =
              reading.missing === rows.length - 1
                ? 'Other offices unavailable. Reopen a folder to check it.'
                : summary + ' · ' + hint
            const held =
              document.activeElement === prior ||
              (prior === survey && document.activeElement === document.body)
            if (!busy && held && selection === startingSelection) focusWaiting(-1)
            else describe(chosen)
          } catch {
            if (current()) status.textContent = 'Counts unavailable. Try again.'
          } finally {
            survey.disabled = false
            if (current() && prior === survey && document.activeElement === document.body)
              survey.focus({ preventScroll: true })
          }
        }
        survey.onclick = () => state.check(false)
        state.timer = setInterval(counts, 1000)
      }
      describe(chosen)
      counts()
      if (!current()) return
      root.querySelector('.campus-close').focus({ preventScroll: true })
      refresh()
      if (shortcut === 'check') state.check?.(true)
    } catch (error) {
      const showError = canShow() || (modal.open && modal.querySelector('#campus'))
      stop()
      if (showError)
        sheet('Project campus', '<p>Couldn’t open the campus. Choose a folder from the project menu.</p>')
      console.warn(error)
    } finally {
      opening = false
    }
  }
  function draw(dt, dirty) {
    if (!view) return false
    if (!modal.open || !view.root.isConnected) {
      stop()
      return false
    }
    if (motion()) view.time += dt
    const spots = view.model.render(view.time)
    if (spots !== view.spots || dirty)
      for (const [i, spot] of spots.entries()) {
        const el = view.pins[i]
        el.style.left = spot.x + 'px'
        el.style.top = spot.y + 'px'
        el.style.width = spot.width + 'px'
        el.style.height = (spot.y - spot.center) * 2.2 + 19 + 'px'
      }
    view.spots = spots
    return true
  }
  // Navigation only. The explicit check shortcut separately requests a survey.
  return { open, remember, draw, zoom: () => open('zoom'), visit: () => open('visit') }
}
