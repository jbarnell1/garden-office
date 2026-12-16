import { demoCampus, officeLabel, describeOffice, activityLabel } from './campus.js'
import { esc, icon } from './studio-ui.js'

function markup(rows, hosted) {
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
    <div class="campus-corner">
      <span class="campus-eyebrow">${hosted ? 'Fictional offices' : 'On this computer'}</span>
      <h2>Project campus</h2>
    </div>
    <button type="button" data-act="close" class="campus-close pill" aria-label="Leave campus">${icon('x', 20)}</button>
    <div class="campus-dock">
      <div class="campus-readout" aria-live="polite"></div>
      ${hosted ? '' : `<button class="secondary" data-survey title="Read local hook counts once in each other project you opened">${icon('eye')} Check other offices</button>`}
      <button class="primary" data-visit-site></button>
    </div>
    <div class="campus-status" role="status"></div>
  </section>`
}

// A single 3D renderer serves the room, building and campus. The map keeps
// focus within the existing sheet. Moving the canvas preserves its context.
export function campusView({ project, desktop, sheet, canvas, engine, beforeSwitch, live, motion, refresh }) {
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
  function stop() {
    if (!view) return
    const { model, root, tab, anchor, timer } = view
    view = undefined
    clearInterval(timer)
    anchor.after(canvas)
    anchor.remove()
    canvas.tabIndex = tab
    root.remove()
    model.dispose()
    if (project.hosted && location.hash === '#campus')
      history.replaceState(null, '', location.pathname + location.search)
    refresh()
  }
  modal.addEventListener('close', stop)

  async function open() {
    if (view || opening) return
    opening = true
    const hosted = !!project.hosted
    try {
      const rows = hosted ? demoCampus(location.hash) : await desktop.campus()
      if (!rows?.length || (!hosted && !modal.open)) return
      sheet('Project campus', markup(rows, hosted))
      const root = document.querySelector('#campus')
      const plot = root.querySelector('#campus-plot')
      const model = engine.createCampus(rows)
      const anchor = document.createComment('office canvas')
      canvas.before(anchor)
      const tab = canvas.tabIndex
      canvas.tabIndex = -1
      plot.before(canvas)
      const pins = [...root.querySelectorAll('[data-site]')]
      const go = root.querySelector('[data-visit-site]')
      const survey = root.querySelector('[data-survey]')
      const status = root.querySelector('.campus-status')
      const target = root.querySelector('.campus-readout')
      let chosen = Math.max(
          0,
          rows.findIndex((r) => r.active),
        ),
        busy = false
      let checked = new Map(),
        lastCheck
      const state = (view = { root, model, anchor, tab, pins, time: 0, last: -Infinity })
      function describe(index) {
        chosen = index
        const row = rows[index]
        for (const [i, pin] of pins.entries()) pin.classList.toggle('selected', i === index)
        target.innerHTML = `<strong dir="auto">${esc(officeLabel(row))}</strong><span>${esc(describeOffice(row))}</span>`
        if (hosted) status.textContent = row.description
        go.innerHTML =
          (row.active ? 'Back to office' : row.duplicate ? 'Check location' : 'Visit office') +
          icon('arrow-up-right')
      }
      function counts() {
        const now = Date.now()
        for (const [i, row] of rows.entries()) {
          const info = row.active ? live() : checked.get(row.key)
          const label = hosted ? (row.active ? 'Here' : undefined) : activityLabel(info, now)
          const hint = pins[i].querySelector('.campus-hint')
          const text = label ?? (row.active ? 'Here' : undefined)
          if (hint.textContent !== (text ?? '')) hint.textContent = text ?? ''
          hint.hidden = !text
          pins[i].classList.toggle('waiting', !!(label && !hosted && info?.waiting))
        }
        if (lastCheck && now - lastCheck >= 60000) {
          lastCheck = undefined
          checked.clear()
          status.textContent = 'Counts expired. Check again for a fresh view.'
        }
      }
      async function visit(i) {
        if (busy || view !== state) return
        const row = rows[i]
        if (row.active) {
          modal.close()
          return
        }
        if (hosted) {
          location.hash = row.key
          return
        }
        busy = true
        try {
          await beforeSwitch()
          if (view === state && modal.open) await desktop.visitProject(row.key)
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
      go.onclick = () => visit(chosen)
      if (survey) {
        survey.disabled = rows.length < 2
        status.textContent =
          rows.length < 2
            ? 'Open another project to add its building.'
            : 'Check reads hook counts once in each previously opened folder.'
        survey.onclick = async () => {
          survey.disabled = true
          try {
            const result = await desktop.checkOffices()
            if (view !== state) return
            if (!result) throw Error()
            checked = new Map(result.filter((row) => row.counts).map(({ key, counts }) => [key, counts]))
            lastCheck = Date.now()
            counts()
            const missing = rows.length - 1 - checked.size
            status.textContent = missing
              ? 'Some offices are unavailable.'
              : 'Root folders checked just now · Counts clear after one minute.'
          } catch {
            status.textContent = 'Counts unavailable. Try again.'
          } finally {
            survey.disabled = false
          }
        }
        state.timer = setInterval(counts, 1000)
      }
      describe(chosen)
      counts()
      root.querySelector('.campus-close').focus({ preventScroll: true })
      refresh()
    } catch (error) {
      stop()
      sheet('Project campus', '<p>Couldn’t open the campus. Choose a folder from the project menu.</p>')
      console.warn(error)
    } finally {
      opening = false
    }
  }
  function draw(wall, dirty) {
    if (!view) return false
    if (!modal.open || !view.root.isConnected) {
      stop()
      return false
    }
    if (!dirty && (!motion() || wall - view.last < 1000 / 24)) return true
    if (motion() && Number.isFinite(view.last)) view.time += Math.min(0.1, (wall - view.last) / 1000)
    view.last = wall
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
  return { open, remember, draw }
}
