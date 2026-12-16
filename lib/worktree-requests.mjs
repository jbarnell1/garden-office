import { digest, isOpaque } from '../observer/events.mjs'
import { branchBases, branchStep } from '../public/branch-step.js'
import { gitReader, supportsWorktrees } from './git.mjs'
import { registrationSnapshot, linkedRegistration } from './worktrees.mjs'
import { cleanupReview } from './writer-checkout.mjs'
import { reviewCheckout, departure } from './change-review.mjs'

// Only local branch names and the tips they already point to. No fetch,
// user-supplied Git arguments, filesystem writes or implicit connection.
const unavailable = { status: 'unavailable' }
async function branchState(connections, tree, reader) {
  try {
    const { path, identity } = await reviewCheckout(connections, tree)
    const run = reader(path, 3500)
    if (!supportsWorktrees((await run(['--version'])).stdout)) return
    const [registry, { stdout, stderr }] = await Promise.all([
      registrationSnapshot(path, run),
      run(['for-each-ref', '--sort=refname', '--format=%(objectname) %(refname)%00%(symref)', 'refs/heads/']),
    ])
    if (!registry || stderr) return
    const bases = []
    for (const line of stdout.split(/\r?\n/)) {
      if (!line) continue
      // An alias to another local branch is not an independent branch.
      if (!line.endsWith('\0')) return
      const match = /^([0-9a-f]{40}|[0-9a-f]{64}) refs\/heads\/([A-Za-z0-9_][A-Za-z0-9_./-]{0,159})$/.exec(
        line.slice(0, -1),
      )
      if (match) bases.push({ ref: match[2], head: match[1] })
    }
    if (
      !bases.length ||
      bases.length > 200 ||
      identity !== (await reviewCheckout(connections, tree)).identity
    )
      return
    const source = digest(identity, tree, registry.identity)
    const view = { status: 'ok', bases, digest: digest('worktree', source, registry.paths, stdout) }
    return { source, registry, view }
  } catch {
    return
  }
}

export async function localBases(connections, tree, reader = gitReader) {
  return (await branchState(connections, tree, reader))?.view ?? unavailable
}

export async function checkedBranch(connections, tree, { worktree, text }, reader = gitReader) {
  if (!worktree) return false
  const { expected, base, branch } = worktree
  const state = await branchState(connections, tree, reader)
  const step = branchStep(state?.view, base, branch)
  if (
    !step ||
    step.expected !== expected ||
    step.text !== text ||
    state.registry.entries.some((e) => e.fields.includes('branch refs/heads/' + branch))
  )
    return false
  const head = state.view.bases.find((row) => row.ref === base).head
  return {
    operation: 'worktree',
    worktree: Object.freeze({ base, branch, head, source: state.source, paths: state.registry.paths }),
  }
}

export async function matchesBranch(connections, tree, body) {
  return !!(await checkedBranch(connections, tree, body))
}

// The pin is server-owned. A branch alone is insufficient. Require exactly
// one added registration and a stable reciprocal pointer to that folder.
export async function verifyLocalWorktree(connections, tree, pin, reader = gitReader) {
  if (
    !isOpaque(pin?.source) ||
    !isOpaque(pin.paths) ||
    typeof pin.branch !== 'string' ||
    typeof pin.head !== 'string' ||
    typeof pin.base !== 'string'
  )
    return unavailable
  const mismatch = { status: 'mismatch' }
  let marker
  for (let pass = 0; pass < 2; pass++) {
    const state = await branchState(connections, tree, reader)
    if (!state) return unavailable
    const { view, registry, source } = state
    if (source !== pin.source || branchBases(view).find((b) => b.ref === pin.base)?.head !== pin.head)
      return mismatch
    const refs = view.bases.filter((b) => b.ref.toLowerCase() === pin.branch.toLowerCase())
    if (!refs.length && !pass && registry.paths === pin.paths) return { status: 'unchanged' }
    if (refs.length !== 1 || refs[0].ref !== pin.branch || refs[0].head !== pin.head) return mismatch
    const proof = await linkedRegistration(registry, pin).catch(() => null)
    if (!proof || (pass && marker !== proof)) return mismatch
    marker = proof
  }
  return { status: 'matched', head: pin.head }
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
