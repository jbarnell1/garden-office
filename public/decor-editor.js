import { icon } from './studio-ui.js'
import { cleanDecor, decorChoices } from './decor.js'

const cabinets = [
  ['gallery', 'Gallery', 'palette', ['Books', 'Record player', 'Terrarium', 'Model house']],
  ['planter', 'Planter', 'sprout', ['Seasonal', 'Herbs', 'Birdhouses', 'Lanterns']],
  ['rug', 'Meeting rug', 'layers', ['Classic', 'Sunrise', 'Tide', 'Quilt']],
  ['nook', 'Reading nook', 'coffee', ['Linen', 'Indigo', 'Rose', 'Moss']],
]

function markup() {
  const stops = cabinets.map(
    ([id, title, glyph]) =>
      `<button data-room-spot="${id}" aria-label="Focus ${title}">${icon(glyph)}<span>${title}</span></button>`,
  )
  return `<section id="furnishings" aria-label="Furnishings">
    <div class="furnish-view">
      <div class="furnish-pins">${stops.join('')}</div>
      <button type="button" class="pill" data-whole>${icon('scan')} Whole room</button>
      <div class="furnish-zoom pill">
        <button aria-label="Zoom out" data-scale="0.8">${icon('minus')}</button>
        <button aria-label="Zoom in" data-scale="1.25">${icon('plus')}</button>
      </div>
    </div>
    <div class="furnish-panel">
      <div class="furnish-head">
        <h2>Furnishings</h2>
        <button data-original>Reset all</button>
      </div>
      <div class="furnish-tabs" role="group" aria-label="Choose a spot">
      ${cabinets.map(([id, title, glyph]) => `<button data-spot="${id}">${icon(glyph, 20)}<span>${title}</span></button>`).join('')}
      </div>
      <div class="furnish-samples" role="group"></div>
      <div class="furnish-status" role="status"></div>
      <footer>
        <button class="secondary" data-back>Cancel</button>
        <button class="primary" data-use>Use in layout</button>
      </footer>
    </div>
  </section>`
}

// Borrow the renderer from the active floor. The existing layout editor stays
// mounted so its form, recommendation, scroll position and draft all survive.
export function furnishingEditor({ modal, canvas, engine, refresh }) {
  let state
  function close(apply = false) {
    if (!state) return
    const { anchor, root, layout, original, restore, draft, change, scroll, title, label } = state
    state = undefined
    anchor.replaceWith(canvas)
    canvas.setAttribute('aria-label', label)
    root.remove()
    layout.hidden = false
    document.querySelector('#heading').textContent = title
    engine.setDecor(original)
    restore()
    refresh()
    if (!modal.open) return
    if (apply) change(draft)
    modal.scrollTop = scroll
    layout.querySelector('[data-furnish]')?.focus({ preventScroll: true })
  }
  modal.addEventListener('close', () => close())
  modal.addEventListener('cancel', (e) => {
    if (!state) return
    e.preventDefault()
    close()
  })

  function open({ original, value, change }) {
    if (state || !modal.open) return
    const layout = modal.querySelector('#layoutEditor')
    const anchor = document.createComment('office stage')
    const restore = engine.saveView({ keepFollow: true })
    const scroll = modal.scrollTop
    const label = canvas.getAttribute('aria-label')
    const heading = modal.querySelector('#heading')
    const title = heading.textContent
    heading.textContent = 'Furnishings'
    layout.hidden = true
    layout.insertAdjacentHTML('afterend', markup())
    const root = modal.querySelector('#furnishings')
    const area = root.querySelector('.furnish-view')
    const samples = root.querySelector('.furnish-samples')
    const pins = root.querySelector('.furnish-pins')
    const tabs = [...root.querySelectorAll('[data-spot]')]
    const status = root.querySelector('[role=status]')
    const session = (state = {
      anchor,
      root,
      layout,
      original,
      restore,
      draft: cleanDecor(value),
      change,
      scroll,
      title,
      label,
      pins,
    })
    canvas.before(anchor)
    canvas.setAttribute(
      'aria-label',
      'Room preview. Drag or use arrow keys to orbit. Pinch, scroll or press plus and minus to zoom.',
    )
    area.prepend(canvas)
    engine.setDecor(session.draft)
    let spot
    function focus(id) {
      session.focus = id
      pins.hidden = !!id
      engine.focusDecor(id)
      refresh()
    }
    function selected() {
      const choice = session.draft[spot] ?? decorChoices[spot][0]
      for (const b of samples.children) b.setAttribute('aria-pressed', String(b.dataset.piece === choice))
      const count = Object.keys(session.draft).length
      status.textContent = count
        ? count + ' of 4 spots customized · All floors'
        : 'Original furnishings · All floors'
      root.querySelector('[data-original]').disabled = !count
    }
    function choose(id, zoom = true) {
      const [, title, , names] = cabinets.find(([key]) => key === id)
      spot = id
      for (const b of tabs) b.setAttribute('aria-pressed', String(id === b.dataset.spot))
      samples.setAttribute('aria-label', title + ' options')
      samples.innerHTML = decorChoices[id]
        .map(
          (piece, i) =>
            `<button data-piece="${piece}"><img src="assets/sample-${piece}.webp" width="300" height="201" alt="" class="sample-swatch"><span>${names[i]}</span>${icon('check', 14)}</button>`,
        )
        .join('')
      selected()
      focus(zoom ? id : undefined)
    }
    function update(values) {
      session.draft = cleanDecor(values)
      engine.setDecor(session.draft)
      selected()
      refresh()
    }
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b || !state || !root.contains(b)) return
      const d = b.dataset
      if (d.spot || d.roomSpot) {
        choose(d.spot || d.roomSpot)
        if (d.roomSpot) tabs.find((button) => button.dataset.spot === spot).focus({ preventScroll: true })
      } else if (d.piece) {
        if (session.focus !== spot) focus(spot)
        update({ ...session.draft, [spot]: d.piece })
      } else if ('original' in d) {
        update({})
        tabs.find((b) => b.dataset.spot === spot).focus({ preventScroll: true })
      } else if ('whole' in d) focus()
      else if (d.scale) {
        engine.zoomBy(Number(d.scale))
        refresh()
      } else if ('back' in d || 'use' in d) close('use' in d)
    })
    choose('gallery', false)
    tabs[0].focus({ preventScroll: true })
  }
  function position() {
    if (!state || state.focus) return
    const { pins } = state
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    for (const { id, left, top } of engine.decorSpots()) {
      const b = pins.querySelector(`[data-room-spot="${id}"]`)
      if (!b) continue
      const off = !Number.isFinite(left + top) || left < 0 || left > width || top < 0 || top > height
      b.hidden = off
      if (off) continue
      const edge = b.offsetWidth / 2 + 5
      b.style.left = Math.max(edge, Math.min(width - edge, left)) + 'px'
      b.style.top = Math.max(36, Math.min(height - 26, top - 14)) + 'px'
    }
  }
  return {
    open,
    position,
    close: () => close(),
    get active() {
      return !!state
    },
  }
}
