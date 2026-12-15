// Optional side tap for Claude Code status-line JSON. Never print, save or
// forward the input. The existing renderer remains responsible for stdout.
import { constants } from 'node:fs'
import { open, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { sessionKey } from './events.mjs'
import { inProject, observerDirectory, projectKey } from './project.mjs'

const lifetime = 5 * 60_000
const windowHours = 5
const pattern = /^(\d{13})-([a-f0-9]{24})\.(json|part)$/
const percent = (n) => Number.isFinite(n) && n >= 0 && n <= 100

// Apply the same bounds to status-line inputs and to untrusted disk records.
// A reset only makes sense alongside a current five-hour usage percentage.
function fields(contextLeft, used, resetsAt, now) {
  const values = {}
  if (percent(contextLeft)) values.contextLeft = contextLeft
  if (percent(used) && !(Number.isSafeInteger(resetsAt) && resetsAt <= now)) {
    values.used = used
    if (Number.isSafeInteger(resetsAt) && resetsAt <= now + windowHours * 3_600_000)
      values.resetsAt = resetsAt
  }
  return values
}

async function remove(path) {
  await unlink(path).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
}

// Keep one immutable snapshot per session. A later invocation may finish
// first. Use its capture time, never directory order, to pick the winner.
async function snapshots(dir, now, { clear = false, drop } = {}) {
  const latest = new Map()
  const files = (await readdir(dir, { withFileTypes: true }))
    .filter((e) => e.isFile() && pattern.test(e.name))
    .map((e) => e.name)
    .sort()
    .reverse()
  for (const name of files) {
    const [, time, session, ext] = name.match(pattern)
    const at = Number(time)
    const path = join(dir, name)
    if (!clear && at > now && at <= Date.now()) continue // A concurrent writer won the race.
    if (ext === 'part' && !clear && at > now - lifetime && at <= now) continue
    if (
      clear ||
      at <= now - lifetime ||
      at > now ||
      session === drop ||
      latest.has(session) ||
      latest.size >= 50
    )
      await remove(path)
    else latest.set(session, { path, at })
  }
  return latest
}

async function capture(root, input) {
  const project = await projectKey(root)
  const session = sessionKey(project, 'claude', input?.session_id)
  if (!session || input.agent_id != null || !(await inProject(project, input.cwd))) return
  const at = Date.now()
  const quota = input.rate_limits?.five_hour
  const reset = Number.isSafeInteger(quota?.resets_at) ? quota.resets_at * 1000 : undefined
  const values = fields(input.context_window?.remaining_percentage, quota?.used_percentage, reset, at)
  const hasData = Object.keys(values).length > 0
  const dir = await observerDirectory(project, 'usage', hasData)
  if (!dir) return
  if (!hasData) {
    await snapshots(dir, at, { drop: session })
    return
  }
  const tmp = join(dir, at + '-' + randomBytes(12).toString('hex') + '.part')
  await writeFile(tmp, JSON.stringify(values), { flag: 'wx', mode: 0o600 })
  await rename(tmp, join(dir, at + '-' + session + '.json'))
  await snapshots(dir, Date.now())
}

async function load({ path, at }, now) {
  let file
  try {
    file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    const info = await file.stat()
    if (!info.isFile() || info.nlink !== 1 || info.size > 256) return
    if (process.platform !== 'win32' && (info.uid !== process.getuid() || info.mode & 0o077)) return
    const raw = JSON.parse(await file.readFile('utf8'))
    const values = fields(raw.contextLeft, raw.used, raw.resetsAt, now)
    if (Object.keys(values).length)
      return { at, ...values, ...(values.used !== undefined && { windowHours }) }
  } catch {
    // A malformed or concurrently pruned sample has no effect on the feed.
  } finally {
    await file?.close()
  }
}

export async function readUsage(root, events, since = 0) {
  const dir = await observerDirectory(await projectKey(root), 'usage')
  if (!dir) return {}
  const now = Date.now()
  const latest = await snapshots(dir, now)
  const parents = new Map()
  for (const e of events) {
    if (e.host === 'claude' && !e.agent) parents.set(e.session, e)
  }
  const result = {}
  for (const [session, snapshot] of latest) {
    const e = parents.get(session)
    if (
      !e ||
      e.type === 'end' ||
      e.branchChanged ||
      snapshot.at < since ||
      now - e.at >= (e.type === 'idle' ? 120_000 : lifetime)
    )
      continue
    const sample = await load(snapshot, now)
    if (sample) result[session] = sample
  }
  return result
}

export async function clearUsage(root) {
  const dir = await observerDirectory(await projectKey(root), 'usage')
  if (dir) await snapshots(dir, Date.now(), { clear: true })
}

async function cli() {
  const { values } = parseArgs({
    options: { project: { type: 'string' }, enable: { type: 'boolean' }, clear: { type: 'boolean' } },
  })
  if (!values.project || !isAbsolute(values.project) || Boolean(values.enable) === Boolean(values.clear))
    return
  if (values.clear) return clearUsage(values.project)
  const chunks = []
  let size = 0
  for await (const chunk of process.stdin) {
    size += chunk.length
    if (size > 128 * 1024) return
    chunks.push(chunk)
  }
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
  await capture(values.project, JSON.parse(raw))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const timer = setTimeout(() => process.exit(0), 1500)
  try {
    await cli()
  } catch {
    // Status-line failures must never print the payload or disrupt the renderer.
  } finally {
    clearTimeout(timer)
  }
}
