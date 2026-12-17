import { randomBytes } from 'node:crypto'
import { lstat, realpath } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { digest, isOpaque, sessionKey } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { folderStamp } from './claude.mjs'
import { checkoutMarker, checkoutVerifier } from './worktrees.mjs'
import { backgroundId, findClaude, identify, listBackground, tail } from './drive-cli.mjs'
import { sameWorkspace } from './drive-folder.mjs'

const ok = { status: 'ok' }
const unavailable = { status: 'unavailable' }
const changed = { status: 'changed' }
const busy = { status: 'busy' }

const fields = {
  enable: ['enabled'],
  status: [],
  connect: ['session', 'tree'],
  release: ['session'],
  answer: ['session'],
  start: ['tree', 'name', 'text', 'worktree', 'confirm'],
  send: ['session', 'text', 'confirm'],
  stop: ['session', 'confirm'],
}

function valid(body) {
  if (!body || typeof body.action !== 'string' || !Object.hasOwn(fields, body.action)) return false
  const allowed = fields[body.action]
  if (Object.keys(body).some((key) => key !== 'action' && !allowed.includes(key))) return false
  if ('confirm' in body && !isOpaque(body.confirm)) return false
  if (allowed.includes('session') && !isOpaque(body.session)) return false
  if (body.action === 'connect') return body.tree === null || isOpaque(body.tree)
  if (body.action === 'enable') return typeof body.enabled === 'boolean'
  if (body.action === 'start') {
    if (body.tree !== null && !isOpaque(body.tree)) return false
    if ('worktree' in body && typeof body.worktree !== 'boolean') return false
    if (
      'name' in body &&
      (typeof body.name !== 'string' ||
        body.name.length > 32 ||
        !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(body.name))
    )
      return false
  }
  if (!allowed.includes('text')) return true
  const { text } = body
  return (
    typeof text === 'string' &&
    text.length <= 2000 &&
    text.trim().length > 0 &&
    !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(text) &&
    !/^\s*[!/]/.test(text) &&
    !/^--(?:allow-)?dangerously-skip-permissions\b/.test(text.trimStart())
  )
}

function argumentsFor(body, owner) {
  if (body.action === 'stop') return ['stop', owner.id]
  const args = ['--bg']
  if (body.action === 'send') args.push('--resume', owner.uuid)
  if (body.worktree) args.push('--worktree')
  if (body.name) args.push('--name', body.name)
  return [...args, '--', body.text]
}

const attach = (id) => 'claude attach ' + id
function entry(owner, type, queued = owner.queue.length) {
  const { session, tree, name, id } = owner
  const isolated = Boolean(owner.worktree || owner.isolation)
  return {
    session,
    tree,
    ...(owner.external && { external: true }),
    ...(name && { name }),
    isolated,
    type,
    queued,
    attach: attach(id),
  }
}

