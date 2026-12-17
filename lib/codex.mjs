import { isAbsolute, resolve } from 'node:path'
import { inspectCodex } from './codex-client.mjs'
import { digest, isModel, sessionKey } from '../observer/events.mjs'
import { decodeCommand, generated } from '../observer/handlers.mjs'
import { nodePath } from '../observer/node-path.mjs'
import { pinId, pinState, snapshot as captureSnapshot } from '../observer/pinned.mjs'
import { projectKey, scopeKeys } from '../observer/project.mjs'
import { threadId, destination, chatKey } from '../public/codex-link.js'

export const canonical = (path) => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path))
const checkedPath = (path) => typeof path === 'string' && isAbsolute(path) && canonical(path)

// A single Codex account can have other product buckets. Never substitute a
// similarly shaped bucket or attribute these percentages to a single turn.
export function codexUsage(data, now) {
  const bucket = data?.rateLimitsByLimitId?.codex ?? data?.rateLimits
  if (bucket?.limitId !== 'codex') return
  for (const window of [bucket.primary, bucket.secondary]) {
    if (!window) continue
    const { usedPercent: used, windowDurationMins: mins, resetsAt } = window
    if (!Number.isFinite(used) || used < 0 || used > 100) continue
    if (!Number.isSafeInteger(mins) || mins <= 0 || mins > 60 * 24 * 31) continue
    const reset = resetsAt == null ? undefined : resetsAt * 1000
    if (
      reset !== undefined &&
      (!Number.isSafeInteger(resetsAt) || reset <= now || reset > now + mins * 60000 + 60000)
    )
      continue
    return { used, windowMinutes: mins, at: now, ...(reset && { resetsAt: reset }) }
  }
}

export function threadDirectory(threads, roots, now) {
  const entries = new Map()
  const conflicts = new Set()
  for (const t of threads) {
    if (!t || t.ephemeral || !['cli', 'vscode'].includes(t.source)) continue
    if (!threadId(t.id)) continue
    const id = t.sessionId ?? t.id
    if (!threadId(id)) continue
    const at = t.updatedAt * 1000
    if (!Number.isSafeInteger(t.updatedAt) || at > now || at < now - 7 * 86400000) continue
    const root = roots.get(checkedPath(t.cwd))
    if (!root) continue
    const session = sessionKey(root.project, 'codex', id)
    if (entries.has(session) && entries.get(session).thread !== t.id) conflicts.add(session)
    const item = {
      session,
      ...(id !== t.id && { target: digest('chat', session, t.id) }),
      at,
      ...(isModel(t.model) && { model: t.model }),
      ...(root.row && { worktree: root.row.id, worktreeLabel: root.row.label }),
    }
    entries.set(session, { thread: t.id, item })
  }
  for (const key of conflicts) entries.delete(key)
  return entries
}

async function currentPin() {
  const bundle = await captureSnapshot()
  if ((await pinState(bundle.hash, bundle)) === 'current') return bundle.path
}

async function hookStatus(listing, { path: root, row }, project, getPin) {
  if (!Array.isArray(listing)) return
  const entries = listing.filter((entry) => checkedPath(entry?.cwd) === canonical(root))
  if (entries.length !== 1 || !Array.isArray(entries[0].hooks)) return
  const [entry] = entries
  const node = nodePath()
  const config = generated('codex', project, { node })
  const expected = Object.entries(config.hooks)
  // A user command can cover several selected checkouts. Verify the pinned
  // bytes once per refresh and reconstruct its full literal shell command.
  // Never follow arbitrary paths in the host listing or open user settings.
  const pinned = new Set()
  for (const hook of entry.hooks) {
    if (pinned.has(hook?.command)) continue
    const cmd = decodeCommand('codex', hook)
    if (!cmd || cmd.node !== node || !pinId(cmd.path)) continue
    if (cmd.scope !== project && !scopeKeys(cmd.scope)?.includes(project)) continue
    const path = await getPin()
    if (!path || cmd.path !== path) continue
    const known = generated('codex', cmd.scope, { node, path }).hooks.SessionStart[0].hooks[0]
    if (hook.command === known.command) pinned.add(hook.command)
  }
  // Only names from our own configuration may leave this comparison.
  // A host can also list unrelated hooks with arbitrary names and paths.
  const checks = expected.map(([name, groups]) => {
    const event = name[0].toLowerCase() + name.slice(1)
    const matches = entry.hooks.filter(
      (h) =>
        h?.eventName === event &&
        h.async === true &&
        h.timeoutSec === 3 &&
        (h.command === groups[0].hooks[0].command || pinned.has(h.command)),
    )
    let state = 'found'
    if (!matches.length) state = 'unmatched'
    else if (matches.every((h) => h.enabled === false)) state = 'disabled'
    else if (matches.some((h) => h.enabled === true && h.trustStatus === 'untrusted')) state = 'pending'
    return { name, state, repeated: matches.length > 1 }
  })
  const count = (state) => checks.filter((item) => item.state === state).length
  return {
    found: checks.length - count('unmatched'),
    pending: count('pending'),
    disabled: count('disabled'),
    repeated: checks.filter((item) => item.repeated).length,
    expected: checks.length,
    checks,
    ...(row && { worktree: row.id }),
  }
}

