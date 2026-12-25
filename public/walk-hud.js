import { esc, icon } from './studio-ui.js'
import { skinTones } from './skin-tones.js'
import { angle } from './contracts-walk.js'

// What a visitor sees over the room: where they are, what is in reach and who
// needs them. It draws what it is told and owns no state about people.
const choices = [
  ['hop', 'Hop between spots', 'Fades instead of gliding'],
  ['steps', 'Turn in steps', 'For keys and controllers'],
  ['keep', 'Press once to walk', 'Press again to stop'],
  ['stick', 'Show a thumbstick', 'Steer instead of tapping'],
]
const card = `<div class="walk-card" role="dialog" aria-modal="false" aria-labelledby="walk-paused" hidden>
  <h2 id="walk-paused">Paused</h2>
  <p></p>
  <button data-walk="resume" class="walk-main">${icon('person-standing', 17)}<span>Keep walking</span></button>
  <button data-walk="list">${icon('map-pin', 17)}<span>Go to…</span></button>
  <button data-walk="comfort" aria-expanded="false" aria-controls="walk-comfort">${icon('settings-2', 17)}<span>Comfort</span></button>
  <div id="walk-comfort" hidden>
    <label class="walk-angle"><span>Field of view</span><input type="range" data-comfort="view" min="${angle.least}" max="${angle.most}" step="2"></label>
    ${choices.map(([name, title, detail]) => `<label data-for="${name}"><span>${title}<small>${detail}</small></span><input type="checkbox" data-comfort="${name}"></label>`).join('')}
  </div>
  <button data-walk="keys" aria-expanded="false">${icon('circle-help', 17)}<span>Controls</span></button>
  <button data-walk="leave">${icon('door-open', 17)}<span>Step out</span><kbd>Esc</kbd></button>
  <dl hidden></dl>
  <div class="walk-tones" role="radiogroup" aria-label="Your hands"><span aria-hidden="true">Your hands</span>${skinTones
    .map((tone, i) => `<button role="radio" data-tone="${tone}" aria-label="Skin tone ${i + 1} of ${skinTones.length}" style="--tone:#${tone.toString(16).padStart(6, '0')}"></button>`)
    .join('')}</div>
</div>`

