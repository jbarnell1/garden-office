import {
  demoCampus,
  demoPlot,
  harbor,
  harborSize,
  officeLabel,
  describeOffice,
  activityLabel,
  intakeReason,
  officeReading,
} from './campus.js'
import { arrive, bindCampusZoom } from './zoom-navigation.js'
import { visitMast } from './visit-controls.js'
import { esc, icon } from './studio-ui.js'
import { locations } from './climate.js'

// The boat and the harbor light are ordinary buttons that happen to float.
// Where there is no open water for one, it waits in the dock instead.
function ways({ offices, pages, rows }, hosted, claude) {
  const boat =
    pages > 1
      ? `<button type="button" class="campus-way" data-next-offices>${icon('sailboat', 15)} <span></span></button>`
      : ''
  const check = claude
    ? ''
    : hosted
      ? offices[0].active
        ? ''
        : `<button type="button" class="campus-way" data-sample-check>${icon('eye', 15)} <span>Who needs me?</span></button>`
      : rows.length
        ? `<button type="button" class="campus-way" data-survey title="Check open desks and local hooks once in your offices and their connected worktrees">${icon('eye', 15)} <span>Who needs me?</span></button>`
        : ''
  return boat + check
}

function markup(sites, trip, hosted, claude, title) {
  const maps = sites
    .map((office, i) => {
      if (office.plot)
        return `<button class="campus-stop campus-ground" data-plot aria-label="Open ground. Start a project here">
      <span class="campus-pin"><b>${icon('plus', 15)} Open ground</b></span>
    </button>`
      const label = officeLabel(office)
      return `<button class="campus-stop" data-site="${i}" title="${esc(label)} · ${esc(describeOffice(office))}" ${office.active ? 'aria-current="location"' : ''}>
      <span class="campus-pin"><b dir="auto">${esc(label)}</b><span class="campus-hint" hidden></span></span>
    </button>`
    })
    .join('')
  return `<section id="campus">
    <div id="campus-plot">${maps}${ways(trip, hosted, claude)}</div>
    ${visitMast(title, false, true)}
    <div class="campus-dock">
      <button class="campus-sign" data-visit-site>
        <span class="campus-readout" aria-live="polite"></span><span class="campus-go"></span>
      </button>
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
  // Paging keeps the snapshot, the check and the dialog. Leaving drops them.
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
    if (!paging && project.hosted && location.hash === '#campus')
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

  async function open(shortcut = false, claude, leg = {}) {
    if (view || opening) return
    opening = true
    const hosted = !!project.hosted
    const canShow = () =>
      hosted ||
      (shortcut === 'sail'
        ? modal.open
        : shortcut
          ? canCheck()
          : modal.open && (claude || modal.querySelector('#projectShelf,#hq-visit')))
    try {
      const sample = hosted && demoCampus(location.hash)
      const sent =
        leg.sent ?? (hosted ? [...sample, demoPlot(sample)] : claude ? claude : await desktop.campus())
      // A new dialog might have opened while the shelf was loading. Never
      // replace another editor, or reopen a sheet the user just closed.
      if (!canShow()) return
      if (!sent?.length) {
        if (shortcut === 'visit') sheet('Project campus', '<p>Open a project folder to place it on campus.</p>')
        return
      }
      if (hosted && shortcut === 'zoom' && !sent.some((row) => row.active)) {
        const design = currentDesign()
        const home = sent.find((row) => row.region === design.region) ?? sent[0]
        Object.assign(home, design, { active: true, description: 'Return to your building.' })
      }
      const trip = harbor(sent, leg.page ?? Math.floor(Math.max(0, sent.findIndex((row) => row.active)) / harborSize))
      const { offices, rows, start, plot } = trip
      const title = claude ? 'Claude campus' : 'Project campus'
      // The shared island has no project key and never participates in a survey.
      const sites =
        claude || !headquarters
          ? rows
          : [
              ...rows,
              ...(plot ? [plot] : []),
              {
                name: 'Headquarters',
                headquarters: true,
                floors: 4,
                region: 'atlantic',
                description: 'Meet Maya and explore four floors.',
              },
            ]
      sheet(title, markup(sites, trip, hosted, claude, title))
      const root = document.querySelector('#campus')
      const map = root.querySelector('#campus-plot')
      const model = engine.createCampus(sites)
      const anchor = document.createComment('office canvas')
      canvas.before(anchor)
      const tab = canvas.tabIndex
      canvas.tabIndex = -1
      map.before(canvas)
      const pins = [...root.querySelectorAll('.campus-stop')]
      const go = root.querySelector('[data-visit-site]')
      const survey = root.querySelector('[data-survey], [data-sample-check]')
      const boat = root.querySelector('[data-next-offices]')
      const status = root.querySelector('.campus-status')
      const target = root.querySelector('.campus-readout')
      let chosen = Math.max(
          0,
          rows.findIndex((r) => r.active),
        ),
        busy = false
      let reading = leg.reading,
        selection = 0
      const state = (view = { root, model, anchor, tab, pins, survey, boat, time: 0, claude: !!claude })
      const current = () => view === state && modal.open && root.isConnected
      function describe(index, greet = false) {
        selection++
        const fresh = greet && (index !== chosen || !!sites[index].plot)
        chosen = index
        const row = sites[index]
        for (const [i, pin] of pins.entries()) pin.classList.toggle('selected', i === index)
        const reason = row.headquarters
          ? 'Four floors · Meet Maya'
          : row.plot
            ? 'Room for a project · ' + locations[row.region]
            : intakeReason(reading?.counts.get(row.key))
        const name = row.plot ? 'Open ground' : officeLabel(row)
        target.innerHTML = `<strong dir="auto">${esc(name)}</strong><span>${esc(reason ?? describeOffice(row))}</span>`
        if (hosted && !reading)
          status.textContent = row.plot ? 'In the desktop app, choose a folder and its office is built here.' : row.description
        // The outline fills in while someone is considering it.
        model.look(index, fresh)
        refresh()
        go.querySelector('.campus-go').innerHTML =
          (row.headquarters
            ? 'Enter HQ'
            : row.plot
              ? hosted
                ? 'See it built'
                : 'Choose a folder'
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
          model.shine(false)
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
        if (boat) {
          // Somebody waiting out of sight is news the boat can carry.
          const beyond = offices.filter(
            (row, i) => (i < start || i >= start + rows.length) && reading?.counts.get(row.key)?.waiting,
          ).length
          const text = beyond ? beyond + ' waiting there' : trip.next ? 'More offices' : 'First harbor'
          const label = boat.querySelector('span')
          if (label.textContent !== text) label.textContent = text
          boat.classList.toggle('waiting', !!beyond)
        }
      }
      async function visit(i, approach = false) {
        if (busy || !current()) return
        if (sites[i].headquarters) {
          stop()
          headquarters()
          return
        }
        if (sites[i].plot) return build()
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
      // The folder picker belongs to the desktop app. Closing it without a
      // choice leaves the campus exactly as it was.
      async function build() {
        if (hosted) {
          location.hash = plot.key
          return
        }
        busy = true
        try {
          await beforeSwitch()
          if (current()) await desktop.chooseProject()
        } catch {
          status.textContent = 'Couldn’t open a folder. Try again.'
        } finally {
          busy = false
        }
      }
      // Cross to another harbor. The snapshot and any fresh check come along.
      async function sail(page = trip.next, focus) {
        if (busy || !current()) return
        busy = true
        if (motion() && model.marks.boat) {
          model.sail()
          refresh()
          await new Promise((done) => setTimeout(done, 620))
          if (!current()) return
        }
        busy = false
        stop(true)
        await open('sail', claude, { sent, page, reading, focus, note: reading && status.textContent })
      }
      map.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return
        const { left, top } = canvas.getBoundingClientRect()
        model.stir(e.clientX - left, e.clientY - top)
      })
      if (boat) {
        boat.onclick = () => sail()
        boat.onpointerenter = (e) => e.pointerType === 'mouse' && model.hail()
      }
      for (const [i, pin] of pins.entries()) {
        pin.onfocus = () => describe(i)
        pin.onpointerenter = () => describe(i, true)
        // The dock keeps the choice. The water in the outline runs out.
        if (sites[i].plot)
          pin.onpointerleave = pin.onblur = () => {
            if (document.activeElement === pin || go.matches(':hover, :focus')) return
            model.look(-1)
            refresh()
          }
        pin.onclick = () => visit(i)
        pin.onkeydown = (e) => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
          e.preventDefault()
          const delta = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1
          pins[(i + delta + pins.length) % pins.length].focus()
        }
      }
      if (!claude) bindCampusZoom(map, (index) => visit(index, true))
      if (shortcut === 'zoom' || shortcut === 'sail') arrive(root, false, motion())
      go.onclick = () => visit(chosen)
      if (claude) {
        const summary = boat
          ? `${start + 1}–${start + rows.length} of ${claude.length} folders`
          : 'Active Claude sessions'
        status.textContent = summary + ' · Snapshot clears in one minute'
        state.timer = setInterval(counts, 1000)
      }
      if (survey) {
        survey.hidden = offices.length < 2
        if (!hosted)
          status.textContent =
            offices.length < 2
              ? 'Choose open ground to give another project its own building.'
              : 'The harbor light checks open desks and local hooks once.'
        // Indices in a reading run across every harbor, not only this one.
        function focusWaiting(from = pins.indexOf(document.activeElement)) {
          const next = reading.next(from < 0 || from >= rows.length ? -1 : start + from)
          if (next === undefined) return
          if (next < start || next >= start + rows.length) return sail(Math.floor(next / harborSize), next)
          const prior = selection
          pins[next - start].focus({ preventScroll: true })
          // An already focused pin or a background window gets no focus event.
          if (selection === prior) describe(next - start)
        }
        state.check = async (shortcut) => {
          if (busy || survey.disabled || survey.hidden || !current()) return
          if (shortcut && reading?.fresh(Date.now())) return focusWaiting()
          const prior = document.activeElement
          survey.disabled = true
          reading = undefined
          model.shine(false)
          describe(chosen)
          const startingSelection = selection
          counts()
          status.textContent = 'Checking other offices…'
          try {
            const result = hosted
              ? offices.map(({ key }) => {
                  const approvals = Number(key === '#morning')
                  return { key, counts: { at: Date.now(), working: 0, waiting: approvals, approvals } }
                })
              : await desktop.checkOffices()
            if (!current()) return
            reading = officeReading(offices, result)
            counts()
            if (!reading) return
            model.shine(true)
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
              reading.missing === offices.length - 1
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
      const landing = leg.focus === undefined ? chosen : leg.focus - start
      if (leg.reading) {
        model.shine(true)
        status.textContent = leg.note
      }
      describe(landing)
      counts()
      if (!current()) return
      const first = shortcut === 'sail' ? pins[landing] : root.querySelector('.campus-close')
      first.focus({ preventScroll: true })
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
  // Set a floating button beside its place in the water, or in the dock.
  function moor(button, spot) {
    if (!button) return
    const home = view.root.querySelector(spot ? '#campus-plot' : '.campus-dock')
    if (button.parentNode !== home) {
      const held = document.activeElement === button
      home.append(button)
      if (held) button.focus({ preventScroll: true })
    }
    button.classList.toggle('ashore', !spot)
    button.style.left = spot ? spot.x + 'px' : ''
    button.style.top = spot ? spot.y + 'px' : ''
  }
  function draw(dt, dirty) {
    if (!view) return false
    if (!modal.open || !view.root.isConnected) {
      stop()
      return false
    }
    if (motion()) view.time += dt
    const spots = view.model.render(view.time, motion())
    if (spots !== view.spots || dirty) {
      moor(view.boat, view.model.marks.boat)
      moor(view.survey, view.model.marks.light)
      for (const [i, spot] of spots.entries()) {
        const el = view.pins[i]
        el.style.left = spot.x + 'px'
        el.style.top = spot.y + 'px'
        el.style.width = spot.width + 'px'
        el.style.height = (spot.y - spot.center) * 2.2 + 19 + 'px'
      }
    }
    view.spots = spots
    return true
  }
  // Navigation only. The explicit check shortcut separately requests a survey.
  return { open, remember, draw, zoom: () => open('zoom'), visit: () => open('visit') }
}
