import { validChatMode } from '../public/contracts-chat-options.js'
import { homedir } from 'node:os'
import { setTimeout as pause } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'
import { join, isAbsolute } from 'node:path'
import { isOpaque, digest } from '../observer/events.mjs'
import { checkedDirectory, readSettings, replaceSettings } from '../observer/hook-file.mjs'
import { threadId } from '../public/codex-link.js'
import {
  conversationLimits,
  validModel,
  validMessage,
  validName,
  validProvider,
  validSeat,
  validTopic,
} from '../public/contracts-conversation.js'

export { validName, validTopic, validModel, validSeat }
// Keep the worst-case 48 cards below the private settings file limit,
// even for escaped text. No transcripts or attachment references.
export const validDraft = (text) => validMessage(text) && Buffer.byteLength(JSON.stringify(text)) <= 4096
const draftKey = (card) => card.draft?.key ?? null
export const validVoice = (value) =>
  typeof value === 'string' && value.length <= 160 && !/[\p{Cc}\p{Bidi_Control}]/u.test(value)
const valid = (row) =>
  !!row &&
  validProvider(row.provider) &&
  (row.imported === undefined || row.imported === true) &&
  (row.kept === undefined || row.kept === true) &&
  threadId(row.hostId) &&
  isOpaque(row.folder) &&
  (row.previousCharacter === undefined || isOpaque(row.previousCharacter)) &&
  (row.previousProvider === undefined ||
    (isOpaque(row.previousCharacter) &&
      validProvider(row.previousProvider) &&
      row.previousProvider !== row.provider)) &&
  validSeat(row.seat) &&
  validName(row.name) &&
  validTopic(row.topic) &&
  validModel(row.model) &&
  (row.voice === undefined || validVoice(row.voice)) &&
  (row.mode === undefined || validChatMode(row.provider, row.mode)) &&
  Number.isSafeInteger(row.at) &&
  row.at > 0 &&
  (row.draft === undefined || (isOpaque(row.draft?.key) && validDraft(row.draft.text)))
export const conversationKey = ({ provider, hostId, folder }) => digest(provider, hostId, folder)
// Older saved transfers have only the appearance reference. Never derive
// the previous provider from an outfit, another card or a similar desk.
export const handoverFields = ({ previousCharacter, previousProvider } = {}) => ({
  ...(previousCharacter !== undefined && { previousCharacter }),
  ...(previousProvider !== undefined && { previousProvider }),
})
function record(item) {
  const { provider, hostId, folder, name, topic, model, seat, at } = item
  return {
    ...handoverFields(item),
    ...(item.voice && { voice: item.voice }),
    ...(item.mode && { mode: item.mode }),
    ...(item.imported && { imported: true }),
    ...(item.kept && { kept: true }),
    provider,
    hostId,
    folder,
    name,
    ...(topic && { topic }),
    model,
    seat,
    at,
  }
}

// Another office saves by swapping in a whole new file. A read that lands on
// the swap sees a different file than it checked, so look again. A file that
// is really unsafe stays refused.
export async function settled(location) {
  for (let tries = 0; ; tries++) {
    const found = await readSettings(location, true)
    if (!['skipped', 'unreadable'].includes(found.state) || tries === 5) return found
    await pause(5 + tries * 10)
  }
}

// Project onto an allowlist in both directions. A deliberately saved draft
// is only available through a specific read, never through list().
export function conversationHistory(project) {
  if (!isOpaque(project)) throw RangeError()
  const home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  const dir = join(home, 'conversations')
  const location = { dir, path: join(dir, project + '.json') }
  let previous = Promise.resolve()
  async function access(edit, read) {
    if (!isAbsolute(home)) throw RangeError()
    try {
      await checkedDirectory(home, !!edit, true)
    } catch (error) {
      if (!edit && error.code === 'ENOENT') return read([])
      throw error
    }
    const before = await settled(location)
    if (before.state && before.state !== 'absent') throw RangeError()
    const list = before.state === 'absent' ? [] : before.value
    if (!Array.isArray(list) || list.length > conversationLimits.recent || !list.every(valid)) throw RangeError()
    if (new Set(list.map(conversationKey)).size !== list.length) throw RangeError()
    if (!edit) return read(list)
    const cards = list.map((row) => ({
      ...record(row),
      ...(row.draft && { draft: { key: row.draft.key, text: row.draft.text } }),
    }))
    const result = edit(cards)
    if (result === undefined) return
    await replaceSettings(location, before, JSON.stringify(cards.slice(0, conversationLimits.recent)))
    return result
  }
  const write = (edit) => {
    const result = previous.then(() => access(edit))
    previous = result.catch(() => {})
    return result
  }
  return {
    async list() {
      await previous
      return access(null, (list) =>
        list.map((row) => ({
          ...record(row),
          id: conversationKey(row),
          ...(row.draft && { draftKey: row.draft.key }),
        })),
      )
    },
    addLink(item) {
      const row = record(item)
      if (!row.imported || !valid(row)) throw RangeError()
      return write((list) => {
        if (list.length >= conversationLimits.recent || list.some((other) => conversationKey(other) === conversationKey(row))) return
        list.unshift(row)
        return true
      })
    },
    updateVoice(id, voice) {
      if (!validVoice(voice)) throw RangeError()
      return write((list) => {
        const row = list.find((item) => conversationKey(item) === id)
        if (!row) return
        if (voice) row.voice = voice
        else delete row.voice
        return true
      })
    },
    updateTopic(id, topic) {
      if (!validTopic(topic)) throw RangeError()
      return write((list) => {
        const row = list.find((item) => conversationKey(item) === id)
        if (!row) return
        if (topic) row.topic = topic
        else delete row.topic
        return true
      })
    },
    // Whether this conversation was open when the office last saw it.
    keep(id, value) {
      return write((list) => {
        const row = list.find((item) => conversationKey(item) === id)
        if (!row || !!row.kept === !!value) return
        if (value) row.kept = true
        else delete row.kept
        return true
      })
    },
    updateOptions(id, model, mode) {
      return write((list) => {
        const card = list.find((row) => conversationKey(row) === id)
        if (!card) return
        if (!validModel(model) || !validChatMode(card.provider, mode)) throw RangeError()
        card.model = model
        if (mode) card.mode = mode
        else delete card.mode
        return true
      })
    },
    remember(item) {
      const row = record(item)
      if (!valid(row)) throw RangeError()
      return write((list) => {
        const index = list.findIndex((other) => conversationKey(other) === conversationKey(row))
        const old = index >= 0 && list.splice(index, 1)[0]
        if (old?.voice && item.voice === undefined) row.voice = old.voice
        if (old?.draft) row.draft = old.draft
        list.unshift(row)
        return draftKey(row)
      })
    },
    async readDraft(id, key) {
      await previous
      return access(null, (list) => {
        const card = list.find((row) => conversationKey(row) === id)
        if (card?.draft && draftKey(card) === key) return card.draft.text
      })
    },
    updateDraft(id, expected, text, guard) {
      if (text !== null && !validDraft(text)) throw RangeError()
      return write((list) => {
        const card = list.find((row) => conversationKey(row) === id)
        if (!card || draftKey(card) !== expected || !guard()) return
        if (text === null) delete card.draft
        else card.draft = { key: randomBytes(12).toString('hex'), text }
        return draftKey(card)
      })
    },
    forget(id) {
      return write((list) => {
        const index = list.findIndex((row) => conversationKey(row) === id)
        if (index < 0) return
        list.splice(index, 1)
        return true
      })
    },
    flush: () => previous,
  }
}
