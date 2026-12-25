import { displayPrefs } from '../public/display.js'
import { validKnit, faces } from '../public/wardrobe.js'
import { floorNames } from '../public/floor-names.js'
import { preferredDesks } from '../public/preferred-desks.js'
import { validProvider } from '../public/contracts-conversation.js'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile, mkdir, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { isOpaque } from '../observer/events.mjs'

export function chatLabel(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '')
    .trim()
    .slice(0, 32)
}

export function filterPrefs(input = {}) {
  const output = { custom: {} }
  const labels = Object.entries(input.chatLabels ?? {})
    .filter(([id, text]) => isOpaque(id) && chatLabel(text))
    .slice(-48)
  if (labels.length) output.chatLabels = Object.fromEntries(labels.map(([id, text]) => [id, chatLabel(text)]))
  const fallbacks = Object.entries(input.fallbacks ?? {})
    .filter(([key, provider]) => isOpaque(key) && validProvider(provider))
    .slice(-48)
  if (fallbacks.length) output.fallbacks = Object.fromEntries(fallbacks)
  const display = displayPrefs(input.display)
  if (Object.keys(display).length) output.display = display
  for (const name of ['weather', 'noNames', 'motion', 'glass', 'autoRecap']) {
    if (typeof input[name] === 'boolean') output[name] = input[name]
  }
  if (['Winter', 'Spring', 'Autumn', 'Summer'].includes(input.season)) output.season = input.season
  if (Number.isInteger(input.minute) && input.minute >= 480 && input.minute <= 1020)
    output.minute = input.minute
  if (typeof input.reminder === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.reminder))
    output.reminder = input.reminder
  for (const [id, p] of Object.entries(input.custom || {}).slice(-500)) {
    if (!isOpaque(id) && !/^(sample|seat)\d{1,2}$/.test(id)) continue
    if (!p || typeof p.name !== 'string' || typeof p.role !== 'string') continue
    if (![p.slot, p.sprite].every((n) => Number.isInteger(n) && n >= 0 && n < 6)) continue
    output.custom[id] = {
      name: p.name.slice(0, 20),
      role: p.role.slice(0, 34),
      slot: p.slot,
      sprite: p.sprite,
    }
  }
  const plan = input.studio
  if (plan && typeof plan === 'object') {
    const zone = (v) => ['intake', 'studio', 'review', 'teams', 'github', 'planning'].includes(v)
    const number = (n) => Number.isInteger(n) && n >= 1 && n <= 50
    const entries = (obj) => Object.entries(obj ?? {}).slice(0, 50)
    const studio = (output.studio = {
      roles: (Array.isArray(plan.roles) ? plan.roles : []).slice(0, 50).map((v) => (zone(v) ? v : 'studio')),
      assigned: Object.fromEntries(entries(plan.assigned).filter(([id, n]) => isOpaque(id) && number(n))),
      pins: Object.fromEntries(entries(plan.pins).filter(([n, id]) => number(+n) && isOpaque(id))),
      bays: (Array.isArray(plan.bays) ? plan.bays : [])
        .slice(0, 50)
        .map((n) => (Number.isInteger(n) && n >= 0 && n < 6 ? n : null)),
      inferred: (Array.isArray(plan.inferred) ? plan.inferred : [])
        .slice(0, 50)
        .map((v) => (zone(v) ? v : null)),
    })
    const names = floorNames(plan.floorNames)
    if (names.length) studio.floorNames = names
    const homes = preferredDesks(plan.homes)
    if (Object.keys(homes).length) studio.homes = homes
    if (number(plan.reviewSeat) && studio.roles[plan.reviewSeat - 1] === 'review')
      studio.reviewSeat = plan.reviewSeat
    if (Array.isArray(plan.titles))
      studio.titles = plan.titles.slice(0, 50).map((t) => (typeof t === 'string' ? t.slice(0, 34) : ''))
    if (plan.cast && typeof plan.cast === 'object') {
      studio.cast = {}
      for (const [key, person] of Object.entries(plan.cast).slice(-250)) {
        const chat = /^chat:[0-9a-f]{24}$/.test(key)
        if (!chat && !/^(?:[0-9a-f]{24}:)?(?:seat|(?:claude|codex|copilot)(?:Child)?)[1-9]\d{0,2}$/.test(key))
          continue
        if (
          typeof person?.name !== 'string' ||
          typeof person.role !== 'string' ||
          !Number.isInteger(person.sprite) ||
          person.sprite < 0 ||
          person.sprite >= faces
        )
          continue
        studio.cast[key] = {
          name: person.name.trim().slice(0, chat ? 32 : 20),
          role: person.role.trim().slice(0, 34),
          sprite: person.sprite,
          ...(validKnit(person.knit) && { knit: person.knit }),
        }
      }
    }
    for (const key of ['garden', 'glass', 'veranda']) if (typeof plan[key] === 'boolean') studio[key] = plan[key]
    for (const [key, lo, hi] of [
      ['width', 9.6, 17.6],
      ['depth', 7.6, 12.6],
      ['deskShift', -0.28, 0.28],
    ])
      if (Number.isFinite(plan[key]) && plan[key] >= lo && plan[key] <= hi) studio[key] = plan[key]
  }
  return output
}
export function preferences(id) {
  if (!isOpaque(id)) throw Error('Bad project')
  const folder = join(process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'), 'studios')
  const path = join(folder, id + '.json')
  let queue = Promise.resolve()
  const store = {
    async load(strict = false) {
      try {
        return filterPrefs(JSON.parse(await readFile(path, 'utf8')))
      } catch (error) {
        if (strict && error.code !== 'ENOENT') throw error
        return {}
      }
    },
    save(data, section = 'preferences') {
      queue = queue
        .catch(() => {})
        .then(async () => {
          const current = await store.load(section === 'fallbacks')
          let next
          if (section === 'studio') next = { ...current, studio: data }
          else if (section === 'display')
            next = { ...current, display: { ...current.display, ...displayPrefs(data) } }
          else if (section === 'glass') next = { ...current, glass: data === true }
          else if (section === 'fallbacks') {
            const fallbacks = { ...current.fallbacks }
            delete fallbacks[data.key]
            if (data.provider !== null) fallbacks[data.key] = data.provider
            next = { ...current, fallbacks }
          } else if (section === 'chatLabels') {
            const labels = { ...current.chatLabels }
            if (data.key) {
              delete labels[data.key]
              if (data.label) labels[data.key] = data.label
            }
            next = { ...current, chatLabels: data.clear ? {} : labels }
          } else
            next = {
              ...data,
              studio: current.studio,
              display: current.display,
              chatLabels: current.chatLabels,
              fallbacks: current.fallbacks,
            }
          const cleaned = filterPrefs(next)
          const content = JSON.stringify(cleaned)
          await mkdir(folder, { recursive: true, mode: 0o700 })
          const tmp = path + '.' + randomUUID()
          await writeFile(tmp, content, { mode: 0o600, flag: 'wx' })
          await rename(tmp, path)
          if (section === 'chatLabels') return cleaned.chatLabels ?? {}
        })
      return queue
    },
    // A folder nobody has opened here starts with a landscape of its own.
    // Anything already saved wins, including an unreadable file.
    async begin(region) {
      await mkdir(folder, { recursive: true, mode: 0o700 })
      try {
        await writeFile(path, JSON.stringify(filterPrefs({ display: { region } })), { mode: 0o600, flag: 'wx' })
        return true
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
        return false
      }
    },
    flush: () => queue.catch(() => {}),
  }
  return store
}
