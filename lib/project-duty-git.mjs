import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { verifyCheckout } from './checkout.mjs'
import { gitReader } from './git.mjs'
import { classify } from './staffing.mjs'
import { checkoutMarker } from './worktrees.mjs'

export const revision = (value) => typeof value === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value)

export function relevant(focus, counts) {
  if (focus === 'architecture') return counts.code >= 2
  return counts.code > 0 && counts[focus] === 0
}

// Only committed trees enter the comparison. Discard paths before returning
// evidence. Do not request the index, untracked files, subjects or patches.
function count(raw) {
  if (raw && !raw.endsWith('\0')) throw RangeError()
  const counts = { files: 0, code: 0, docs: 0, tests: 0 }
  for (const path of raw.split('\0')) {
    if (!path) continue
    counts.files++
    const area = classify(path)
    if (area === 'Documentation') counts.docs++
    else if (area === 'Tests') counts.tests++
    else if (['Core', 'Interface', 'Services'].includes(area)) counts.code++
  }
  return counts
}

export function dutyReader(root, signal) {
  const git = gitReader(root, 3000)
  async function run(...args) {
    signal?.throwIfAborted()
    const { stdout, stderr } = await git([
      '-c',
      'core.hooksPath=/dev/null',
      '-c',
      'diff.orderFile=/dev/null',
      ...args,
    ])
    signal?.throwIfAborted()
    if (stderr) throw RangeError()
    return stdout
  }

  async function snapshot(expected) {
    signal?.throwIfAborted()
    const folder = await lstat(root, { bigint: true })
    const marker = await lstat(join(root, '.git'), { bigint: true })
    if (!folder.isDirectory() || !(marker.isDirectory() || marker.isFile())) throw RangeError()
    const checkout = digest(root, checkoutMarker(folder), checkoutMarker(marker))
    if (expected && checkout !== expected.checkout) throw RangeError()
    await verifyCheckout(root)
    const gitDir = marker.isDirectory()
      ? marker
      : await lstat((await run('rev-parse', '--absolute-git-dir')).replace(/\r?\n$/, ''), { bigint: true })
    if (!gitDir.isDirectory()) throw RangeError()
    const ref = await run('rev-parse', '--symbolic-full-name', 'HEAD')
    const identity = digest(checkout, checkoutMarker(gitDir), ref)
    if (expected && identity !== expected.identity) throw RangeError()
    const head = (await run('rev-parse', '--verify', 'HEAD^{commit}')).trimEnd()
    if (!revision(head)) throw RangeError()
    return { checkout, identity, head }
  }

  async function compare(duty) {
    const { baseline: from, focus } = duty
    const { head: to } = await snapshot(duty)
    if (from === to) return { baseline: to }
    // Older Git releases may ignore GIT_NO_LAZY_FETCH. Decline incomplete
    // clones before walking history or trees that may require missing objects.
    const names = (await run('config', '--list', '--name-only', '-z')).split('\0')
    if (names.some((k) => /^extensions\.partialclone$|^remote\..*\.promisor$/i.test(k))) throw RangeError()
    // Do not mass-report changes from a newly selected, unrelated branch.
    try {
      await run('merge-base', '--is-ancestor', from, to)
    } catch (error) {
      if (error.code === 1) return { issue: 'changed' }
      throw error
    }
    const counts = count(
      await run(
        'diff-tree',
        '-r',
        '--no-commit-id',
        '--name-only',
        '-z',
        '--no-renames',
        '--no-ext-diff',
        '--no-textconv',
        '--ignore-submodules=all',
        '--diff-filter=AM',
        from,
        to,
        '--',
      ),
    )
    // Keep the same comparison open so a follow-up test or documentation
    // commit can resolve the concern without requiring a dismissal.
    if (relevant(focus, counts)) return { finding: { from, to, ...counts } }
    return { baseline: to }
  }

  return { snapshot, compare }
}
