import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile, mkdir, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { isOpaque } from '../observer/events.mjs'

export function filterPrefs(input = {}) {
  const output = { custom: {} }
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
  return output
}
export function preferences(id) {
  if (!isOpaque(id)) throw Error('Bad project')
  const folder = join(process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'), 'studios')
  const path = join(folder, id + '.json')
  let queue = Promise.resolve()
  return {
    async load() {
      try {
        return filterPrefs(JSON.parse(await readFile(path, 'utf8')))
      } catch {
        return {}
      }
    },
    save(data) {
      const content = JSON.stringify(filterPrefs(data))
      queue = queue
        .catch(() => {})
        .then(async () => {
          await mkdir(folder, { recursive: true, mode: 0o700 })
          const tmp = path + '.' + randomUUID()
          await writeFile(tmp, content, { mode: 0o600, flag: 'wx' })
          await rename(tmp, path)
        })
      return queue
    },
  }
}
