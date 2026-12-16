import { digest, isOpaque } from '../observer/events.mjs'
import { branchStep } from '../public/branch-step.js'
import { gitReader, supportsWorktrees } from './git.mjs'
import { cleanupReview } from './writer-checkout.mjs'
import { reviewCheckout, departure } from './change-review.mjs'

// Only local branch names and the tips they already point to. No fetch,
// user-supplied Git arguments, filesystem writes or implicit connection.
export async function localBases(connections, tree) {
  const unavailable = { status: 'unavailable' }
  try {
    const { path, identity } = await reviewCheckout(connections, tree)
    const run = gitReader(path, 3500)
    if (!supportsWorktrees((await run(['--version'])).stdout)) return unavailable
    const { stdout, stderr } = await run([
      'for-each-ref',
      '--sort=refname',
      '--format=%(objectname) %(refname)',
      'refs/heads/',
    ])
    if (stderr) return unavailable
    const bases = []
    for (const line of stdout.split(/\r?\n/)) {
      const match = /^([0-9a-f]{40}|[0-9a-f]{64}) refs\/heads\/([A-Za-z0-9_][A-Za-z0-9_./-]{0,159})$/.exec(
        line,
      )
      if (match) bases.push({ ref: match[2], head: match[1] })
    }
    if (
      !bases.length ||
      bases.length > 200 ||
      identity !== (await reviewCheckout(connections, tree)).identity
    )
      return unavailable
    return { status: 'ok', bases, digest: digest('worktree', identity, tree, stdout) }
  } catch {
    return unavailable
  }
}

export async function matchesBranch(connections, tree, { worktree, text }) {
  const { expected, base, branch } = worktree
  const step = branchStep(await localBases(connections, tree), base, branch)
  return !!step && step.expected === expected && step.text === text
}

// Disconnecting is a preferences change, never a Git cleanup operation.
// Only inspect checkouts that are currently selected. Keep revocation
// possible even if a folder, Git or an upstream is no longer available.
export async function leavingWorktrees(connections, chats, body, signal) {
  const ids = body?.ids
  const cleanup = body?.cleanup === true
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 49 ||
    !ids.every(isOpaque) ||
    new Set(ids).size !== ids.length ||
    (cleanup && ids.length !== 1) ||
    Object.keys(body).length !== (cleanup ? 2 : 1)
  )
    throw RangeError()
  const available = new Set(
    (await connections.sources()).filter((s) => s.row && !s.row.current).map((s) => s.row.id),
  )
  if (ids.some((id) => !available.has(id))) throw RangeError()
  const rows = []
  for (let i = 0; i < ids.length; i += 3) {
    signal?.throwIfAborted()
    rows.push(
      ...(await Promise.all(
        ids.slice(i, i + 3).map(async (tree) => {
          const result = await departure(connections, tree)
          const row = { ...result, tree, sessions: chats.count(tree) }
          if (result.status === 'ok' && !row.sessions && !Object.values(result.counts).some(Boolean)) {
            if (!cleanup) row.cleanupAvailable = true
            else {
              const proof = await cleanupReview(connections, tree)
              row.sessions = chats.count(tree)
              if (proof && !row.sessions) row.cleanup = proof
            }
          }
          return row
        }),
      )),
    )
  }
  return { rows }
}
