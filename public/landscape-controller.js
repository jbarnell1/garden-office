import { locations, skies, climate, passingLight, localMonth } from './climate.js'
import { currentSeason, timeLabel } from './core.js'
import { range, display } from './studio-ui.js'
import { lookShelf } from './office-looks.js'

const clockPresets = { local: null, early: 480, day: 720, gold: 980 }
const previewMinute = (time) => Math.max(480, Math.min(1020, time))
const fields = ['region', 'sky', 'setting', 'season', 'minute']
const done = '<button class="primary" data-act="close">Done</button>'
const $ = (s) => document.querySelector(s)
const $$ = (s) => document.querySelectorAll(s)
const label = (id, value) => {
  const e = $(id)
  if (e.textContent !== value) e.textContent = value
}

/**
 * Own the live sky, preview controls and per-region image cache. The caller
 * adapts the result to whichever floor and renderer are mounted.
 * @param {{
 *   options: { region: string, season: string, setting: string, minute: number | null, sky: string, motion: boolean },
 *   modal: HTMLDialogElement,
 *   sheet: (title: string, markup: string) => void,
 *   sound: Pick<ReturnType<typeof import('./sound-panel.js').soundPanel>, 'weather' | 'controls' | 'sync'>,
 *   remember: (key: string) => void,
 *   loadView: (region: string) => Promise<unknown>,
 *   changeGround: (ground: string, region: string) => void,
 *   looks: Parameters<typeof lookShelf>[1],
 *   resting: () => boolean,
 *   invalidate: () => void
 * }} ports
 */
export function landscapeController({
  options,
  modal,
  sheet,
  sound,
  remember,
  loadView,
  changeGround,
  looks,
  resting,
  invalidate,
}) {
  let air
  const views = new Map()
  function atmosphere(elapsed) {
    return passingLight(air, options.motion ? elapsed : 0)
  }
  function season() {
    return options.season === 'Auto'
      ? currentSeason(localMonth(options.region, new Date().getMonth()))
      : options.season
  }
  function minutes() {
    const d = new Date()
    return options.minute ?? 60 * d.getHours() + d.getMinutes()
  }

  function refreshClimate(time = minutes(), currentSeason = season()) {
    air = climate({ region: options.region, sky: options.sky, minutes: time, season: currentSeason })
    const current = air.region
    if (!views.has(current)) {
      views.set(current, null)
      loadView(current)
        .then((texture) => {
          views.set(current, texture)
          if (air.region === current) {
            air.painting = texture
            invalidate()
          }
        })
        .catch(() => {
          views.delete(current)
          if (air.region === current) label('#place', locations[current] + ' · Artwork unavailable')
        })
    }
    air.painting = views.get(current)
  }
  function environment() {
    if (resting()) return
    const time = minutes(),
      s = season()
    refreshClimate(time, s)
    changeGround(air.ground, air.region)
    label('#place', locations[air.region])
    $('#light').title = locations[air.region] + ' · ' + air.condition + ' · ' + s
    if (modal.open && $('#forecast')) syncLightControls(time)
    label('#season', s)
    label('#clock', timeLabel(time))
    sound.weather(air)
    const main = $('main')
    main.dataset.setting = options.setting
    main.style.setProperty(
      '--wash',
      time >= 1000 || time < 450
        ? '#c2bfd6'
        : time >= 920
          ? '#ffe2b1'
          : { Winter: '#dce8ec', Summer: '#f7e9c5', Spring: '#f4dedc', Autumn: '#f8dbc7' }[s],
    )
    main.style.setProperty('--sky', time >= 1000 || time < 450 ? '#f4efee' : '#faf7f1')
    invalidate()
  }

  // Refresh the existing controls so keyboard focus and scroll position
  // survive a preview, even on a phone with the season controls below the fold.
  function syncLightControls(time) {
    label('#forecast', air.condition)
    for (const field of fields) {
      for (const button of $$('#contents button[data-' + field + ']')) {
        const id = button.dataset[field]
        const active = (field === 'minute' ? clockPresets[id] : id) === options[field]
        button.setAttribute('aria-pressed', String(active))
        if (field !== 'region') button.classList.toggle('on', active)
      }
    }
    const slider = $('#hour')
    slider.value = previewMinute(time)
    const caption = display('hour', slider.valueAsNumber)
    slider.setAttribute('aria-valuetext', caption)
    slider.nextElementSibling.textContent = caption
  }

  function light() {
    const choices = (key, items) =>
      `<div class="choices">${Object.entries(items)
        .map(([id, n]) => `<button data-${key}="${id}">${n}</button>`)
        .join('')}</div>`
    const cards = Object.entries(locations)
      .map(
        ([id, name]) =>
          `<button class="postcard" data-region="${id}"><img alt="" src="${id}.webp"><b>${name}</b></button>`,
      )
      .join('')
    sheet(
      'Light & landscape',
      `<div id="landscapes">${cards}</div>
 <section id="office-looks" hidden></section>
 <div class="between"><h2>Weather</h2><small id="forecast" aria-live="polite"></small></div>
 ${choices('sky', skies)}
 <small>Auto simulates weather without location access.</small>
 ${sound.controls()}
 <h2>Time of day</h2>
 ${choices('minute', { local: 'Local time', early: 'Morning', day: 'Noon', gold: 'Sunset' })}
 ${range('hour', 'Preview', 480, 1020, 5, previewMinute(minutes()))}
 <h2>Season</h2>
 ${choices('season', { Auto: 'Auto', Spring: 'Spring', Summer: 'Summer', Autumn: 'Autumn', Winter: 'Winter' })}
 <h2>Setting</h2>
 ${choices('setting', { hillside: 'Hillside', studio: 'Studio' })}
 ${done}`,
    )
    syncLightControls(minutes())
    sound.sync()
    lookShelf($('#office-looks'), looks)
  }

  modal.addEventListener('click', (event) => {
    const data = event.target.closest('button')?.dataset
    if (!data) return
    const field = fields.find((key) => data[key] !== undefined)
    if (field) {
      options[field] = field === 'minute' ? clockPresets[data.minute] : data[field]
      environment()
      remember(field)
    }
  })
  modal.addEventListener('input', ({ target }) => {
    if (target.id !== 'hour') return
    options.minute = target.valueAsNumber
    environment()
  })
  modal.addEventListener('change', ({ target }) => {
    // Show each intermediate time but save only once per gesture.
    if (target.id === 'hour') remember('minute')
  })
  return {
    get air() {
      return air
    },
    minutes,
    season,
    atmosphere,
    refresh: refreshClimate,
    update: environment,
    open: light,
  }
}
