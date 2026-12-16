import { createHash } from 'node:crypto'
import { inspectCheckout } from './changes.mjs'
import { isOpaque } from '../observer/events.mjs'

const maxTracked = 100_000
const budget = 20_000
const id = (source) => source.row?.id ?? null
const missing = (source) => !source.path || !!source.row?.missing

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
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length)
    throw new RangeError('Expected an empty overview request.')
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
        const counts = await inspect(source.path, {
          add(path) {
            if (retained + names.size >= maxTracked) throw Error('Overview capacity')
            // Git status is byte-preserving Latin-1. Keep only short-lived
            // fingerprints so slices cannot retain the full status payload.
            names.add(createHash('sha256').update(path, 'latin1').digest('base64'))
          },
        })
        if (retained + names.size > maxTracked) throw Error('Overview capacity')
        retained += names.size
        paths[i] = names
        rows[i] = { tree: ids[i], status: 'ready', counts, shared: 0 }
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
    else if (current.path !== before.path || current.since !== before.since)
      rows[i] = { tree: ids[i], status: 'changed' }
  }
  compare(rows, paths)
  return { rows, at: Date.now() }
}
