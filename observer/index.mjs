import { copilotConfig } from './copilot.mjs'
import { lstat, readdir, readFile, unlink, appendFile } from 'node:fs/promises'
import { join, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isOpaque, fromDisk, fromHook, correlated } from './events.mjs'
import { projectKey, inProject, observerDirectory } from './project.mjs'
import { returnTarget } from './return.mjs'

const HOUR = 3_600_000
const RETAIN = 12 * HOUR
const filePattern = /^\d{13}-\d{5}\.jsonl$/
const maxSegment = 128 * 1024
const limit = 600

async function segments(dir, now, clear = false, prune = true) {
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

export async function recordHook(project, host, input, at = Date.now(), options) {
  const value = fromHook(project, host, input, at, options)
  if (!value || !(await inProject(project, input.cwd))) return
  if (!value.agent && value.type !== 'model') {
    const seat = process.env.GARDEN_SEAT
    if (/^(?:[1-9]|[1-4]\d|50)$/.test(seat)) value.seat = Number(seat)
    const target = returnTarget()
    if (isOpaque(target)) {
      value.returnTarget = target
      if (process.env.GARDEN_RETURN.startsWith('window:')) value.windowReturn = true
    }
  }
  const dir = await observerDirectory(project, 'events', true)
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

// Project the current session model onto the last ordinary signal without
// changing the model reported at the time of that action. A switch alone
// cannot create a worker, answer a question or advance an activity clock.
function projectSignals(records, turns) {
  const active = new Map()
  const last = new Map()
  const seen = new Set()
  const cancelled = new Set()
  const events = []
  for (const row of records) {
    if (row.type === 'model') {
      active.set(row.session, row.model)
      continue
    }
    if (row.host === 'claude' && !row.agent) {
      const turn = turns.get(row)
      // A new prompt may already be active while Interrupt is running.
      // Missing or ambiguous evidence cannot dismiss an existing request.
      // Late hooks for the cancelled prompt cannot raise it a second time.
      if (turn && cancelled.has(turn)) continue
      if (row.type === 'interrupt') {
        if (!turn || !seen.has(turn)) continue
        cancelled.add(turn)
        const previous = last.get(row.session)
        if (!previous || turns.get(previous) !== turn) continue
        row.type = 'idle'
        row.interrupted = true
      } else if (turn) seen.add(turn)
      if (row.model) active.delete(row.session)
      last.set(row.session, row)
    }
    events.push(row)
  }
  for (const [session, model] of active) {
    const row = last.get(session)
    if (row) row.sessionModel = model
  }
  return events
}

export async function readEvents(projectPath, { targets = false, prune = true } = {}) {
  const dir = await observerDirectory(await projectKey(projectPath), 'events')
  if (!dir) return []
  const now = Date.now()
  const files = await segments(dir, now, false, prune)
  const found = new Map()
  // Keep prompt fingerprints private, including for terminal, doctor and
  // campus reads. Neither the viewer nor callers need them after matching.
  const turns = new WeakMap()
  const metadata = (event) => event?.type === 'model' || event?.type === 'interrupt'
  let markers = 0
  let gap = false
  for (const file of files.reverse()) {
    // Newest segment first, oldest line first within each segment. A torn
    // record could revoke any earlier binding here. Keep those claims for
    // conflict detection, but never authorize focus from them. Recompute
    // from scratch on each read so a concurrent append can finish normally.
    const newerGap = gap
    const bindings = []
    function damaged() {
      if (!targets) return
      gap = true
      for (const event of bindings) event.returnUncertain = true
      bindings.length = 0
    }
    const path = join(dir, file)
    const info = await lstat(path).catch(() => undefined)
    const safe = info?.isFile() && info.nlink === 1 && info.size <= maxSegment * 2
    const data = safe && (await readFile(path, 'utf8').catch(() => ''))
    if (!data) {
      damaged()
      continue
    }
    for (const line of data.split('\n')) {
      if (!line) continue
      if (line.length > 512) {
        damaged()
        continue
      }
      try {
        const record = JSON.parse(line)
        const event = fromDisk(record)
        if (!event || event.at > now) {
          damaged()
          continue
        }
        if (event.at < now - RETAIN) continue
        if (targets && !event.agent && event.type !== 'model' && isOpaque(record.returnTarget)) {
          event.returnTarget = record.returnTarget
          if (record.windowReturn === true) event.windowReturn = true
          if (newerGap) event.returnUncertain = true
          else bindings.push(event)
        }
        const prior = found.get(event.id)
        if (prior && prior.at <= event.at) continue
        if (metadata(prior)) markers--
        if (metadata(event)) markers++
        if (
          event.host === 'claude' &&
          !event.agent &&
          !['start', 'idle', 'error', 'end', 'model'].includes(event.type) &&
          isOpaque(record.turn)
        )
          turns.set(event, event.session + record.turn)
        found.set(event.id, event)
      } catch {
        damaged()
      }
    }
    if (found.size - markers >= limit) break
  }
  const records = [...found.values()].sort((a, b) => a.at - b.at)
  return (markers ? projectSignals(records, turns) : records).slice(-limit)
}

export async function clearEvents(projectPath) {
  const dir = await observerDirectory(await projectKey(projectPath), 'events')
  const { clearUsage } = await import('./usage.mjs')
  await Promise.all([dir && segments(dir, Date.now(), true), clearUsage(projectPath)])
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
  claude: [
    'Notification',
    'PostModelSwitch',
    'PostToolUseFailure',
    'StopFailure',
    'SessionEnd',
    'TaskCreated',
    'TaskCompleted',
    'TeammateIdle',
  ],
  codex: ['PreModelRequest', 'Interrupt'],
}

function command(host, project) {
  const node = process.versions.electron ? process.env.npm_node_execpath : process.execPath
  if (!node || !isAbsolute(node) || !/[\\/]node(?:\.exe)?$/i.test(node)) {
    throw new Error('Generate the hook preview with Node from the command line. See docs/CONNECT.md.')
  }
  const path = fileURLToPath(new URL('./capture.mjs', import.meta.url))
  if (host === 'copilot') return copilotConfig(node, [path, host, project])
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
export async function hookConfig(projectPath, host, { interrupt = false } = {}) {
  if (interrupt && host !== 'claude') throw new Error('Interrupt previews require Claude Code.')
  if (host === 'copilot') return command(host, await projectKey(projectPath))
  if (!Object.hasOwn(extra, host)) throw new Error('Choose claude, codex or copilot.')
  const handler = {
    type: 'command',
    ...command(host, await projectKey(projectPath)),
    async: true,
    timeout: 3,
  }
  function handlerFor(name) {
    if (name === 'SessionEnd') return { ...handler, timeout: 1 }
    if (!interrupt || !correlated.has(name)) return handler
    const enabled = { ...handler, args: [...handler.args, '--interrupt'] }
    // Claude ignores async on Interrupt. Keep its lifetime short and
    // omit the option entirely so the preview describes actual behavior.
    if (name === 'Interrupt') {
      delete enabled.async
      enabled.timeout = 1
    }
    return enabled
  }
  return {
    // Claude's teardown is best effort. Don't increase its default exit budget.
    // Codex would run SessionEnd synchronously, so never register it there.
    hooks: Object.fromEntries(
      [...common, ...extra[host], ...(interrupt ? ['Interrupt'] : [])].map((name) => [
        name,
        [{ hooks: [handlerFor(name)] }],
      ]),
    ),
  }
}