// A drive belongs to one explicit local server lifetime. The browser can
// reference an owned worker, never supply a host UUID, cwd or executable.
export function createDrive(
  connections,
  { discover = findClaude, pollMs = 1500, maxWaitMs = 120000, verify = checkoutVerifier() } = {},
) {
  const owned = new Map()
  const previews = new Map()
  let lifetime,
    verified,
    invites = false,
    launching = false,
    closed = false

  async function state(owner, rows) {
    const row = identify(rows, owner.id)
    if (
      row?.uuid !== owner.uuid ||
      row.startedAt !== owner.startedAt ||
      !(await sameWorkspace(owner, row.cwd, verify))
    )
      return 'unavailable'
    return row.type
  }

  function disable() {
    lifetime?.abort()
    invites = false
    lifetime = undefined
    owned.clear()
    previews.clear()
    verified = undefined
  }

  async function resolveTarget(tree) {
    const sources = await connections.sources()
    const source = sources.find((s) => (s.row?.id ?? null) === tree)
    if (!source?.path || source.row?.missing) return
    const path = await realpath(source.path)
    if (relative(path, source.path)) return
    const marker = await lstat(join(path, '.git'), { bigint: true }).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (marker && !marker.isFile() && !marker.isDirectory()) return
    const cli = await discover(sources.map((s) => s.path).filter(Boolean))
    const stamp = digest(await folderStamp(path), marker && checkoutMarker(marker), cli?.stamp)
    return { path, cli, stamp, git: !!marker }
  }

  async function check(target, tree, signal) {
    signal.throwIfAborted()
    const current = await resolveTarget(tree)
    signal.throwIfAborted()
    return current?.stamp === target.stamp
  }

  async function* readBack(target, tree, signal) {
    for (let i = 0; i < 4; i++) {
      if (i) await wait(400, undefined, { signal })
      if (!(await check(target, tree, signal))) return
      yield await listBackground(target.cli, target.path, signal)
    }
  }

  async function snapshot(signal) {
    const sessions = []
    const groups = new Map()
    for (const owner of owned.values()) {
      if (!groups.has(owner.tree)) groups.set(owner.tree, [])
      groups.get(owner.tree).push(owner)
    }
    for (const [tree, owners] of groups) {
      let rows, target
      try {
        target = await resolveTarget(tree)
        if (target?.cli && owners.some((o) => o.stamp === target.stamp)) {
          const read = await listBackground(target.cli, target.path, signal)
          if (await check(target, tree, signal)) rows = read
        }
      } catch {
        // An unavailable checkout never sends the query to another folder.
      }
      for (const owner of owners) {
        const type = rows && target.stamp === owner.stamp ? await state(owner, rows) : 'unavailable'
        sessions.push(entry(owner, type))
      }
    }
    signal.throwIfAborted()
    return { ...ok, enabled: invites, sessions }
  }

  // Resolve the opaque desk against Claude's current listing. A hook alone
  // never grants control, and connecting cannot enable new launches.
  async function connect({ tree, session }, signal) {
    const target = await resolveTarget(tree)
    if (!target) return changed
    if (!target.cli) return { status: 'missing' }
    const project = await projectKey(target.path)
    const rows = await listBackground(target.cli, target.path, signal)
    if (!(await check(target, tree, signal))) return changed
    const matches = rows.filter((r) => sessionKey(project, 'claude', r?.sessionId) === session)
    if (matches.length > 1) return changed
    const [match] = matches
    if (!match || match.kind === 'interactive') return { status: 'resume' }
    if (typeof match.id !== 'string' || !/^[a-f0-9]{8}$/.test(match.id)) return changed
    const row = identify(rows, match.id)
    if (!row || relative(target.path, row.cwd)) return changed
    if (row.type === 'end') return { status: 'resume' }
    if (owned.has(session)) return changed
    if (owned.size >= 24) return busy
    owned.set(session, {
      session,
      tree,
      id: row.id,
      uuid: row.uuid,
      startedAt: row.startedAt,
      path: target.path,
      stamp: target.stamp,
      began: row.startedAt,
      external: true,
      generation: randomBytes(12).toString('hex'),
      queue: [],
    })
    return snapshot(signal)
  }

  function release(session, signal) {
    const owner = owned.get(session)
    if (!owner?.external) return changed
    if (owner.dispatching || owner.stopping) return busy
    owner.queue.forEach((job) => job.abort())
    owned.delete(session)
    return snapshot(signal)
  }

  // A background submission is never retried. Wait only for its new row to
  // appear, and never claim a previous, copied, nested or ambiguous session.
  async function dispatch(target, tree, args, signal, { before, name, worktree, owner }) {
    const { cli, path, stamp } = target
    const began = Date.now()
    const id = backgroundId(await cli.run(args, path, signal))
    if (id === 'copy' || (owner && id && owner.id !== id)) return { status: 'copy' }
    const unknown = { status: 'unverified', ...(id && { attach: attach(id) }) }
    if (!id || (!owner && before.some((row) => row?.id === id))) return { status: 'unverified' }
    for await (const rows of readBack(target, tree, signal)) {
      const row = identify(rows, id)
      if (!row) continue
      if (owner) {
        if (row.uuid !== owner.uuid || row.startedAt < owner.startedAt) return unknown
        // The daemon can still report the previous idle turn immediately
        // after --resume. Do not release another message on that stale row.
        if (row.type === 'idle' && row.startedAt === owner.startedAt) continue
        if (!(await sameWorkspace(owner, row.cwd, verify)) || !(await check(target, tree, signal)))
          return unknown
        owner.startedAt = row.startedAt
        return { ...ok, ...entry(owner, row.type, owner.queue.length - 1) }
      }
      if (before.some((item) => item?.sessionId === row.uuid) || row.startedAt < began - 2000) return unknown
      const session = sessionKey(await projectKey(path), 'claude', row.uuid)
      const item = {
        id,
        uuid: row.uuid,
        startedAt: row.startedAt,
        path,
        tree,
        session,
        name,
        stamp,
        queue: [],
        began,
        git: target.git,
        worktree,
      }
      if (
        owned.has(session) ||
        !(await sameWorkspace(item, row.cwd, verify)) ||
        !(await check(target, tree, signal))
      )
        return unknown
      owned.set(session, item)
      return { ...ok, ...entry(item, row.type) }
    }
    return unknown
  }

  // Each entry exists only for the submitting HTTP request. Wait for the
  // preceding submit and a confirmed 'done', never an idle step during work.
  async function enqueue(owner, args, signal) {
    if (owner.stopping || owner.queue.length >= 3) return busy
    const job = new AbortController()
    owner.queue.push(job)
    const active = AbortSignal.any([signal, job.signal])
    const deadline = Date.now() + maxWaitMs
    try {
      do {
        if (owner.queue[0] === job) {
          const target = await resolveTarget(owner.tree)
          if (target?.stamp !== owner.stamp) return changed
          const rows = await listBackground(target.cli, target.path, active)
          const type = await state(owner, rows)
          if (type === 'waiting') return { status: 'blocked' }
          if (type === 'idle') {
            if (!(await check(target, owner.tree, active))) return changed
            // A slow last listing can return idle after the queue expired.
            if (Date.now() >= deadline) return busy
            owner.dispatching = true
            try {
              const result = await dispatch(target, owner.tree, args, active, { owner })
              if (result.status !== 'ok') owner.queue.slice(1).forEach((next) => next.abort())
              return result
            } catch (error) {
              owner.queue.slice(1).forEach((next) => next.abort())
              throw error
            } finally {
              owner.dispatching = false
            }
          }
          if (type !== 'working') return changed
        }
        await wait(pollMs, undefined, { signal: active })
      } while (Date.now() < deadline)
      return busy
    } catch (error) {
      if (active.aborted) return { status: 'cancelled' }
      throw error
    } finally {
      owner.queue.splice(owner.queue.indexOf(job), 1)
    }
  }

  async function stop(owner, args, signal) {
    if (owner.dispatching || owner.stopping) return busy
    // Reserve before any await, so an idle transition during verification
    // cannot release a message the person just chose to cancel.
    owner.stopping = true
    owner.queue.forEach((job) => job.abort())
    try {
      const { tree } = owner
      const target = await resolveTarget(tree)
      if (target?.stamp !== owner.stamp) return changed
      const { cli, path } = target
      const type = await state(owner, await listBackground(cli, path, signal))
      if (type === 'unavailable' || !(await check(target, tree, signal))) return changed
      if (type !== 'end') {
        await cli.run(args, path, signal)
        let stopped = false
        for await (const rows of readBack(target, tree, signal)) {
          const present = rows.some((r) => r?.id === owner.id || r?.sessionId === owner.uuid)
          if (!present || (await state(owner, rows)) === 'end') {
            stopped = true
            break
          }
        }
        if (!stopped) return { status: 'unverified', attach: attach(owner.id) }
      }
      if (!(await check(target, tree, signal))) return changed
      owned.delete(owner.session)
      return { ...ok, ...entry(owner, 'end', 0) }
    } finally {
      owner.stopping = false
    }
  }

  async function operation(body, grant, signal) {
    const { action, session } = body
    const owner = owned.get(session)
    if (action !== 'start' && !owner) return changed
    const tree = owner ? owner.tree : body.tree
    const args = action !== 'answer' && argumentsFor(body, owner)
    const signature = (stamp) => digest(stamp, tree, session, args, owner?.generation)
    if (grant && owner) {
      if (grant.key !== signature(owner.stamp)) return { status: 'expired' }
      return action === 'stop' ? stop(owner, args, signal) : enqueue(owner, args, signal)
    }
    const target = await resolveTarget(tree)
    if (!target || (owner && owner.stamp !== target.stamp)) return changed
    const { path, cli, stamp } = target
    if (!cli) return { status: 'missing' }
    if (body.worktree && !target.git) return { status: 'unsupported' }
    if (action === 'answer') {
      const rows = await listBackground(cli, path, signal)
      const type = await state(owner, rows)
      if (type === 'waiting') return { status: 'blocked' }
      if (type === 'working') return busy
      if (type !== 'idle' || !(await check(target, tree, signal))) return changed
      const { stdout } = await cli.run(['logs', owner.id], undefined, signal)
      const after = await listBackground(cli, path, signal)
      if (
        (await state(owner, after)) !== 'idle' ||
        owned.get(session) !== owner ||
        !(await check(target, tree, signal))
      )
        return changed
      return { ...ok, caption: tail(stdout) }
    }

    const key = signature(stamp)
    if (!grant) {
      if (verified !== cli.stamp) {
        const { stdout } = await cli.run(['--version'], undefined, signal)
        const version = /^2\.(\d+)\.(\d+) \(Claude Code\)$/.exec(stdout.trim())
        if (!version || Number(version[1]) < 1 || (Number(version[1]) === 1 && Number(version[2]) < 346))
          return { status: 'unsupported' }
        signal.throwIfAborted()
        verified = cli.stamp
      }
      signal.throwIfAborted()
      const confirm = randomBytes(12).toString('hex')
      if (previews.size >= 16) previews.delete(previews.keys().next().value)
      previews.set(confirm, { key, expires: Date.now() + 120000 })
      return { status: 'preview', command: JSON.stringify([cli.file, ...args]), confirm }
    }
    if (grant.key !== key) return { status: 'expired' }
    if (action !== 'start') return changed
    if (launching || owned.size >= 24) return busy
    launching = true
    try {
      const before = await listBackground(cli, path, signal)
      if (!(await check(target, tree, signal))) return changed
      return await dispatch(target, tree, args, signal, {
        before,
        name: body.name,
        worktree: body.worktree,
      })
    } finally {
      launching = false
    }
  }

  async function request(body, signal = new AbortController().signal) {
    const grant = previews.get(body?.confirm)
    previews.delete(body?.confirm)
    if (!valid(body)) throw new RangeError('Choose a valid action.')
    if (closed || signal.aborted) return { status: 'cancelled' }
    if (body.action === 'enable') {
      invites = body.enabled
      if (invites) lifetime ??= new AbortController()
      else disable()
    }
    if (body.action === 'connect') lifetime ??= new AbortController()
    if (!lifetime || (body.action === 'start' && !invites))
      return ['status', 'enable'].includes(body.action)
        ? { ...ok, enabled: false, sessions: [] }
        : { status: 'disabled' }
    if (body.confirm && (!grant || grant.expires < Date.now())) return { status: 'expired' }
    const active = AbortSignal.any([signal, lifetime.signal])
    try {
      if (body.action === 'connect') return await connect(body, active)
      if (body.action === 'release') return await release(body.session, active)
      if (body.action === 'status' || body.action === 'enable') return await snapshot(active)
      return await operation(body, grant, active)
    } catch {
      // execFile errors can contain full argv, stdout and stderr.
      return active.aborted ? { status: 'cancelled' } : unavailable
    }
  }

  return {
    request,
    occupied: (tree) => launching || [...owned.values()].some((o) => o.tree === tree),
    clearPreviews: () => previews.clear(),
    close() {
      closed = true
      disable()
    },
  }
}
