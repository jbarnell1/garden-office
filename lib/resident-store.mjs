import { homedir } from 'node:os'
import { join } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { checkedDirectory, readSettings, replaceSettings } from '../observer/hook-file.mjs'
import { releaseInfo, validWatchConfig } from '../public/release-info.js'
import { validRemote } from './resident-remote.mjs'
import { validTopics } from '../public/contracts-finding.js'
import { validTrial } from '../public/contracts-trial.js'

const hour = 3600000
export const residentTime = (ms) =>
  Number.isSafeInteger(ms) && ms >= 0 && ms <= 8640000000000000 - 2 * 24 * hour
export const residentFields = (value, keys) =>
  value &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).every((key) => keys.includes(key))

function stored(state, project) {
  if (
    !residentFields(state, ['project', 'day', 'used', 'watch']) ||
    state.project !== project ||
    !Number.isSafeInteger(state.day) ||
    state.day < -24 * hour ||
    state.day > 8640000000000000 - 24 * hour ||
    !Number.isInteger(state.used) ||
    state.used < 0 ||
    state.used > 12
  )
    return false
  const w = state.watch
  if (w === null) return true
  return (
    residentFields(w, [
      'id',
      'version',
      'config',
      'discussion',
      'remote',
      'paused',
      'due',
      'lastAttempt',
      'lastSuccess',
      'failed',
      'pending',
      'items',
    ]) &&
    isOpaque(w.id) &&
    isOpaque(w.version) &&
    validWatchConfig(w.config) &&
    (!w.remote || w.config.source !== 'papers') &&
    (!Object.hasOwn(w, 'discussion') || isOpaque(w.discussion)) &&
    typeof w.paused === 'boolean' &&
    typeof w.failed === 'boolean' &&
    (Object.hasOwn(w, 'remote') ? validRemote(w, residentTime) : residentTime(w.due)) &&
    (w.lastAttempt === undefined || residentTime(w.lastAttempt)) &&
    (w.lastSuccess === undefined || (residentTime(w.lastSuccess) && residentTime(w.lastAttempt))) &&
    (!w.failed || residentTime(w.lastAttempt)) &&
    (w.pending === undefined ||
      (isOpaque(w.pending) && residentTime(w.lastAttempt) && !w.failed && !w.paused)) &&
    Array.isArray(w.items) &&
    w.items.length <= w.config.keep &&
    w.items.every(
      (item) =>
        residentFields(item, ['tag', 'published', 'at', 'unread', 'topics', 'follow', 'decision', 'trial']) &&
        (item.trial === undefined ||
          (w.config.source === 'papers' && item.topics?.length && validTrial(item.trial))) &&
        (!Object.hasOwn(item, 'decision') ||
          (!item.unread &&
            (item.decision === 'defer' ? item.follow === true : item.decision === 'keep' && !item.follow))) &&
        (!Object.hasOwn(item, 'follow') || item.follow === true) &&
        (!Object.hasOwn(item, 'topics') || (w.config.topics === true && validTopics(item.topics))) &&
        residentTime(item.at) &&
        typeof item.unread === 'boolean' &&
        !!releaseInfo(w.config.source, item),
    ) &&
    new Set(w.items.map((item) => item.tag)).size === w.items.length
  )
}

// Serialize only short local transactions. The underlying replacement also
// verifies the original bytes inside an exclusive lock across processes.
const queues = new Map()
export function residentStore(project, home) {
  return residentRecord(project, home, 'watch.json', stored)
}

export function residentRecord(
  project,
  home = process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'),
  filename,
  validate,
) {
  if (
    !isOpaque(project) ||
    ![
      'watch.json',
      'project-duty.json',
      'practice.json',
      'team-summary.json',
      'inbox.json',
      'workspace-folders.json',
    ].includes(filename)
  )
    throw RangeError()
  const parent = join(home, 'residents')
  const dir = join(parent, project)
  const location = { dir, path: join(dir, filename) }
  const key = digest(process.platform === 'win32' ? dir.toLowerCase() : dir)

  async function access(update) {
    try {
      await checkedDirectory(home, false, true)
      await checkedDirectory(parent, false, true)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    const before = await readSettings(location, true)
    const absent = before.state === 'absent'
    // Invalid, partially written or foreign records never mean "new watch".
    if (!absent && !validate(before.value, project)) throw RangeError()
    let writable = true
    async function save(value) {
      if (!writable || !validate(value, project)) throw RangeError()
      writable = false
      const source = JSON.stringify(value)
      await checkedDirectory(home, absent, true)
      await checkedDirectory(parent, absent, true)
      await replaceSettings(location, before, source)
    }
    try {
      return await update(before.value, save)
    } finally {
      writable = false
    }
  }

  function transaction(update) {
    const previous = queues.get(key) ?? Promise.resolve()
    const task = previous.catch(() => {}).then(() => access(update))
    queues.set(key, task)
    return task.finally(() => {
      if (queues.get(key) === task) queues.delete(key)
    })
  }

  return { key, transaction }
}
