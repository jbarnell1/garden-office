import { separated, touchSize } from './stereo-picking.js'
import { icon } from './studio-ui.js'
import { reverseTitle } from './b-sides.js'
import { records } from './score.js'
import { locations } from './climate.js'

const title = (id) => records[id].title + ' · ' + locations[id]
const hit = (id, name) => `<button type="button" data-stereo="${id}" aria-label="${name}"></button>`

function fader(id, name, value, min) {
  return `<div class="mix-fader">
    <label for="${id}">${name}</label>
    <input id="${id}" type="range" min="${min}" max="100" value="${value}" aria-valuetext="${value}%">
    <output for="${id}">${value}%</output>
  </div>`
}

// All five controls belong to the actual furniture. Only their focus rings
// are drawn here. Moving the camera or resizing also moves the hit areas.
export function listeningView({ sounds, deck, air, sheet, canvas, modal, invalidate, keys, onMix }) {
  sheet(
    'Turntable',
    `<div id="recordDeck" tabindex="-1" role="group" aria-label="Turntable">
    ${hit('power', 'Turntable power')}
    ${Object.keys(records)
      .map((id) => hit(id, title(id)))
      .join('')}
    ${hit('volume', 'Adjust the mix')}
    <button class="pill" id="leaveDeck">${icon('arrow-left', 16)} Back</button>
    <div id="recordCaption" aria-live="polite" aria-atomic="true"></div>
    <section id="recordMix" aria-label="Mix" hidden>
      <div class="mix-top"><b>Mix</b><button id="closeMix" aria-label="Close mix">${icon('x')}</button></div>
      ${fader('musicVolume', 'Music', sounds.musicVolume, 1)}
      ${fader('windowVolume', 'Landscape', sounds.volume, 0)}
      <label>Record <select id="collection">${Object.keys(records)
        .map((id) => '<option value="' + id + '">' + title(id) + '</option>')
        .join('')}</select></label>
      <label><input type="checkbox" id="followRegion"> Follow region</label>
      <label id="keepMusic"><input type="checkbox" id="backgroundMusic"> Keep playing ${window.gardenDesktop ? 'when hidden' : 'in other tabs'}</label>
    </section>
  </div>`,
  )
  const root = modal.querySelector('#recordDeck')
  root.focus({ preventScroll: true })
  const mixer = root.querySelector('#recordMix')
  const caption = root.querySelector('#recordCaption')
  const targets = new Map([...root.querySelectorAll('[data-stereo]')].map((b) => [b.dataset.stereo, b]))
  const power = targets.get('power')
  const knob = targets.get('volume')
  const follow = root.querySelector('#followRegion')
  const keep = root.querySelector('#backgroundMusic')
  knob.setAttribute('aria-controls', 'recordMix')
  const music = mixer.querySelector('#musicVolume')
  let hint,
    drag,
    dragged = false
  knob.setAttribute(
    'aria-description',
    'Drag up or down or use arrow keys for music volume. Press for the mixer.',
  )
  function describe() {
    const record = deck.record(air())
    const flipLabel = 'Flip to ' + (deck.sideB ? records[record].title : reverseTitle(record))
    const help =
      hint === 'power'
        ? deck.spinning()
          ? 'Switch off'
          : 'Switch on'
        : hint === 'volume'
          ? `Music ${sounds.musicVolume}% · Drag or mix`
          : hint
            ? hint === record
              ? flipLabel
              : title(hint)
            : ''
    const text =
      sounds.failed || sounds.musicFailed
        ? 'Audio unavailable'
        : help ||
          deck.title(air()) +
            (deck.spinning() ? (deck.sideB ? ' · B' : ' · A') : ' · Power off') +
            ' · Tap sleeve to flip'
    if (caption.textContent !== text) caption.textContent = text
  }
  const collection = root.querySelector('#collection')
  collection.onchange = () => {
    deck.choose(collection.value, air())
    sync()
    invalidate()
  }
  function sync() {
    collection.value = deck.record(air())
    power.setAttribute('aria-pressed', String(deck.spinning()))
    for (const id of Object.keys(records)) {
      const selected = deck.record(air()) === id
      targets.get(id).setAttribute('aria-pressed', String(selected))
      targets
        .get(id)
        .setAttribute(
          'aria-label',
          selected
            ? deck.title(air()) +
                ' · ' +
                locations[id] +
                ' · Flip to ' +
                (deck.sideB ? records[id].title : reverseTitle(id))
            : title(id),
        )
    }
    knob.setAttribute('aria-expanded', String(!mixer.hidden))
    follow.checked = deck.follows
    keep.checked = sounds.inBackground
    keep.parentElement.hidden = !deck.spinning()
    describe()
  }
  function mix(open) {
    mixer.hidden = !open
    caption.hidden = open
    sync()
    if (open) root.querySelector('#musicVolume').focus({ preventScroll: true })
    else knob.focus({ preventScroll: true })
  }
  function select(id) {
    if (id === 'volume') return mix(mixer.hidden)
    if (id === 'power') deck.flip(air())
    else if (targets.has(id)) deck.sleeve(id, air())
    else deck.choose(id, air())
    hint = undefined
    sync()
    invalidate()
  }
  for (const [id, b] of targets) {
    b.onclick = (e) => {
      if (id === 'volume' && dragged && e.detail) return
      select(id)
    }
    b.onpointerenter = b.onfocus = (event) => {
      if (event.type === 'pointerenter' && !root.hasAttribute('data-ready')) return
      if (event.pointerType === 'touch' || (event.type === 'focus' && !b.matches(':focus-visible'))) return
      hint = id
      describe()
    }
    b.onpointerleave = b.onblur = () => {
      if (hint === id) hint = undefined
      describe()
    }
  }
  // The dial adjusts the same value as the mix slider. Motion alone never
  // starts the record or opens the mixer at the end of a drag.
  function dial(value) {
    music.value = String(value)
    hint = 'volume'
    music.dispatchEvent(new Event('input', { bubbles: true }))
  }
  knob.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    dragged = false
    drag = { id: e.pointerId, y: e.clientY, value: sounds.musicVolume }
    knob.setPointerCapture(e.pointerId)
  }
  knob.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    const dy = drag.y - e.clientY
    if (!dragged && Math.abs(dy) < 5) return
    dragged = true
    dial(drag.value + Math.round(dy / 1.6))
  }
  knob.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) drag = undefined
  }
  knob.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    dial(sounds.musicVolume + step)
  }
  mixer.oninput = ({ target }) => {
    if (target.type !== 'range') return
    if (target.id === 'musicVolume') sounds.setMusicVolume(target.valueAsNumber)
    else sounds.setVolume(target.valueAsNumber)
    target.nextElementSibling.textContent = target.value + '%'
    target.setAttribute('aria-valuetext', target.value + '%')
    onMix()
  }
  follow.onchange = () => {
    deck.choose(follow.checked ? 'auto' : air().region, air(), deck.sideB)
    sync()
    invalidate()
  }
  keep.onchange = () => sounds.allowBackground(keep.checked)
  root.querySelector('#leaveDeck').onclick = () => modal.close()
  root.querySelector('#closeMix').onclick = () => mix(false)
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !mixer.hidden) {
      e.preventDefault()
      mix(false)
    }
    if (
      e.key === 'm' &&
      keys() &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.isComposing &&
      !e.target.matches('input,select')
    ) {
      e.preventDefault()
      deck.mute(air())
    }
  })
  root.addEventListener('click', (e) => {
    if (e.target === root && !mixer.hidden) mix(false)
  })
  sync()
  let lastBounds
  const lastPositions = new Map()
  function position(spots, settled) {
    if (!root.isConnected || !modal.open) return
    if (settled !== root.hasAttribute('data-ready')) root.toggleAttribute('data-ready', settled)
    const reachable = settled || separated(spots)
    if (reachable !== root.hasAttribute('data-reachable')) root.toggleAttribute('data-reachable', reachable)
    const rect = canvas.getBoundingClientRect()
    const bounds = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`
    if (bounds !== lastBounds) {
      root.style.cssText = bounds
      lastBounds = bounds
    }
    for (const [name, b] of targets) b.hidden = !spots.some((spot) => spot.id === name)
    for (const { id, x, y, w, h } of spots) {
      const b = targets.get(id)
      const W = Math.max(touchSize, w * 0.94)
      const H = Math.max(touchSize, h * 0.94)
      const style = `left:${Math.round(x)}px;top:${Math.round(y)}px;width:${Math.round(W)}px;height:${Math.round(H)}px`
      if (lastPositions.get(id) !== style) {
        b.style.cssText = style
        lastPositions.set(id, style)
      }
    }
  }
  return { root, sync, position }
}