export function codexReader({ binary, limits = false, inspect = inspectCodex }, connections) {
  if (typeof binary !== 'string' || !isAbsolute(binary))
    throw new RangeError('Give --codex the absolute path to a native Codex executable.')
  const current = async () => (await connections.sources()).filter((s) => s.path)
  const scopeOf = (sources) => JSON.stringify(sources.map((s) => [s.path, s.row?.id]))
  let cache,
    pending,
    closed = false,
    revision = 0
  async function read(sources, scope, generation, signal) {
    const at = Date.now()
    try {
      const report = await inspect(
        binary,
        sources.map((s) => s.path),
        limits,
        signal,
      )
      if (signal.aborted) return
      const roots = new Map(
        await Promise.all(
          sources.map(async (s) => [canonical(s.path), { project: await projectKey(s.path), row: s.row }]),
        ),
      )
      const now = Date.now()
      const entries = threadDirectory(report.threads, roots, now)
      const threads = Array.from(entries.values(), (x) => x.item).sort((a, b) => b.at - a.at)
      // A standalone desktop launch may lack an npm Node path for the
      // hook comparison. Keep the independently verified chats available.
      // Report only expected event checks per checkout. Never return commands,
      // settings files, unrelated registrations or host-provided locations.
      let pinned
      const getPin = () => (pinned ??= currentPin().catch(() => undefined))
      const [hooks, ...linked] = await Promise.all(
        sources.map((source) =>
          hookStatus(report.hooks, source, roots.get(canonical(source.path)).project, getPin).catch(
            () => undefined,
          ),
        ),
      )
      const linkedHooks = linked.filter(Boolean)
      const usage = limits ? codexUsage(report.limits, now) : undefined
      if (scope !== scopeOf(await current()) || generation !== revision) return
      cache = {
        scope,
        at,
        targets: new Map(Array.from(entries.values(), ({ item, thread }) => [chatKey(item), thread])),
        view: { threads, hooks, ...(linkedHooks.length && { linkedHooks }), usage, at: now },
      }
    } catch {
      if (generation === revision) cache = { scope, at, view: { unavailable: true } }
    }
  }
  function reset() {
    ++revision
    pending?.controller.abort()
    cache = pending = undefined
  }
  function close() {
    closed = true
    reset()
  }
  function update(sources, scope) {
    if (closed) return
    if (pending?.scope !== scope) {
      pending?.controller.abort()
      const controller = new AbortController()
      const task = read(sources, scope, ++revision, controller.signal).finally(() => {
        if (pending?.task === task) pending = undefined
      })
      pending = { scope, task, controller }
    }
    return pending.task
  }
  // No Git or host subprocess on the hot animation path. Hook polling never
  // waits for Codex startup, sign-in or a failed optional limits request.
  async function snapshot(refresh = false) {
    const sources = await current()
    if (closed) return { unavailable: true }
    const scope = scopeOf(sources)
    const age = cache?.scope === scope ? Date.now() - cache.at : Infinity
    if (age >= (refresh ? 10000 : 240000)) {
      const task = update(sources, scope)
      if (refresh) await task
    }
    return cache?.scope === scope && Date.now() - cache.at < 300000 ? cache.view : { loading: true }
  }
  async function link(session) {
    if (closed) return
    const sources = await current()
    const scope = scopeOf(sources)
    if (cache?.scope !== scope || !cache.targets?.has(session)) return
    const expected = cache.targets.get(session)
    // Recheck the directory and checkout selection. Never take a URL, raw
    // thread ID, working directory or executable from a browser request.
    await update(sources, scope)
    if (
      scope === scopeOf(await current()) &&
      cache?.scope === scope &&
      cache.targets?.get(session) === expected
    )
      return destination(expected)
  }
  return { snapshot, link, reset, close }
}
