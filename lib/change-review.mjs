import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { countStatus } from './changes.mjs'
import { verifyCheckout } from './checkout.mjs'
import { gitReader, supportsWorktrees } from './git.mjs'
import { checkoutMarker } from './worktrees.mjs'

const maxText = 12000
const maxPaths = 100
const unsafe = /[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\p{Bidi_Control}]|\r(?!\n)/u
const unavailable = Symbol(),
  unsupported = Symbol()
const decode = (raw) => {
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(raw, 'latin1'))
  } catch {
    throw unsupported
  }
  if (unsafe.test(text)) throw unsupported
  return text
}

// Re-resolve the same connected address, including the current project's
// null shorthand, before and after inspecting Git. Never walk to a parent.
export { checkout as reviewCheckout }
async function checkout(connections, tree) {
  const matches = (await connections.sources()).filter((s) =>
    tree === null ? !s.row || s.row.current : s.row?.id === tree,
  )
  const source = matches[0]
  if (matches.length !== 1 || !source.path || source.row?.missing) throw unavailable
  const path = source.path
  const folder = await lstat(path, { bigint: true })
  if (!folder.isDirectory()) throw unavailable
  const marker = checkoutMarker(await lstat(join(path, '.git'), { bigint: true }))
  if (source.marker && marker !== source.marker) throw unavailable
  await verifyCheckout(path)
  return { path, identity: digest(path, checkoutMarker(folder), marker, source.row?.id) }
}

async function reader(path) {
  const git = gitReader(path, 3500, 'latin1')
  const options = [
    '-c',
    'core.hooksPath=/dev/null',
    '-c',
    'core.untrackedCache=false',
    '-c',
    'core.quotePath=true',
    '-c',
    'color.ui=false',
    '-c',
    'core.bigFileThreshold=1m',
    '-c',
    'diff.orderFile=/dev/null',
    '-c',
    'diff.suppressBlankEmpty=false',
    // Git for Windows warns about every file an agent writes with Unix line
    // endings. It is only a note about a later checkout, so leave it unsaid.
    '-c',
    'core.safecrlf=false',
  ]
  async function run(...args) {
    const { stdout, stderr } = await git([...options, ...args])
    if (stderr) throw unsupported
    return stdout
  }
  const [config, version] = await Promise.all([
    run('config', '--list', '--name-only', '-z'),
    run('--version'),
  ])
  const names = config.split('\0')
  if (names.some((k) => /^extensions\.partialclone$|^remote\..*\.promisor$/i.test(k))) throw unsupported
  // Before 2.36 "false" can be treated as the fsmonitor command name.
  if (supportsWorktrees(version)) options.push('-c', 'core.fsmonitor=false')
  else if (names.includes('core.fsmonitor')) throw unsupported
  // --no-textconv alone does not disable working-tree clean/process drivers.
  // Refuse even an unchanged filtered path before status can invoke one.
  if (await run('ls-files', '--cached', '-z', '--', ':(exclude,attr:!filter)')) throw unsupported
  return run
}

async function revision(run) {
  const [revision, ref] = await Promise.all([
    run('rev-parse', '--verify', 'HEAD^{commit}'),
    run('symbolic-ref', '--quiet', 'HEAD').catch((e) => {
      if (e?.code === 1 && !e.stderr && !e.stdout) return ''
      throw e
    }),
  ])
  const head = revision.trimEnd()
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(head)) throw unavailable
  return { head, ref }
}

async function patch(run, staged, expected, paths, committed = false) {
  // -z numstat precedes the patch in the same Git result. Check byte-level
  // paths against status and detect binary data without localized messages.
  const raw = await run(
    'diff',
    ...(staged ? ['--cached'] : []),
    '--no-ext-diff',
    '--no-textconv',
    '--no-renames',
    '--ignore-submodules=all',
    '--no-color',
    '--full-index',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '--unified=3',
    '--numstat',
    '--patch',
    '-z',
    ...(committed ? ['HEAD^', 'HEAD'] : staged ? ['HEAD'] : []),
    '--',
  )
  if (!raw && !expected) return ''
  const end = raw.indexOf('\0\0')
  if (end < 0) throw unsupported
  const stats = raw.slice(0, end).split('\0')
  if (stats.length !== expected) throw unavailable
  for (const item of stats) {
    const match = /^\d+\t\d+\t(.+)$/s.exec(item)
    if (!match) throw unsupported
    if (!paths.has(match[1])) throw unavailable
    decode(match[1])
  }
  const text = decode(raw.slice(end + 2))
  if ((text.match(/^diff --git /gm)?.length ?? 0) !== expected) throw unsupported
  return text
}

