import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { checkedDirectory, replaceSettings } from '../observer/hook-file.mjs'
import { settled } from './conversation-history.mjs'
import { providers } from '../public/contracts-conversation.js'
import { reportedModels } from '../public/contracts-chat-options.js'
import { bareModel, newerModel, sameFamily } from '../public/contracts-models.js'

// The last model list each provider reported on this computer, so a new
// conversation can offer it before anyone connects. Identifiers only. A model
// that wasn't there before is news until somebody has seen it.
const month = 30 * 86400000
const time = (value) => Number.isSafeInteger(value) && value > 0
const ids = (provider, value, size = 64) => reportedModels(provider, value).slice(-size)

function read(value) {
  const state = {}
  for (const provider of providers) {
    const row = value?.[provider]
    if (!row || typeof row !== 'object') continue
    const news = (Array.isArray(row.news) ? row.news : [])
      .filter((n) => ids(provider, [n?.model]).length && time(n.at))
      .map((n) => ({ model: n.model, at: n.at, ...(n.seen === true && { seen: true }) }))
    state[provider] = {
      models: ids(provider, row.models),
      known: ids(provider, row.known),
      news: news.slice(-8),
    }
  }
  return state
}

export function providerModels(now = Date.now) {
  const home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office')
  const location = { dir: home, path: join(home, 'models.json') }
  let state = {}
  let previous = settled(location).then(
    (before) => void (state = read(before.value)),
    () => {},
  )
  function change(edit) {
    const result = previous.then(async () => {
      if (!isAbsolute(home)) throw RangeError()
      await checkedDirectory(home, true, true)
      const before = await settled(location)
      if (['skipped', 'unreadable'].includes(before.state)) throw RangeError()
      const old = JSON.stringify(read(before.value))
      const next = JSON.parse(old)
      edit(next)
      state = next
      const text = JSON.stringify(next)
      if (text !== old) await replaceSettings(location, before, text)
      return text !== old
    })
    previous = result.catch(() => {})
    return result.catch(() => false)
  }
  const entry = (provider, model) => state[provider]?.news.find((n) => bareModel(n.model) === bareModel(model))
  return {
    ready: () => previous,
    /** Resolves to whether anything changed. */
    report(provider, models, resolved = {}) {
      const listed = ids(provider, models)
      const every = ids(provider, [...listed, ...Object.values(resolved)].map(bareModel))
      if (!listed.length) return Promise.resolve(false)
      return change((state) => {
        const row = (state[provider] ??= { models: [], known: [], news: [] })
        // A family name such as opus is a way to choose, not a model.
        const exact = every.filter((id) => /\d/.test(id))
        const added = row.known.length
          ? exact.filter(
              (id) =>
                !row.known.includes(id) &&
                !row.known.some((old) => newerModel(old, id)) &&
                !exact.some((other) => newerModel(other, id)),
            )
          : []
        row.news = [
          ...row.news.filter((n) => now() - n.at < month && !added.some((id) => sameFamily(id, n.model))),
          ...added.map((model) => ({ model, at: now() })),
        ].slice(-8)
        row.known = [...new Set([...row.known, ...exact])].slice(-64)
        row.models = listed
      })
    },
    lists: () =>
      Object.fromEntries(
        Object.entries(state)
          .filter(([, row]) => row.models.length)
          .map(([provider, row]) => [provider, row.models]),
      ),
    /** Whether this model turned up recently, seen or not. */
    arrived: (provider, model) => !!entry(provider, model),
    /** Whether it was already here to choose. */
    familiar: (provider, model) =>
      !entry(provider, model) && !!state[provider]?.known.includes(bareModel(model)),
    news: () =>
      Object.entries(state).flatMap(([provider, row]) =>
        row.news
          .filter((n) => !n.seen && now() - n.at < month)
          .map(({ model, at }) => ({ id: digest('model', provider, model), provider, model, at })),
      ),
    seen(id) {
      if (!isOpaque(id)) throw RangeError()
      return change((state) => {
        for (const [provider, row] of Object.entries(state))
          for (const n of row.news) if (digest('model', provider, n.model) === id) n.seen = true
      })
    },
    flush: () => previous,
  }
}
