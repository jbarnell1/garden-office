import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHmac, randomBytes } from 'node:crypto'
import { digest, fromDisk, isOpaque } from './events.mjs'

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
  '#{pid} #{pane_id} #{pane_pid} #{window_id} #{start_time} #{session_id} #{pane_dead} #{session_attached} #{window_linked}'
const row =
  /^([1-9]\d{0,9}) (%\d{1,10}) ([1-9]\d{0,9}) (@\d{1,10}) ([1-9]\d{0,10}) (\$\d{1,10}) ([01] \d+ [01])$/

let cache,
  cachedAt = 0
async function windows(args, fresh) {
  const list = args[0] === 'List'
  if (list && !fresh && cache && Date.now() - cachedAt < 12000) return cache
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

// A Windows terminal may outlive its CLI. Require a recent signal there.
// In tmux we can also match the live first process of the dedicated pane.
const windowLease = 5 * 60 * 1000

function candidates(events, now, desktop) {
  const latest = new Map()
  const lastClaim = new Map()
  for (const event of events) {
    if (!fromDisk(event) || event.at > now) return new Map()
    if (event.agent || event.type === 'model') continue
    const { session, type, returnTarget: token } = event
    const prior = latest.get(session)
    if (prior && prior.event.at > event.at) return new Map()
    // A delayed Stop, tool result or duplicated end cannot reopen a closed
    // conversation or steal a window that has since changed hands.
    if (prior?.event.type === 'end' && (type !== 'start' || event.at <= prior.event.at)) continue
    const same =
      prior &&
      type !== 'start' &&
      prior.event.returnTarget === token &&
      prior.event.worktree === event.worktree &&
      prior.event.branchChanged === event.branchChanged &&
      prior.event.returnUncertain === event.returnUncertain &&
      (!desktop || event.at - prior.event.at <= windowLease)
    const claim = { event, launch: same ? prior.launch : event.id }
    latest.set(session, claim)
    if (type !== 'end' && isOpaque(token)) lastClaim.set(token, claim)
  }
  const owners = new Map()
  for (const claim of latest.values()) {
    const event = claim.event
    const token = event.returnTarget
    if (
      !isOpaque(token) ||
      event.type === 'end' ||
      event.branchChanged ||
      (event.windowReturn ?? false) !== desktop ||
      (desktop && now - event.at > windowLease)
    )
      continue
    // Competing owners are ambiguous. Never fall back to a previous owner
    // just because the last owner closed or dropped its binding.
    owners.set(token, owners.has(token) ? null : claim)
  }
  for (const [token, owner] of owners) {
    if (!owner || owner !== lastClaim.get(token) || owner.event.returnUncertain) owners.delete(token)
  }
  return owners
}

// Resolve only numeric local metadata. A partial response or duplicate
// destination cannot be used as proof that the terminal is still there.
async function resolveTargets(owners, call, desktop, fresh = false) {
  const targets = new Map()
  if (!owners.size) return targets
  const output = await call(desktop ? ['List'] : ['list-panes', '-a', '-F', format], fresh)
  const seen = new Set()
  for (const line of output.split(/\r?\n/)) {
    if (!line) continue
    let token, target, started
    if (desktop) {
      if (!windowKey.test(line)) return new Map()
      token = windowFingerprint(line)
      // PowerShell supplies .NET ticks since 0001-01-01 UTC.
      started = Number(BigInt(line.split(':')[1]) / 10000n) - 11644473600000
      target = { key: line }
    } else {
      const match = row.exec(line)
      if (!match) return new Map()
      const [, server, pane, processId, window, start, session, flags] = match
      token = fingerprint(server, pane, processId)
      started = Number(start) * 1000
      if (flags === '0 1 0') target = { pane, window: session + ':' + window, start }
    }
    const owner = owners.get(token)
    if (!owner) continue
    if (seen.has(token) || !target || started <= 0 || started > owner.event.at) targets.delete(token)
    else targets.set(token, target)
    seen.add(token)
  }
  return targets
}

// Local to one viewer. A rendered button is valid only for its original
// launch, checkout, native destination and process, even across polls.
export function terminalReturns(read, { call = native, desktop = call === windows, clock = Date.now } = {}) {
  const key = randomBytes(32)
  const claims = async () => candidates(await read(), clock(), desktop)
  function grantFor({ launch, event }, target) {
    const proof = [launch, event.session, event.host, event.worktree, event.returnTarget, target]
    return createHmac('sha256', key).update(JSON.stringify(proof)).digest('hex').slice(0, 24)
  }
  async function list() {
    const grants = {}
    try {
      const owners = await claims()
      for (const [token, target] of await resolveTargets(owners, call, desktop)) {
        const claim = owners.get(token)
        grants[claim.event.session] = grantFor(claim, target)
      }
    } catch {
      return { sessions: [] }
    }
    const sessions = Object.keys(grants)
    return sessions.length ? { sessions, grants } : { sessions }
  }
  async function select(session, grant) {
    if (!isOpaque(session) || !isOpaque(grant)) return false
    try {
      const owners = await claims()
      const claim = [...owners.values()].find(({ event }) => event.session === session)
      if (!claim) return false
      const token = claim.event.returnTarget
      const target = (await resolveTargets(owners, call, desktop, true)).get(token)
      if (!target || grantFor(claim, target) !== grant) return false
      // A terminal lookup can take seconds. Catch a concurrent end, checkout
      // change or revocation before issuing the native focus request.
      const verified = (await claims()).get(token)
      if (!verified || grantFor(verified, target) !== grant) return false
      if (desktop) return (await call(['Select', target.key])).trim() === 'selected'
      const { pane, window } = target
      await call(['select-pane', '-Z', '-t', window + '.' + pane, ';', 'select-window', '-t', window])
      return true
    } catch {
      return false
    }
  }
  return { list, select }
}
