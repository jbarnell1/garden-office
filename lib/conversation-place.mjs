import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { isOpaque } from '../observer/events.mjs'
import { checkedDirectory, replaceSettings } from '../observer/hook-file.mjs'
import { settled } from './conversation-history.mjs'
import { bareModel } from '../public/contracts-models.js'
import { conversationLimits, validModel } from '../public/contracts-conversation.js'

// Where somebody left off: which desk was open, what they had typed, whose
// reply was cut short and which exact model a family name stood for. Only saved
// conversations have a place here, by the same opaque key as their Recent card.
// No sent message or reply is ever kept.
const room = 200 * 1024
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= conversationLimits.message

// A damaged file loses a convenience, never a conversation. Start over.
function read(value) {
  const drafts = new Map()
  const rows = value?.drafts && typeof value.drafts === 'object' ? Object.entries(value.drafts) : []
  for (const [id, draft] of rows.slice(-conversationLimits.recent))
    if (isOpaque(id) && text(draft)) drafts.set(id, draft)
  const cut = Array.isArray(value?.cut) ? value.cut.filter(isOpaque).slice(-conversationLimits.recent) : []
  const models = new Map()
  const exact = value?.models && typeof value.models === 'object' ? Object.entries(value.models) : []
  for (const [id, model] of exact.slice(-conversationLimits.recent))
    if (isOpaque(id) && model && validModel(model) && bareModel(model)) models.set(id, model)
  return { drafts, models, cut: new Set(cut), ...(isOpaque(value?.open) && { open: value.open }) }
}
const write = ({ open, drafts, cut, models }) =>
  JSON.stringify({
    ...(open && { open }),
    drafts: Object.fromEntries(drafts),
    cut: [...cut],
    ...(models.size && { models: Object.fromEntries(models) }),
  })

export function conversationPlace(project) {
  if (!isOpaque(project)) throw RangeError()
  const home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  const dir = join(home, 'conversations')
  const location = { dir, path: join(dir, project + '.place.json') }
  let previous = Promise.resolve()
  async function load() {
    const before = await settled(location)
    if (['skipped', 'unreadable'].includes(before.state)) throw RangeError()
    return { before, place: read(before.value) }
  }
  function change(edit) {
    const result = previous.then(async () => {
      if (!isAbsolute(home)) throw RangeError()
      await checkedDirectory(home, true, true)
      const { before, place } = await load()
      const old = write(place)
      edit(place)
      const next = write(place)
      if (next === old) return true
      if (Buffer.byteLength(next) > room) return false
      await replaceSettings(location, before, next)
      return true
    })
    previous = result.catch(() => {})
    return result.catch(() => false)
  }
  return {
    // In turn with the writes, so a read never lands on a file being replaced.
    read() {
      const result = previous.then(load).then(
        ({ place }) => place,
        () => read(),
      )
      previous = result
      return result
    },
    /** Resolves to whether the text is safely on disk. */
    draft: (id, value) =>
      change(({ drafts }) => {
        drafts.delete(id)
        if (text(value)) drafts.set(id, value)
      }),
    model: (id, value) =>
      change(({ models }) => {
        models.delete(id)
        if (value) models.set(id, value)
      }),
    open: (id) =>
      change((place) => {
        place.open = id
      }),
    cut: (ids, on = true) =>
      change(({ cut }) => {
        for (const id of ids) {
          if (on) cut.add(id)
          else cut.delete(id)
        }
      }),
    forget: (id) =>
      change((place) => {
        place.drafts.delete(id)
        place.cut.delete(id)
        place.models.delete(id)
        if (place.open === id) place.open = undefined
      }),
    flush: () => previous,
  }
}
