import { locations, regionKey, skies } from './climate.js'
import { esc, icon } from './studio-ui.js'
import { timeLabel } from './core.js'
import { cleanDecor, decorChoices, validDecor } from './decor.js'

// Keep the versioned alphabet independent of the planner's role order.
// There is intentionally no field for arbitrary text or a project identifier.
const roles = { i: 'intake', r: 'review', s: 'studio', g: 'github', p: 'planning', t: 'teams' }
const letters = Object.fromEntries(Object.entries(roles).map(([letter, name]) => [name, letter]))
const base = 'https://jbarnell1.github.io/garden-office/'
const prefix = '#postcard='
const seasons = ['Spring', 'Summer', 'Autumn', 'Winter']
// Version 2 adds exactly four indices. Keep this order stable, append new
// items to each collection and preserve v1 when sharing the original room.
const spots = ['gallery', 'planter', 'rug', 'nook']
function accents(decor = {}) {
  if (!validDecor(decor)) throw RangeError('Unknown decoration')
  return spots
    .map((spot) => {
      const choices = decorChoices[spot]
      return choices.indexOf(decor[spot] ?? choices[0])
    })
    .join('')
}
const step = (value, scale, min, max) => {
  const n = Math.round(value * scale)
  if (!Number.isInteger(n) || n < min || n > max || Math.abs(n - value * scale) > 0.00001)
    throw RangeError('Invalid floor size')
  return n
}

export function postcardLink(plan, light) {
  const { season, sky, minute } = light
  const region = regionKey(light.region)
  if (
    !region ||
    !seasons.includes(season) ||
    !Object.hasOwn(skies, sky) ||
    !Number.isInteger(minute) ||
    minute < 480 ||
    minute > 1020 ||
    typeof sky !== 'string'
  )
    throw RangeError('Invalid light')
  if (!Array.isArray(plan.roles) || plan.roles.length > 50) throw RangeError('Invalid roles')
  const desks =
    plan.roles
      .map((role) => {
        if (typeof role !== 'string' || !Object.hasOwn(letters, role)) throw RangeError('Unknown desk')
        return letters[role]
      })
      .join('') || 'sr'
  const style = accents(light.decor)
  const decorated = style !== '0000'
  const fields = [
    decorated ? 2 : 1,
    region,
    season,
    sky,
    minute,
    step(plan.width, 5, 48, 88),
    step(plan.depth, 5, 38, 63),
    step(plan.deskShift, 1 / 0.14, -2, 2) + 2,
    (plan.glass ? 2 : 0) + (plan.garden ? 1 : 0),
    desks,
  ]
  if (decorated) fields.push(style)
  return base + prefix + fields.join('.')
}

export function readPostcard(value) {
  if (typeof value !== 'string' || value.length > 180) return
  const link = value.startsWith(prefix) ? base + value : value
  if (!link.startsWith(base + prefix)) return
  const [version, region, season, sky, minute, w, d, shift, flags, desks, style] = link
    .slice(base.length + prefix.length)
    .split('.')
  if (!['1', '2'].includes(version) || !/^[irsgpt]{1,50}$/.test(desks)) return
  const plan = {
    width: Number(w) / 5,
    depth: Number(d) / 5,
    deskShift: (Number(shift) - 2) * 0.14,
    glass: !!(Number(flags) & 2),
    garden: !!(Number(flags) & 1),
    roles: Array.from(desks, (k) => roles[k]),
  }
  const light = { region: regionKey(region), season, sky, minute: Number(minute) }
  if (version === '2') {
    if (!/^[0-3]{4}$/.test(style)) return
    light.decor = cleanDecor(Object.fromEntries(spots.map((k, i) => [k, decorChoices[k][+style[i]]])))
  }
  // Canonical round trip rejects trailing fields, script fragments, strange
  // numeric encodings, unsupported versions and values outside the editor.
  try {
    const canonical = link.replace(
      base + prefix + version + '.' + region + '.',
      base + prefix + version + '.' + light.region + '.',
    )
    if (postcardLink(plan, light) === canonical) return { plan, light }
  } catch {}
}

export const postcards = [
  { title: 'Rain garden', code: '1.cascadia.Spring.rain.535.64.52.2.3.ipsgrt' },
  { title: 'Sun terrace', code: '1.socal.Summer.clear.805.73.57.3.2.isgpr' },
  { title: 'Snow day', code: '1.atlantic.Winter.snow.960.55.50.1.3.psgr' },
].map(({ title, code }) => ({ title, link: base + prefix + code, ...readPostcard(prefix + code) }))

export function postcardControls() {
  return `<details id="postcards">
    <summary>${icon('layers', 16)} Office postcards ${icon('chevron-down', 16)}</summary>
    <div class="postcard-row">${postcards
      .map(
        ({ title, light }, i) => `<button type="button" data-preset="${i}" aria-pressed="false">
      <img loading="lazy" alt="" src="card-${light.region}.webp"><b>${esc(title)}</b>
    </button>`,
      )
      .join('')}</div>
    <div class="postcard-tools"><button data-copy-card>${icon('copy', 15)} Copy demo link</button>
    <button data-open-card>Paste link</button></div>
    <div class="postcard-import" hidden>
      <input id="postcard-link" aria-label="Garden Office postcard link" type="text" maxlength="180" placeholder="Paste a Garden Office link" autocomplete="off" spellcheck="false">
      <button data-read-card>Preview</button>
    </div>
    <div class="postcard-status" role="status"></div>
    <small>Shares the floor shape, desk roles, decor and scenery with a fictional team. No names, notes or sessions. Empty plans use two sample desks.</small>
  </details>`
}

export function bindPostcards(panel, { current, preview }) {
  const output = panel.querySelector('[role=status]')
  const field = panel.querySelector('input')
  const presets = panel.querySelectorAll('[data-preset]')
  let revision = 0
  function note(text) {
    output.textContent = text
  }
  function open(text) {
    field.parentElement.hidden = false
    field.value = text
    field.focus()
    field.select()
  }
  function select(card) {
    if (!card) {
      note('Use a complete Garden Office postcard link.')
      return
    }
    revision++
    field.value = ''
    field.parentElement.hidden = true
    for (const b of presets) b.setAttribute('aria-pressed', String(postcards[+b.dataset.preset] === card))
    preview(card)
    const { region, sky, minute } = card.light
    note(
      `${locations[region]} · ${skies[sky]} · ${timeLabel(minute)}. Choose Apply layout to use this design.`,
    )
  }
  panel.onclick = async (e) => {
    const button = e.target.closest('button')
    if (!button) return
    e.stopPropagation()
    if (button.hasAttribute('data-preset')) select(postcards[+button.dataset.preset])
    if (button.hasAttribute('data-open-card')) {
      revision++
      open('')
      note('Preview a design before applying it.')
    }
    if (button.hasAttribute('data-read-card')) select(readPostcard(field.value.trim()))
    if (button.hasAttribute('data-copy-card')) {
      let link
      try {
        const { plan, light } = current()
        link = postcardLink(plan, light)
      } catch {
        note('Check your desk count and layout first.')
        return
      }
      const ticket = ++revision
      try {
        await navigator.clipboard.writeText(link)
        if (ticket === revision)
          note('Copied. Anyone with this link can explore the design in the public demo.')
      } catch {
        if (ticket !== revision) return
        open(link)
        note('Link selected. Copy it with your keyboard.')
      }
    }
  }
  field.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      select(readPostcard(field.value.trim()))
    }
  }
  return () => {
    revision++
    for (const b of presets) b.setAttribute('aria-pressed', 'false')
    note('')
  }
}