/** @param {{ stage: HTMLElement, act: (name: string, value?: any, detail?: any) => void }} ports */
export function walkHud({ stage, act }) {
  const root = document.createElement('div')
  root.id = 'walk'
  root.hidden = true
  root.innerHTML = `<div class="walk-dot" aria-hidden="true"></div>
  <button class="walk-focus" data-walk="use" tabindex="-1" aria-hidden="true"><kbd></kbd><span></span></button>
  <div class="walk-where"><b></b><span></span></div>
  <div class="walk-side"><span class="walk-link" hidden>Reconnecting</span><button class="walk-need" data-walk="next" hidden><span></span><kbd></kbd></button><button class="walk-round" data-walk="back" aria-label="Back to where you were" hidden>${icon('arrow-left', 19)}</button><button class="walk-round" data-walk="list" aria-label="Go to a person or place">${icon('map-pin', 19)}</button><button class="walk-round" data-walk="pause" aria-label="Pause">${icon('pause', 19)}</button></div>
  <div class="walk-thumb" aria-hidden="true"><i></i></div>
  <div class="walk-arrow" aria-hidden="true" hidden><b>${icon('chevron-right', 19)}</b><span></span></div>
  <div class="walk-keys" aria-hidden="true"></div>
  <div class="walk-note" role="status"></div>
  <div class="walk-said" role="status"></div>
  <div class="walk-told" role="status"></div>
  ${card}
  <div class="walk-veil" aria-hidden="true"></div>`
  stage.append(root)
  const $ = (name) => root.querySelector('.walk-' + name)
  const dot = $('dot'),
    focus = $('focus'),
    where = $('where'),
    need = $('need'),
    arrow = $('arrow'),
    keys = $('keys'),
    note = $('note'),
    said = $('said'),
    paused = $('card'),
    veil = $('veil')
  const set = (el, value) => el.textContent !== value && (el.textContent = value)
  const told = $('told'),
    home = root.querySelector('[data-walk=back]'),
    controls = [...root.querySelectorAll('[data-comfort]')]
  let noteTimer, keyTimer, shownKeys, facing
  const tones = [...root.querySelectorAll('[data-tone]')]
  function wear(tone) {
    for (const b of tones) {
      const on = +b.dataset.tone === tone
      b.setAttribute('aria-checked', String(on))
      b.tabIndex = on ? 0 : -1
    }
  }
  root.querySelector('.walk-tones').addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    const next = tones[(tones.indexOf(document.activeElement) + by + tones.length) % tones.length]
    next.focus()
    next.click()
  })
  /** Show or hide one of the card's two drawers. */
  function drawer(button, drawn) {
    drawn.hidden = !drawn.hidden
    button.setAttribute('aria-expanded', String(!drawn.hidden))
  }
  root.addEventListener('input', ({ target }) => {
    const { comfort: name } = target.dataset
    if (name) act('comfort', { [name]: name === 'view' ? +target.value : target.checked })
  })
  root.addEventListener('click', (e) => {
    const tone = +(e.target.closest('[data-tone]')?.dataset.tone ?? NaN)
    if (tone) {
      wear(tone)
      return act('hands', tone)
    }
    const name = e.target.closest('[data-walk]')?.dataset.walk
    const button = e.target.closest('button')
    if (name === 'keys') drawer(button, paused.querySelector('dl'))
    else if (name === 'comfort') drawer(button, paused.querySelector('#walk-comfort'))
    else if (name) act(name)
  })
  return {
    root,
    thumb: $('thumb'),
    /** Fingers need things to press, and a controller needs to see where it is. */
    held(on, stick, pad) {
      root.classList.toggle('by-pad', pad)
      root.classList.toggle('by-touch', on)
      root.classList.toggle('with-stick', on && stick)
    },
    /** News for someone listening rather than looking. */
    tell(text) {
      set(told, text)
    },
    /** Move round the pause card without a keyboard. */
    step(by) {
      const all = [...paused.querySelectorAll('button,input')].filter((el) => el.offsetParent && el.tabIndex >= 0)
      all[(all.indexOf(document.activeElement) + by + all.length) % all.length]?.focus()
    },
    show(on) {
      root.hidden = !on
      if (!on) {
        clearTimeout(noteTimer)
        note.classList.remove('on')
        facing = shownKeys = undefined
        told.textContent = said.textContent = ''
        paused.hidden = true
      }
    },
    /** What is in reach. Announced once for each new thing. */
    focus(thing, key) {
      const title = thing?.title ?? ''
      dot.classList.toggle('on', !!thing)
      focus.classList.toggle('on', !!thing)
      focus.classList.toggle('ask', !!thing?.ask)
      focus.classList.toggle('beside', !!thing?.button)
      if (thing) {
        set(focus.firstChild, root.classList.contains('by-touch') ? '' : key)
        set(focus.lastChild, title)
      }
      if (facing !== title) set(said, (facing = title))
    },
    where(name, detail) {
      set(where.firstChild, name)
      set(where.lastChild, detail)
    },
    needs(count, only, key, linked) {
      need.hidden = !count
      if (count) {
        set(need.firstChild, only || count + ' need you')
        set(need.lastChild, key)
        need.setAttribute('aria-label', (only || count + ' people need you') + '. Go to them.')
      }
      $('link').hidden = linked
    },
    /** Offered only to someone who has jumped away from somewhere. */
    back(on) {
      home.hidden = !on
    },
    arrow(at) {
      arrow.hidden = !at
      if (!at) return
      arrow.dataset.side = at.side
      set(arrow.lastElementChild, at.title)
    },
    /** A couple of keys that apply now. They fade once they're familiar. */
    keys(rows) {
      const text = rows.map(([key, title]) => `<span><kbd>${esc(key)}</kbd>${esc(title)}</span>`).join('')
      if (shownKeys === text) return
      shownKeys = keys.innerHTML = text
      keys.classList.add('on')
      clearTimeout(keyTimer)
      keyTimer = setTimeout(() => keys.classList.remove('on'), 9000)
    },
    say(text, seconds = 4) {
      clearTimeout(noteTimer)
      note.textContent = text
      note.classList.toggle('on', !!text)
      if (text) noteTimer = setTimeout(() => note.classList.remove('on'), seconds * 1000)
    },
    pause(on, { hint = '', keys: rows = [], tone, comfort, back = 'Esc' } = {}) {
      paused.hidden = !on
      if (!on) return
      wear(tone)
      for (const el of controls) {
        if (el.type === 'range') el.value = comfort.view
        else el.checked = comfort[el.dataset.comfort]
      }
      set(paused.querySelector('[data-walk=leave] kbd'), back)
      paused.querySelector('#walk-comfort').hidden = true
      for (const b of paused.querySelectorAll('[aria-expanded]')) b.setAttribute('aria-expanded', 'false')
      set(paused.querySelector('p'), hint)
      const list = paused.querySelector('dl')
      list.hidden = true
      list.innerHTML = rows.map(([key, title]) => `<dt><kbd>${esc(key)}</kbd></dt><dd>${esc(title)}</dd>`).join('')
      paused.querySelector('.walk-main').focus({ preventScroll: true })
    },
    /** Dark and back, for a jump the camera shouldn't fly through. */
    async veil(through, instant, light) {
      veil.classList.toggle('cut', !!instant)
      veil.classList.toggle('light', !!light)
      veil.classList.add('on')
      if (!instant) await new Promise((done) => setTimeout(done, light ? 100 : 190))
      try {
        await through?.()
      } finally {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            veil.classList.remove('cut', 'on')
          }),
        )
      }
    },
  }
}
