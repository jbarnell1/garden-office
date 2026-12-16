import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { isOpaque, digest } from '../observer/events.mjs'
import { checkedDirectory, readSettings, replaceSettings } from '../observer/hook-file.mjs'
import { threadId } from '../public/codex-link.js'

export const validName = (name) =>
  typeof name === 'string' && name.length <= 32 && /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name)
export const validTopic = (topic = '') =>
  typeof topic === 'string' && topic.length <= 72 && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(topic)
export const validModel = (model) =>
  typeof model === 'string' && (!model || /^[a-z0-9][a-z0-9._-]{0,79}(?:\[1m\])?$/.test(model))
export const validSeat = (seat) => Number.isInteger(seat) && seat >= 1 && seat <= 50
const valid = (row) =>
  !!row &&
  ['claude', 'codex', 'copilot'].includes(row.provider) &&
  threadId(row.hostId) &&
  isOpaque(row.folder) &&
  validSeat(row.seat) &&
  validName(row.name) &&
  validTopic(row.topic) &&
  validModel(row.model) &&
  Number.isSafeInteger(row.at) &&
  row.at > 0
export const conversationKey = ({ provider, hostId, folder }) => digest(provider, hostId, folder)
const record = ({ provider, hostId, folder, name, topic, model, seat, at }) => ({
  provider,
  hostId,
  folder,
  name,
  ...(topic && { topic }),
  model,
  seat,
  at,
})

// Only the host-native resume pointer and a small card are durable. Never
// serialize a live session wholesale, even if its current schema seems safe.
export function conversationHistory(project) {
  if (!isOpaque(project)) throw RangeError()
  const home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  const dir = join(home, 'conversations')
  const location = { dir, path: join(dir, project + '.json') }
  let previous = Promise.resolve()
  async function access(edit) {
    if (!isAbsolute(home)) throw RangeError()
    try {
      await checkedDirectory(home, !!edit, true)
    } catch (error) {
      if (!edit && error.code === 'ENOENT') return []
      throw error
    }
    const before = await readSettings(location, true)
    if (before.state && before.state !== 'absent') throw RangeError()
    const list = before.state === 'absent' ? [] : before.value
    if (!Array.isArray(list) || list.length > 48 || !list.every(valid)) throw RangeError()
    const cards = list.map(record)
    if (!edit) return cards.map((row) => ({ ...row, id: conversationKey(row) }))
    await replaceSettings(location, before, JSON.stringify(edit(cards).slice(0, 48)))
  }
  const write = (edit) => {
    const result = previous.then(() => access(edit))
    previous = result.catch(() => {})
    return result
  }
  return {
    async list() {
      await previous
      return access()
    },
    remember(item) {
      const row = record(item)
      if (!valid(row)) throw RangeError()
      return write((list) => [
        row,
        ...list.filter((other) => conversationKey(other) !== conversationKey(row)),
      ])
    },
    forget(id) {
      return write((list) => list.filter((row) => conversationKey(row) !== id))
    },
    flush: () => previous,
  }
}
