import { listeningView } from './listening-view.js'
import { recordSession } from './record-session.js'
import { soundProfile, windowSounds } from './window-sounds.js'
import { icon } from './studio-ui.js'

// The clock and landscape sheet share one player. Reopening the controls
// never replaces a playing mix or starts audio automatically.
export function soundPanel({ $, label, modal, minutes, sheet, canvas, invalidate, keys }) {
  let air, view
  const active = () => !!(modal.open && view?.root.isConnected)
  const sounds = windowSounds(syncWindowSound)
  window.addEventListener('garden-voice', ({ detail }) => sounds.duck(!!detail))
  const deck = recordSession(sounds)
  let announcedPlayer = false
  function syncWindowSound() {
    const time = minutes()
    const playing = sounds.enabled
    if (announcedPlayer !== playing) {
      announcedPlayer = playing
      window.gardenDesktop?.setListening?.(playing)?.catch(() => {})
    }
    const title = soundProfile(air).title
    const tune = deck.spinning() ? deck.title(air) : ''
    const audible = [sounds.volume ? title : '', tune].filter(Boolean).join(' and ')
    const symbol =
      time >= 1000 || time < 450 ? 'moon' : time >= 930 ? 'sunset' : time < 555 ? 'sunrise' : 'sun'
    $('#sun').innerHTML = icon(playing ? 'volume-2' : symbol, 19)
    $('#light').setAttribute(
      'aria-label',
      'Light, landscape and weather' + (playing && audible ? ' · Playing ' + audible : ''),
    )
    if (active()) view.sync()
    invalidate()
    const listen = $('#listen')
    if (!listen || !modal.open) return
    label('#soundTitle', sounds.failed ? 'Audio unavailable' : title)
    const action = playing ? 'Mute' : 'Listen'
    if (listen.textContent !== action) listen.innerHTML = icon(playing ? 'volume-x' : 'volume-2', 16) + action
    listen.setAttribute(
      'aria-label',
      playing ? 'Mute all sound in this player' : 'Listen to landscape sounds',
    )
    $('#soundLevel').hidden = !playing
  }

  function controls() {
    return `<div id="windowSound">
   <b id="soundTitle" aria-live="polite"></b>
   <button id="listen" aria-controls="soundLevel" title="Landscape sounds"></button>
   <button id="visitRecords" data-command="records" title="Visit the turntable (R)" aria-label="Visit the turntable">${icon('music', 16)}</button>
   <div id="soundLevel" hidden>
     <input type="range" id="volume" aria-label="Landscape volume" aria-valuetext="${sounds.volume}%" min="0" max="100" value="${sounds.volume}">
     <output for="volume">${sounds.volume}%</output>
   </div>
 </div>`
  }
  window.addEventListener(
    'scroll',
    () => {
      if (active()) invalidate()
    },
    { passive: true },
  )
  document.addEventListener('visibilitychange', () => sounds.visible(!document.hidden))
  window.addEventListener('pagehide', () => sounds.close())
  window.addEventListener('garden-sound-stop', () => {
    sounds.close()
    if (air) syncWindowSound()
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && air) syncWindowSound()
  })

  modal.addEventListener('close', () => {
    if (!active()) view = undefined
  })
  modal.addEventListener('input', ({ target: a }) => {
    if (a.id !== 'volume') return
    a.nextElementSibling.textContent = a.value + '%'
    a.setAttribute('aria-valuetext', a.nextElementSibling.textContent)
    sounds.setVolume(a.valueAsNumber)
    syncWindowSound()
  })
  return {
    controls,
    sync: syncWindowSound,
    get enabled() {
      return sounds.enabled
    },
    toggle: () => deck.landscape(air),
    mute: () => deck.mute(air),
    get active() {
      return active()
    },
    open(record) {
      if (active()) return
      if (record) deck.choose(record, air)
      canvas.scrollIntoView({ block: 'nearest' })
      view = listeningView({
        sounds,
        deck,
        air: () => air,
        sheet,
        canvas,
        modal,
        invalidate,
        keys,
        onMix: syncWindowSound,
      })
      invalidate()
    },
    position(spots, settled) {
      if (active()) view.position(spots, settled)
    },
    scene(time, motion) {
      return {
        focused: active(),
        record: deck.record(air),
        sideB: deck.sideB,
        power: deck.spinning(),
        volume: sounds.musicVolume / 100,
        time,
        motion,
      }
    },
    weather(current) {
      air = current
      sounds.weather(air)
      syncWindowSound()
    },
  }
}
