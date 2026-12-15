import { mkdir, lstat, readdir, readFile, realpath, unlink, appendFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { digest, isOpaque, fromDisk, fromHook } from './events.mjs'
import { returnTarget } from './return.mjs'

const HOUR = 3_600_000
const RETAIN = 12 * HOUR
const filePattern = /^\d{13}-\d{5}\.jsonl$/
const maxSegment = 128 * 1024
const limit = 600

function key(path) {
  return digest(process.platform === 'win32' ? path.toLowerCase() : path)
}

async function projectKey(path) {
  const root = await realpath(resolve(path))
  if (!(await lstat(root)).isDirectory()) throw new Error('Choose an existing project directory.')
  return key(root)
}

// A copied snippet must never watch a different project. Permit subdirectories,
// resolving symlinks first. Only a fingerprint of the selected path is configured.
async function inProject(project, cwd) {
  if (typeof cwd !== 'string' || !isAbsolute(cwd)) return false
  let dir = await realpath(cwd)
  while (true) {
    if (key(dir) === project) return true
    if (dirname(dir) === dir) return false
    dir = dirname(dir)
  }
}

async function directory(project, create = false) {
  if (!isOpaque(project)) throw new Error('Invalid project id')
  let dir = resolve(process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'))
  for (const part of ['', 'events', project]) {
    dir = join(dir, part)
    if (create) await mkdir(dir, { mode: 0o700, recursive: true })
    const info = await lstat(dir).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (!info) return
    if (!info.isDirectory()) throw new Error('Unsafe observer directory')
  }
  return dir
}

async function segments(dir, now, clear = false) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = entries
    .filter((d) => d.isFile() && filePattern.test(d.name))
    .map((d) => d.name)
    .sort()
  const keep = []
  for (const file of files) {
    const hour = Number(file.slice(0, 13))
    if (clear || hour + HOUR <= now - RETAIN || hour > now) {
      if (clear || hour <= now)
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
  while (keep.length > 14) await unlink(join(dir, keep.shift())).catch(() => {})
  return keep
}

export async function recordHook(project, host, input, at = Date.now()) {
  const value = fromHook(project, host, input, at)
  if (!value || !(await inProject(project, input.cwd))) return
  if (!value.agent) {
    const seat = process.env.GARDEN_SEAT
    if (/^(?:[1-9]|[1-4]\d|50)$/.test(seat)) value.seat = Number(seat)
    const target = returnTarget()
    if (isOpaque(target)) {
      value.returnTarget = target
      if (process.env.GARDEN_RETURN.startsWith('window:')) value.windowReturn = true
    }
  }
  const dir = await directory(project, true)
  const last = (await segments(dir, at)).at(-1)
  const hour = String(at - (at % HOUR))
  let part = last?.startsWith(hour + '-') ? Number(last.slice(14, 19)) : 0
  const filename = () => join(dir, hour + '-' + String(part).padStart(5, '0') + '.jsonl')
  const info = await lstat(filename()).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (info && (!info.isFile() || info.nlink !== 1)) return
  if (info && info.size >= maxSegment) {
    part++
    if (part > 99999 || (await lstat(filename()).catch(() => undefined))) return
  }
  // One short append per invocation. A leading newline isolates a torn final record.
  await appendFile(filename(), '\n' + JSON.stringify(value) + '\n', { mode: 0o600 })
}

export async function readEvents(projectPath, { targets = false } = {}) {
  const dir = await directory(await projectKey(projectPath))
  if (!dir) return []
  const now = Date.now()
  const files = await segments(dir, now)
  const found = new Map()
  for (const file of files.reverse()) {
    const path = join(dir, file)
    const info = await lstat(path).catch(() => undefined)
    if (!info?.isFile() || info.nlink !== 1 || info.size > maxSegment * 2) continue
    const lines = (await readFile(path, 'utf8').catch(() => '')).split('\n')
    for (const line of lines) {
      if (!line || line.length > 512) continue
      try {
        const record = JSON.parse(line)
        const event = fromDisk(record)
        if (!event || event.at < now - RETAIN || event.at > now) continue
        if (targets && !event.agent && isOpaque(record.returnTarget)) {
          event.returnTarget = record.returnTarget
          if (record.windowReturn === true) event.windowReturn = true
        }
        if (!found.has(event.id) || event.at < found.get(event.id).at) found.set(event.id, event)
      } catch {
        /* malformed or partial line */
      }
    }
    if (found.size >= limit) break
  }
  return [...found.values()].sort((a, b) => a.at - b.at).slice(-limit)
}

export async function clearEvents(projectPath) {
  const dir = await directory(await projectKey(projectPath))
  if (dir) await segments(dir, Date.now(), true)
}

const common = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PermissionRequest',
  'PostToolUse',
  'SubagentStart',
  'SubagentStop',
  'Stop',
]
const extra = {
  claude: ['Notification', 'PostToolUseFailure', 'StopFailure', 'SessionEnd'],
  codex: ['PreModelRequest', 'Interrupt'],
}

function command(host, project) {
  const node = process.versions.electron ? process.env.npm_node_execpath : process.execPath
  if (!node || !isAbsolute(node) || !/[\\/]node(?:\.exe)?$/i.test(node)) {
    throw new Error('Generate the hook preview with Node from the command line. See docs/CONNECT.md.')
  }
  const path = fileURLToPath(new URL('./capture.mjs', import.meta.url))
  if (host === 'claude') return { command: node, args: [path, host, project] }
  const quote = (path) => {
    if (process.platform === 'win32') {
      if (/["%!\r\n]/.test(path)) throw new Error('Use installation paths without quotes, % or !.')
      return '"' + path + '"'
    }
    return "'" + path.replaceAll("'", "'\\''") + "'"
  }
  return { command: [quote(node), quote(path), host, project].join(' ') }
}

// Return a proposed object only. Do not write or read host settings.
export async function hookConfig(projectPath, host) {
  if (!Object.hasOwn(extra, host)) throw new Error('Choose claude or codex.')
  const handler = {
    type: 'command',
    ...command(host, await projectKey(projectPath)),
    async: true,
    timeout: 3,
  }
  return {
    // Claude's teardown is best effort. Don't increase its default exit budget.
    // Codex would run SessionEnd synchronously, so never register it there.
    hooks: Object.fromEntries(
      [...common, ...extra[host]].map((name) => [
        name,
        [{ hooks: [name === 'SessionEnd' ? { ...handler, timeout: 1 } : handler] }],
      ]),
    ),
  }
}
