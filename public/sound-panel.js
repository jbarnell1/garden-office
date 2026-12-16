import { records } from './score.js'
import { soundProfile, windowSounds } from './window-sounds.js'
import { icon } from './studio-ui.js'
import { locations } from './climate.js'

// The clock and landscape sheet share one player. Reopening the controls
// never replaces a playing mix or starts audio automatically.
export function soundPanel({ $, label, modal, minutes }) {
  let air
  const sounds = windowSounds(syncWindowSound)
  let announcedPlayer = false
  function syncWindowSound() {
    const time = minutes()
    const playing = sounds.enabled
    if (announcedPlayer !== playing) {
      announcedPlayer = playing
      window.gardenDesktop?.setListening?.(playing)?.catch(() => {})
    }
    const title = soundProfile(air).title
    const follows = records[air.region].title
    const tune = sounds.station === 'auto' ? follows : records[sounds.station]?.title
    const audible = [sounds.volume ? title : '', tune].filter(Boolean).join(' and ')
    const symbol =
      time >= 1000 || time < 450 ? 'moon' : time >= 930 ? 'sunset' : time < 555 ? 'sunrise' : 'sun'
    $('#sun').innerHTML = icon(playing ? 'volume-2' : symbol, 19)
    $('#light').setAttribute(
      'aria-label',
      'Light, landscape and weather' + (playing && audible ? ' · Playing ' + audible : ''),
    )
    const listen = $('#listen')
    if (!listen) return
    label('#soundTitle', sounds.failed ? 'Audio unavailable' : title)
    const action = playing ? 'Mute' : 'Listen'
    if (listen.textContent !== action) listen.innerHTML = icon(playing ? 'volume-x' : 'volume-2', 16) + action
    listen.setAttribute(
      'aria-label',
      playing ? 'Mute all sound in this player' : 'Listen to landscape or music',
    )
    $('#soundLevel').hidden = $('#music').hidden = !playing
    $('#musicLevel').hidden = !tune
    $('#keepMusic').hidden = !tune
    $('#backgroundMusic').checked = sounds.inBackground
    label('#followRegion', 'Follow region · ' + follows)
    label('#noMusic', sounds.musicFailed ? 'Music unavailable' : 'Off')
    if ($('#station').value !== sounds.station) $('#station').value = sounds.station
  }

  function controls() {
    return `<div id="windowSound">
   <b id="soundTitle" aria-live="polite"></b>
   <button id="listen" aria-controls="soundLevel music" title="Landscape sounds and music"></button>
   <div id="soundLevel" hidden>
     <input type="range" id="volume" aria-label="Landscape volume" aria-valuetext="${sounds.volume}%" min="0" max="100" value="${sounds.volume}">
     <output for="volume">${sounds.volume}%</output>
   </div>
   <div id="music" hidden>
     <label for="station">Music</label>
     <select id="station">
       <option id="noMusic" value="off">Off</option>
       <option id="followRegion" value="auto"></option>
       ${Object.entries(records)
         .map(([id, track]) => `<option value="${id}">${track.title} · ${locations[id]}</option>`)
         .join('')}
     </select>
     <div id="musicLevel" hidden>
       <input type="range" id="musicVolume" aria-label="Music volume" aria-valuetext="${sounds.musicVolume}%" min="1" max="100" value="${sounds.musicVolume}">
       <output for="musicVolume">${sounds.musicVolume}%</output>
     </div>
     <label id="keepMusic" hidden><input type="checkbox" id="backgroundMusic"> Keep playing ${window.gardenDesktop ? 'when hidden' : 'in other tabs'}</label>
   </div>
 </div>`
  }
  document.addEventListener('visibilitychange', () => sounds.visible(!document.hidden))
  window.addEventListener('pagehide', () => sounds.close())
  window.addEventListener('garden-sound-stop', () => {
    sounds.close()
    if (air) syncWindowSound()
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && air) syncWindowSound()
  })

  modal.addEventListener('change', ({ target: a }) => {
    if (a.id === 'station') sounds.select(a.value, air)
    if (a.id === 'backgroundMusic') sounds.allowBackground(a.checked)
  })
  modal.addEventListener('input', ({ target: a }) => {
    if (!['volume', 'musicVolume'].includes(a.id)) return
    a.nextElementSibling.textContent = a.value + '%'
    a.setAttribute('aria-valuetext', a.nextElementSibling.textContent)
    if (a.id === 'volume') sounds.setVolume(a.valueAsNumber)
    else sounds.setMusicVolume(a.valueAsNumber)
    syncWindowSound()
  })
  return {
    controls,
    sync: syncWindowSound,
    get enabled() {
      return sounds.enabled
    },
    toggle: () => sounds.toggle(air),
    weather(current) {
      air = current
      sounds.weather(air)
      syncWindowSound()
    },
  }
}
