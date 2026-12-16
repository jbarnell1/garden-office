import { readEvents } from '../observer/index.mjs'
import { digest } from '../observer/events.mjs'
import { observe } from '../public/core.js'
import { checkoutMarker, selectedWorktrees } from '../lib/worktrees.mjs'
import { lstat, realpath } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'

// Manual, one-shot observation of an already visited checkout. Do not start a
// reader, run Git, request return targets, or prune another project's log.
export async function readOfficeCounts(path) {
  const events = await readEvents(path, { prune: false })
  const at = Date.now()
  const workers = observe(events, at)
  let working = 0,
    waiting = 0
  for (const person of workers) {
    if (person.type === 'waiting') waiting++
    else if (!['stale', 'end', 'idle', 'error'].includes(person.type)) working++
  }
  return { at, working, waiting }
}

const keyOf = (path) => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path))
const unknown = { incomplete: true, links: [] }

// A cold project may have 49 linked checkouts. Keep at most four log
// readers in flight and retain only their counts, never a combined feed.
async function batches(items, inspect) {
  const results = []
  for (let i = 0; i < items.length; i += 4)
    results.push(...(await Promise.all(items.slice(i, i + 4).map(inspect))))
  return results
}

// Recheck only the precise checkout and Git registration directory the
// live viewer already verified. A moved marker or pruned registration
// invalidates the link. Normal commits can change HEAD and directory times.
async function identity({ path, gitDir, marker: expected }) {
  try {
    if (!expected || !isAbsolute(path) || !isAbsolute(gitDir)) return
    if (keyOf(await realpath(path)) !== keyOf(path)) return
    const stats = (file) => lstat(file, { bigint: true })
    const folder = await stats(path)
    const marker = await stats(join(path, '.git'))
    if (
      !folder.isDirectory() ||
      !(marker.isFile() || marker.isDirectory()) ||
      checkoutMarker(marker) !== expected
    )
      return
    if (keyOf(await realpath(gitDir)) !== keyOf(gitDir)) return
    const admin = await stats(gitDir)
    if (!admin.isDirectory() || !(await stats(join(gitDir, 'HEAD'))).isFile()) return
    return [folder.dev, folder.ino, folder.birthtimeNs, admin.dev, admin.ino, admin.birthtimeNs].join('/')
  } catch {
    // Missing directories and unreadable registrations convey no authority.
  }
}

// Called once for a newly selected Local sessions scope. IPC supplies
// opaque IDs only. The native server supplies all paths independently.
export async function rememberCheckouts(folder, ids, loaded) {
  const keys = new Set(ids)
  if (
    !loaded ||
    loaded.length !== ids.length ||
    loaded.length > 50 ||
    !loaded.every((tree) => keys.delete(tree.id)) ||
    !loaded[0]?.path ||
    keyOf(loaded[0].path) !== keyOf(folder.root)
  )
    return unknown
  const marked = await batches(loaded, async (tree) => {
    const token = await identity(tree)
    if (token) return { ...tree, token }
  })
  const [base, ...links] = marked
  if (!base) return unknown
  return { base, links: links.filter(Boolean), incomplete: links.includes(undefined) }
}

async function matches(tree) {
  return tree.token === (await identity(tree))
}

// Consent may have changed since we left. Newly selected paths are
// unknown here and cannot be discovered without reopening that project.
async function allowed(entry) {
  if (!entry.checkouts) return { links: [] }
  const snapshot = await entry.checkouts
  if (!snapshot.base) return unknown
  const ids = new Set(await selectedWorktrees(digest(entry.folder.root)))
  const links = snapshot.links.filter((tree) => ids.has(tree.id))
  if (!links.length || !(await matches(snapshot.base))) return unknown
  return {
    links,
    incomplete: snapshot.incomplete || links.length !== ids.size || links.length !== snapshot.links.length,
  }
}

export async function checkOffices(entries, read, current, sameRoot) {
  if (entries.length < 2) return []
  const at = Date.now()
  const fresh = () => {
    const age = Date.now() - at
    return current() && age >= 0 && age < 60000
  }
  // A checkout visible in several offices contributes exactly once. Give
  // priority to the live view, then each office's root, then recent links.
  const here = new Set([keyOf(entries[0].folder.root)])
  if (entries[0].checkouts && (await sameRoot(entries[0].folder).catch(() => false))) {
    const { links } = await allowed(entries[0])
    await batches(links, async (tree) => {
      if (fresh() && (await matches(tree))) here.add(keyOf(tree.path))
    })
  }
  const claimed = new Set([...here, ...entries.map((entry) => keyOf(entry.folder.root))])
  const rows = []
  for (const entry of entries.slice(1)) {
    if (!fresh()) return []
    const { key, folder } = entry
    let counts
    try {
      if (!(await sameRoot(folder))) throw Error()
      let shared = 0
      let working = 0,
        waiting = 0
      const add = (result) => {
        working += result.working
        waiting += result.waiting
      }
      if (here.has(keyOf(folder.root))) shared++
      else if (fresh()) add(await read(folder.root))
      if (!fresh()) return []
      const scope = await allowed(entry)
      let incomplete = scope.incomplete
      const readings = await batches(scope.links, async (tree) => {
        if (!fresh() || !(await matches(tree))) return
        const path = keyOf(tree.path)
        if (claimed.has(path)) return { shared: true }
        try {
          if (!fresh()) return
          const result = await read(tree.path)
          if (await matches(tree)) return result
        } catch {
          // Retain confirmed counts for unaffected checkouts.
        }
      })
      const after = scope.links.length ? await allowed(entry) : scope
      incomplete ||= after.incomplete
      if (!(await sameRoot(folder))) throw Error()
      for (const [index, result] of readings.entries()) {
        if (!result || !after.links.includes(scope.links[index])) incomplete = true
        else if (result.shared) shared++
        else {
          claimed.add(keyOf(scope.links[index].path))
          add(result)
        }
      }
      counts = { at, working, waiting, ...(incomplete && { incomplete: true }), ...(shared && { shared }) }
    } catch {
      // No paths or OS error details leave this process.
    }
    rows.push({ key, counts })
  }
  return fresh() ? rows : []
}
