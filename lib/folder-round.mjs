import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { same } from '../observer/hook-file.mjs'
import { inspectCheckout } from './changes.mjs'
import { gitReader } from './git.mjs'

const budget = 12_000

// Add the folders a person agreed to share for one purpose. A folder that is
// already one of this project's worktrees is read once, as that worktree.
export function withFolders(connections, workspaces, kind) {
  if (!workspaces) return connections
  return {
    ...connections,
    async sources() {
      const [own, added] = await Promise.all([connections.sources(), workspaces.granted(kind)])
      return [...own, ...added.filter((s) => !s.path || !own.some((o) => o.path && same(o.path, s.path)))]
    },
  }
}

async function branchOf(path) {
  const { stdout } = await gitReader(path, 2000)(['branch', '--show-current'])
  const name = stdout.replace(/\r?\n$/, '')
  return name && name.length <= 160 && !/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(name) ? name : undefined
}

export async function inspectFolder(path) {
  const marker = await lstat(join(path, '.git')).catch(() => undefined)
  if (!marker?.isDirectory() && !marker?.isFile()) return { status: 'plain' }
  const [branch, counts] = [await branchOf(path), await inspectCheckout(path)]
  const { conflicts } = counts
  const changed = Object.values(counts).reduce((sum, n) => sum + n, 0)
  return { status: 'ready', ...(branch && { branch }), changed, conflicts }
}

// One look around the office's folders: a branch name and how many paths have
// changed. No filename, diff, commit or path leaves this function.
export async function folderRound(sources, body, signal, inspect = inspectFolder) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length)
    throw new RangeError('Expected a folder round.')
  const items = await sources()
  const rows = items.map(({ row }) => ({
    tree: row && !row.current ? row.id : null,
    status: 'unavailable',
  }))
  const stop = Date.now() + budget
  let next = 0
  async function walk() {
    while (next < items.length && !signal?.aborted && Date.now() < stop) {
      const i = next++
      const { path, row } = items[i]
      if (!path || row?.missing) {
        rows[i].status = 'missing'
        continue
      }
      // An interrupted or partial status is never reported as clean.
      const result = await inspect(path).catch(() => undefined)
      if (result) Object.assign(rows[i], result)
    }
  }
  await Promise.all([walk(), walk(), walk()])
  if (signal?.aborted) throw new RangeError('Round cancelled.')
  // A folder can be unlinked or taken back while Git is reading.
  const after = await sources()
  return {
    rows: rows.filter((_, i) =>
      after.some((s) => s.path === items[i].path && (s.row?.id ?? null) === (items[i].row?.id ?? null)),
    ),
    at: Date.now(),
  }
}
