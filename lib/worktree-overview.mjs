import { createHash } from 'node:crypto'
import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { writerSnapshot } from './writer-checkout.mjs'
import { inspectCheckout } from './changes.mjs'
import { gitReader } from './git.mjs'
import { checkoutVerifier } from './worktrees.mjs'
import { isOpaque } from '../observer/events.mjs'

const maxTracked = 100_000
const budget = 20_000
const id = (source) => source.row?.id ?? null
const missing = (source) => !source.path || !!source.row?.missing

async function fetchRecord(gitDir) {
  const file = await lstat(join(gitDir, 'FETCH_HEAD')).catch(() => undefined)
  if (file?.isFile() && file.nlink === 1 && file.size && file.mtimeMs > 0 && file.mtimeMs <= Date.now())
    return Math.floor(file.mtimeMs)
}

// Use only the checked-out branch's local remote-tracking ref. Never read
// FETCH_HEAD contents, supply a ref argument from a caller, or run fetch.
async function trackingCounts(source, verify) {
  const before = await verify(source.path)
  if (
    !before ||
    (source.marker && source.marker !== before.marker) ||
    (source.gitDir && source.gitDir !== before.gitDir)
  )
    return
  const git = gitReader(source.path, 2000)
  async function tips() {
    const { stdout, stderr } = await git([
      'rev-parse',
      '--is-shallow-repository',
      'HEAD',
      '@{upstream}',
      '--symbolic-full-name',
      '@{upstream}',
    ])
    const fields = stdout.trimEnd().split(/\r?\n/)
    if (
      stderr ||
      fields.length !== 4 ||
      fields[0] !== 'false' ||
      !fields.slice(1, 3).every((tip) => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(tip)) ||
      !fields[3].startsWith('refs/remotes/')
    )
      return
    return stdout
  }
  const first = await tips()
  if (!first) return
  const fetchedAt = await fetchRecord(before.gitDir)
  const { stdout, stderr } = await git(['rev-list', '--count', 'HEAD..@{upstream}', '--'])
  if (stderr || !/^\d+\r?\n?$/.test(stdout) || !Number.isSafeInteger(Number(stdout))) return
  if (first !== (await tips())) return
  const after = await verify(source.path)
  if (
    after?.marker !== before.marker ||
    after.since !== before.since ||
    after.gitDir !== before.gitDir ||
    fetchedAt !== (await fetchRecord(after.gitDir))
  )
    return
  return { behind: Number(stdout), ...(fetchedAt && { fetchedAt }) }
}

function compare(rows, paths) {
  // One row's shared count includes a path once, even when three or more
  // checkouts changed it. Pair counts still include it for every pair.
  const owners = new Map()
  const pairs = rows.map(() => new Map())
  for (const [i, row] of rows.entries()) {
    if (row.status !== 'ready') continue
    for (const key of paths[i]) {
      let group = owners.get(key)
      if (!group) owners.set(key, (group = []))
      if (group.length === 1) rows[group[0]].shared++
      if (group.length) row.shared++
      for (const j of group) {
        const n = (pairs[i].get(j) || 0) + 1
        pairs[i].set(j, n)
        pairs[j].set(i, n)
      }
      group.push(i)
    }
  }
  for (const [i, row] of rows.entries()) {
    if (row.status === 'ready')
      row.matches = Array.from(pairs[i], ([j, count]) => ({ tree: rows[j].tree, count }))
  }
}

// Only the server's previously selected sources are eligible. The page
// cannot submit paths, branch names, extra checkout IDs or Git arguments.
export async function readWorktreeOverview(connections, body, signal, inspect = inspectCheckout) {
  const planning = body?.planning === true && Object.hasOwn(body, 'planning')
  const tracking = body?.tracking === true && Object.hasOwn(body, 'tracking')
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== (tracking || planning ? 1 : 0)
  )
    throw new RangeError('Expected a worktree overview request.')
  const verify = tracking && checkoutVerifier()
  const cancelled = () => {
    if (signal?.aborted) throw new RangeError('Overview cancelled.')
  }
  cancelled()
  const sources = await connections.sources()
  const ids = sources.map(id)
  if (
    !ids.length ||
    ids.length > 50 ||
    new Set(ids).size !== ids.length ||
    (!(ids.length === 1 && ids[0] === null) && !ids.every(isOpaque))
  )
    throw new RangeError('Check connected worktrees.')
  const rows = ids.map((tree) => ({ tree, status: 'unavailable' }))
  const paths = []
  const stop = Date.now() + budget
  let next = 0,
    retained = 0
  async function scan() {
    while (next < rows.length) {
      // Let both running reads settle before the server releases its scan lock.
      if (signal?.aborted) return
      const i = next++
      const source = sources[i]
      if (missing(source)) {
        rows[i].status = 'missing'
        continue
      }
      if (Date.now() >= stop) return
      const names = new Set()
      try {
        if (tracking) {
          const result = await trackingCounts(source, verify)
          if (result) rows[i] = { tree: ids[i], status: 'ready', ...result }
          continue
        }
        const tracked = {
          add(path) {
            if (retained + names.size >= maxTracked) throw Error('Overview capacity')
            // Git status is byte-preserving Latin-1. Keep only short-lived
            // fingerprints so slices cannot retain the full status payload.
            names.add(createHash('sha256').update(path, 'latin1').digest('base64'))
          },
        }
        const result = planning ? await writerSnapshot(connections, ids[i], { tracked }) : undefined
        if (planning && result.status !== 'ready') continue
        const counts = planning ? result.counts : await inspect(source.path, tracked)
        if (retained + names.size > maxTracked) throw Error('Overview capacity')
        retained += names.size
        paths[i] = names
        rows[i] = {
          tree: ids[i],
          status: 'ready',
          counts,
          shared: 0,
          ...(result?.head && { head: result.head, branch: result.branch }),
        }
      } catch {
        // A partial, timed-out or oversized status cannot be treated as clean.
      }
    }
  }
  await Promise.all([scan(), scan()])
  cancelled()
  const after = await connections.sources()
  cancelled()
  if (after.length !== ids.length || after.some((entry, i) => id(entry) !== ids[i]))
    throw new RangeError('Connected worktrees changed.')
  for (const [i, current] of after.entries()) {
    const before = sources[i]
    if (missing(current)) rows[i] = { tree: ids[i], status: 'missing' }
    else if (
      current.path !== before.path ||
      current.since !== before.since ||
      current.gitDir !== before.gitDir ||
      current.marker !== before.marker
    )
      rows[i] = { tree: ids[i], status: 'changed' }
  }
  if (!tracking) compare(rows, paths)
  return { rows, at: Date.now() }
}
