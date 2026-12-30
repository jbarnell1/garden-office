import { lstat, readdir, unlink, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest, isOpaque, fromHook } from './events.mjs'
import { allowedProject, inProject, observerDirectory, scopeKeys } from './project.mjs'
import { returnTarget } from './return-target.mjs'

const HOUR = 3_600_000
export const RETAIN = 12 * HOUR
const filePattern = /^\d{13}-\d{5}\.jsonl$/
export const maxSegment = 128 * 1024

export async function segments(dir, now, clear = false, prune = true) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = entries
    .filter((d) => d.isFile() && filePattern.test(d.name))
    .map((d) => d.name)
    .sort()
  const keep = []
  for (const file of files) {
    const hour = Number(file.slice(0, 13))
    if (clear || hour + HOUR <= now - RETAIN || hour > now) {
      if (clear || (prune && hour <= now))
        await unlink(join(dir, file)).catch((error) => {
          // Concurrent hooks may all try to prune the same expired file.
          // A sharing violation must not drop the current event. Try pruning
          // again on the next read, but surface errors for explicit deletion.
          if (error.code !== 'ENOENT' && (clear || !['EPERM', 'EBUSY'].includes(error.code))) throw error
        })
    } else {
      keep.push(file)
    }
  }
  if (!prune) return keep.slice(-14)
  while (keep.length > 14) await unlink(join(dir, keep.shift())).catch(() => {})
  return keep
}

export async function recordHook(scope, host, input, at = Date.now(), options) {
  const keys = scopeKeys(scope)
  const project = keys ? await allowedProject(keys, input?.cwd) : scope
  const value = fromHook(project, host, input, at, options)
  if (!value || (!keys && !(await inProject(project, input.cwd)))) return
  if (!value.agent && value.type !== 'model') {
    const seat = process.env.GARDEN_SEAT
    if (/^(?:[1-9]|[1-4]\d|50)$/.test(seat)) value.seat = Number(seat)
    const target = returnTarget()
    if (/^[a-f0-9]{32}$/.test(process.env.GARDEN_PANE_ID ?? ''))
      value.pane = digest('garden-pane', process.env.GARDEN_PANE_ID)
    if (isOpaque(target)) {
      value.returnTarget = target
      if (process.env.GARDEN_RETURN.startsWith('window:')) value.windowReturn = true
    }
  }
  await append(project, value, at)
}

/** Add one line to the project's log. */
export async function append(project, value, at) {
  const dir = await observerDirectory(project, 'events', true)
  const last = (await segments(dir, at)).at(-1)
  const hour = String(at - (at % HOUR))
  let part = last?.startsWith(hour + '-') ? Number(last.slice(14, 19)) : 0
  const filename = () => join(dir, hour + '-' + String(part).padStart(5, '0') + '.jsonl')
  for (;;) {
    const info = await lstat(filename()).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (info && (!info.isFile() || info.nlink !== 1)) return
    if (!info || info.size < maxSegment) break
    // Another hook may have started the next file a moment ago. Share it.
    if (++part > 99999) return
  }
  // One short append per invocation. A leading newline isolates a torn final record.
  await appendFile(filename(), '\n' + JSON.stringify(value) + '\n', { mode: 0o600 })
}
