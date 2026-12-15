import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { digest, isOpaque } from './events.mjs'

const windowKey = /^[1-9]\d{0,9}:[1-9]\d{0,18}:[1-9]\d{0,15}$/
const windowFingerprint = (key) => digest('window-v1', key)
const fingerprint = (server, pane, processId) => digest('tmux-v1', server, pane, processId)

// Environment only. Never inspect the hook payload or persist the tmux socket,
// process IDs, pane identifier, or the CLI's actual session ID.
export function returnTarget(env = process.env) {
  if (env.GARDEN_RETURN?.startsWith('window:')) {
    const key = env.GARDEN_RETURN.slice(7)
    return windowKey.test(key) ? windowFingerprint(key) : undefined
  }
  const launch = /^tmux:([1-9]\d{0,9})$/.exec(env.GARDEN_RETURN || '')
  if (!launch || !/^%\d{1,10}$/.test(env.TMUX_PANE)) return
  const server = /,([1-9]\d{0,9}),\d+$/.exec(env.TMUX || '')
  if (server) return fingerprint(server[1], env.TMUX_PANE, launch[1])
}

// Do not search a repository's PATH or accept a socket path from an event.
// -N cannot start a new server. -L default restricts lookup to the local
// default socket, including when Garden itself was launched under tmux.
const binaries = ['/usr/bin/tmux', '/opt/homebrew/bin/tmux', '/usr/local/bin/tmux']
const run = promisify(execFile)
async function tmux(args) {
  if (process.platform === 'win32') throw new Error('No local tmux')
  for (const binary of binaries) {
    try {
      const { stdout } = await run(binary, ['-N', '-L', 'default', ...args], {
        shell: false,
        cwd: '/',
        timeout: 800,
        maxBuffer: 64 * 1024,
        env: { PATH: '/usr/bin:/bin', LC_ALL: 'C', TERM: 'xterm' },
      })
      return stdout
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  throw new Error('No local tmux')
}

// These are numeric tmux fields only. Do not request titles, names, working
// directories, content, command lines, or agent identifiers.
const format =
  '#{pid} #{pane_id} #{pane_pid} #{window_id} #{start_time} #{pane_dead} #{session_attached} #{window_linked}'
const row = /^([1-9]\d{0,9}) (%\d{1,10}) ([1-9]\d{0,9}) (@\d{1,10}) (\d{1,11}) 0 1 0$/

// Events arrive oldest first. A later parent event without a binding revokes
// its old one. Only the most recent owner of a pane can select it.
let cache,
  cachedAt = 0
async function windows(args) {
  const list = args[0] === 'List'
  if (list && cache && Date.now() - cachedAt < 12000) return cache
  const path = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const file = fileURLToPath(new URL('./window.ps1', import.meta.url))
  const result = await run(path, ['-NoProfile', '-NonInteractive', '-File', file, ...args], {
    windowsHide: true,
    shell: false,
    timeout: 4000,
    maxBuffer: 65536,
    cwd: process.env.SystemRoot,
  })
  if (list) {
    cache = result.stdout
    cachedAt = Date.now()
  }
  return result.stdout
}
const native = process.platform === 'win32' ? windows : tmux

async function available(events, call, requested, desktop) {
  const latest = new Map(),
    owner = new Map()
  for (const event of events) {
    if (event.agent || !isOpaque(event.session)) continue
    latest.set(event.session, event)
    if (isOpaque(event.returnTarget)) owner.set(event.returnTarget, event)
  }
  const candidates = new Map()
  for (const [token, event] of owner) {
    if (latest.get(event.session) !== event || (requested && requested !== event.session)) continue
    if (event.type !== 'end' && !!event.windowReturn === desktop) candidates.set(token, event)
  }
  const targets = new Map()
  if (!candidates.size) return targets
  if (desktop) {
    for (const key of (await call(['List'])).split(/\r?\n/)) {
      if (!windowKey.test(key)) continue
      const event = candidates.get(windowFingerprint(key))
      if (event) targets.set(event.session, { key })
    }
    return targets
  }
  const lines = await call(['list-panes', '-a', '-F', format])
  for (const line of lines.split('\n')) {
    const match = row.exec(line)
    if (!match) continue
    const [, server, pane, processId, window, started] = match
    const event = candidates.get(fingerprint(server, pane, processId))
    if (event && Number(started) * 1000 <= event.at) targets.set(event.session, { pane, window })
  }
  return targets
}

export async function returnSessions(events, call = native, desktop = call === windows) {
  try {
    return [...(await available(events, call, undefined, desktop)).keys()]
  } catch {
    return []
  }
}

export async function selectSession(events, session, call = native, desktop = call === windows) {
  if (!isOpaque(session)) return false
  try {
    // Always look up the live pane again on click. The only variable argv
    // values here are numeric identifiers in the fresh native response.
    const target = (await available(events, call, session, desktop)).get(session)
    if (!target) return false
    if (desktop) return (await call(['Select', target.key])).trim() === 'selected'
    await call(['select-pane', '-Z', '-t', target.pane, ';', 'select-window', '-t', target.window])
    return true
  } catch {
    return false
  }
}
