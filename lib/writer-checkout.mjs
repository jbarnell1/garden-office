import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { isOpaque } from '../observer/events.mjs'
import { readEvents } from '../observer/index.mjs'
import { observe } from '../public/core.js'
import { inspectTracked, reviewCheckout } from './change-review.mjs'

const branchRef = /^refs\/heads\/([a-zA-Z0-9_][a-zA-Z0-9_.\/-]{0,159})\r?\n$/
const unavailable = { status: 'unavailable' }
const reserved = /^(?:main|master|HEAD)$/i
const interrupted = /^(?:locked|index\.lock|.*_HEAD|rebase-apply|rebase-merge|sequencer|BISECT_LOG)$/

// A planning read is separate from the ordinary anonymous status overview.
// Reuse review's checks for changed checkouts, filters and unstable revisions.
export async function writerSnapshot(connections, tree, { cleanup = false, tracked } = {}) {
  const source = (await connections.sources()).find((s) =>
    tree === null ? !s.row || s.row.current : s.row?.id === tree,
  )
  if (!source?.path || source.row?.missing) return unavailable
  const current = !source.row || source.row.current
  return inspectTracked(connections, tree, async ({ head, ref, counts, run, paths, identity }) => {
    const branch = branchRef.exec(ref)?.[1]
    const snapshot = { status: 'ready', counts }
    for (const key of paths) tracked?.add(key)
    if (!branch) return snapshot
    if (current) return { ...snapshot, branch, head }
    if (
      !source.gitDir ||
      reserved.test(branch) ||
      Object.values(counts).some(Boolean) ||
      !(await lstat(join(source.path, '.git'))).isFile() ||
      (await readdir(source.gitDir)).some(
        (name) => name !== 'FETCH_HEAD' && name !== 'ORIG_HEAD' && interrupted.test(name),
      )
    )
      return snapshot
    // Sparse/assume-unchanged entries and submodules can mask local work.
    if (/(?:^|\0)(?!H (?:100644|100755|120000) )[^\0]/.test(await run('ls-files', '-v', '--stage', '-z')))
      return snapshot
    if (
      cleanup &&
      (await run(
        'status',
        '--porcelain=v1',
        '-z',
        '--ignored',
        '--untracked-files=all',
        '--ignore-submodules=none',
      ))
    )
      return snapshot
    const people = observe(await readEvents(source.path, { prune: false }))
    if (people.some((p) => !p.retired && p.type !== 'end' && (cleanup || p.type !== 'stale'))) return snapshot
    if ((await reviewCheckout(connections, tree)).identity !== identity) return unavailable
    return { ...snapshot, head, branch }
  })
}

export async function writerAvailable(connections, member) {
  try {
    const { tree, autoHead, autoBranch } = member
    if (!isOpaque(tree) || !autoHead || !autoBranch || !member.autoTree) return false
    const [base, target] = await Promise.all([
      writerSnapshot(connections, null),
      writerSnapshot(connections, tree),
    ])
    return base.head === autoHead && target.head === autoHead && target.branch === autoBranch
  } catch {
    return false
  }
}

// Return a copyable review request only. Nothing here removes a file,
// invokes a provider, or changes the user's worktree selection.
export async function cleanupReview(connections, tree) {
  try {
    if (!isOpaque(tree)) return
    const [base, candidate] = await Promise.all([
      reviewCheckout(connections, null),
      reviewCheckout(connections, tree),
    ])
    if (candidate.path === base.path) return
    if ([base.path, candidate.path].some((p) => /[\p{Cc}\p{Cf}]/u.test(p))) return
    const clean = await writerSnapshot(connections, tree, { cleanup: true })
    if (!clean.head) return
    const merged = await inspectTracked(connections, null, async ({ run, head, identity }) => {
      if (identity !== base.identity) return unavailable
      await run('merge-base', '--is-ancestor', clean.head, head)
      return { status: 'ok', head }
    })
    if (merged.status !== 'ok' || (await reviewCheckout(connections, tree)).identity !== candidate.identity)
      return
    return {
      path: candidate.path,
      basePath: base.path,
      branch: clean.branch,
      head: clean.head,
      baseHead: merged.head,
    }
  } catch {
    return
  }
}
