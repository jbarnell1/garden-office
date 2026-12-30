import { readEvents } from '../observer/index.mjs'
import { digest, isOpaque } from '../observer/events.mjs'
import { observe } from '../public/core.js'
import { checkoutMarker, selectedWorktrees } from '../lib/worktrees.mjs'
import { lstat, realpath } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'

// Manual, one-shot observation of an already visited checkout. Do not start a
// reader, run Git, request return targets, or prune another project's log.
export async function readOfficeCounts(path, retained) {
  const events = await readEvents(path, { prune: false })
  const at = Date.now()
  const workers = observe(events, at)
  const overlaps = []
  let working = 0,
    waiting = 0
  for (const person of workers) {
    if (['stale', 'end', 'idle', 'error'].includes(person.type)) continue
    const pending = person.type === 'waiting'
    if (pending) waiting++
    else working++
    if (retained?.has(person.id)) overlaps.push([person.id, pending ? 'waiting' : 'working'])
  }
  return { at, working, waiting, ...(overlaps.length && { overlaps }) }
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

// Reuse the campus's live verification of *selected* worktrees. Intake
// cannot turn an old picker result or an unchecked sibling into a source.
export async function intakeTrees(entry) {
  const { links, incomplete } = await allowed(entry)
  const rows = await batches(links, async (tree) => (await matches(tree)) ? tree : undefined)
  return { trees: rows.filter(Boolean), incomplete: incomplete || rows.includes(undefined) }
}

// A retained desk belongs to its home office even if another office owns
// the hook count for a shared checkout. Only reconcile a desk once both
// the physical folder and selected checkout scope have been verified.
function deskSnapshot(entries, desks, read) {
  const retained = new Set(entries.slice(1).flatMap(({ folder }) => desks(folder).map((d) => d.session)))
  const owned = new Set()
  const duplicates = []
  async function observePath(path) {
    try {
      return await read(path, retained)
    } catch {
      // An unreadable hook log needn't hide a verified provider request.
      return { working: 0, waiting: 0, incomplete: true }
    }
  }
  function include(folder, linked, counts, overlaps) {
    for (const { session, tree, attention, working } of desks(folder)) {
      if (!isOpaque(session) || !retained.has(session) || owned.has(session)) continue
      if (tree !== null && !linked.has(tree)) {
        counts.incomplete = true
        continue
      }
      owned.add(session)
      if (attention === 'approval' || attention === 'question') {
        counts.waiting++
        const field = attention === 'approval' ? 'approvals' : 'questions'
        counts[field] = (counts[field] ?? 0) + 1
      } else if (working) counts.working++
    }
    for (const [session, field] of overlaps) duplicates.push({ counts, session, field })
  }
  function reconcile() {
    for (const { counts, session, field } of duplicates) if (owned.has(session)) counts[field]--
  }
  return { observePath, include, reconcile }
}

export async function checkOffices(entries, read, current, sameRoot, desks = () => []) {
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
  const snapshot = deskSnapshot(entries, desks, read)
  const rows = []
  for (const entry of entries.slice(1)) {
    if (!fresh()) return []
    const { key, folder } = entry
    let counts
    try {
      if (!(await sameRoot(folder))) throw Error()
      let shared = 0
      const linked = new Set()
      const overlaps = []
      let incomplete = false
      let working = 0,
        waiting = 0
      const add = (result) => {
        working += result.working
        waiting += result.waiting
        incomplete ||= result.incomplete
        if (result.overlaps) overlaps.push(...result.overlaps)
      }
      if (here.has(keyOf(folder.root))) shared++
      else if (fresh()) add(await snapshot.observePath(folder.root))
      if (!fresh()) return []
      const scope = await allowed(entry)
      incomplete ||= scope.incomplete
      const readings = await batches(scope.links, async (tree) => {
        if (!fresh() || !(await matches(tree))) return
        const path = keyOf(tree.path)
        if (claimed.has(path)) return { shared: true }
        if (!fresh()) return
        const result = await snapshot.observePath(tree.path)
        if (await matches(tree)) return result
      })
      const after = scope.links.length ? await allowed(entry) : scope
      incomplete ||= after.incomplete
      if (!(await sameRoot(folder))) throw Error()
      for (const [index, result] of readings.entries()) {
        if (!result || !after.links.includes(scope.links[index])) {
          incomplete = true
          continue
        }
        linked.add(scope.links[index].id)
        if (result.shared) shared++
        else {
          claimed.add(keyOf(scope.links[index].path))
          add(result)
        }
      }
      counts = { at, working, waiting, ...(incomplete && { incomplete: true }), ...(shared && { shared }) }
      snapshot.include(folder, linked, counts, overlaps)
    } catch {
      // No paths or OS error details leave this process.
    }
    rows.push({ key, counts })
  }
  snapshot.reconcile()
  return fresh() ? rows : []
}