const statusOf = (run) =>
  run('status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=all', '--no-renames')

// Departure is a local reminder, never an authorisation to delete a checkout.
// An upstream comparison uses the local tracking ref only. Never fetch.
export async function departure(connections, tree) {
  const unavailable = { status: 'unavailable' }
  try {
    const { path, identity } = await checkout(connections, tree)
    const run = await reader(path)
    const before = await revision(run).catch(() => null)
    const counts = countStatus(await statusOf(run))
    if (!before)
      return (await checkout(connections, tree)).identity === identity
        ? { status: 'ok', counts }
        : unavailable
    let ahead
    if (before.ref) {
      const comparison = await run('rev-list', '--count', '@{upstream}..HEAD', '--').catch(() => '')
      if (/^\d+\r?\n$/.test(comparison)) ahead = Number(comparison)
    }
    const after = await revision(run)
    if (
      before.ref !== after.ref ||
      before.head !== after.head ||
      (await checkout(connections, tree)).identity !== identity
    )
      return unavailable
    return { status: 'ok', counts, ahead }
  } catch {
    return unavailable
  }
}

// A patch and a delivery request use the same checkout, revision and status checks.
export async function inspectTracked(connections, tree, inspect) {
  try {
    const { path, identity } = await checkout(connections, tree)
    const run = await reader(path)
    const before = await revision(run)
    const first = await statusOf(run)
    const paths = new Set()
    const counts = countStatus(first, paths)
    const result = await inspect({
      run,
      ...before,
      counts,
      first,
      paths,
      stagedPatch: () => patch(run, true, counts.staged + counts.both, paths),
      unstagedPatch: () => patch(run, false, counts.unstaged + counts.both, paths),
      headPatch: (files) => patch(run, false, files.size, files, true),
      maxPaths,
      maxText,
      identity,
    })
    const after = await revision(run)
    if (
      before.head !== after.head ||
      before.ref !== after.ref ||
      first !== (await statusOf(run)) ||
      identity !== (await checkout(connections, tree).catch(() => null))?.identity
    )
      return { status: 'changed' }
    return result
  } catch (error) {
    if (error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return { status: 'tooLarge' }
    return { status: error === unsupported ? 'unsupported' : 'unavailable' }
  }
}

export async function reviewChanges(connections, body) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    (body.tree !== null && !isOpaque(body.tree)) ||
    ('expected' in body && !isOpaque(body.expected)) ||
    Object.keys(body).some((key) => !['tree', 'expected'].includes(key))
  )
    throw RangeError('Choose a checkout.')
  const { tree, expected } = body
  const result = await inspectTracked(
    connections,
    tree,
    async ({ head, ref, first, identity, counts, paths, stagedPatch, unstagedPatch }) => {
      const branch = /^refs\/heads\/([A-Za-z0-9_][A-Za-z0-9._/-]{0,159})\r?\n$/.exec(ref)?.[1]
      const info = { head, branch, counts }
      if (counts.conflicts) return { ...info, status: 'conflicts' }
      if (!paths.size) {
        if (counts.untracked) return { ...info, status: 'empty' }
        const key = digest('review-head', tree, identity, head, ref)
        return { ...info, status: 'empty', digest: key, at: Date.now() }
      }
      if (paths.size > maxPaths) return { ...info, status: 'tooLarge' }
      const [staged, unstaged] = await Promise.all([stagedPatch(), unstagedPatch()])
      if (staged.length + unstaged.length > maxText) return { ...info, status: 'tooLarge' }
      const key = digest('review', tree, identity, head, ref, first, staged, unstaged)
      return { status: 'ok', ...info, staged, unstaged, digest: key, at: Date.now() }
    },
  )
  if (expected && expected !== result.digest) return { tree, status: 'changed' }
  return { tree, ...result }
}
