import { createHash } from 'node:crypto'
import { digest } from '../observer/events.mjs'
import { deliveryStep } from '../public/delivery-request.js'
import { inspectTracked } from './change-review.mjs'
import { githubSlug } from './github.mjs'

const unsupported = { status: 'unsupported' }
const destination = { status: 'destination' }
const oid = /^[0-9a-f]{40}$/
const oneLine = (text) => text.replace(/\r?\n$/, '')
const localBranch = /^refs\/heads\/([A-Za-z0-9_][A-Za-z0-9._/-]{0,159})\r?\n$/

// Read only local refs. A remote may have advanced independently, so the
// provider must verify it separately, immediately before taking one step.
async function target(run, branch, head, parent) {
  const [url, push, ref, config, refs] = await Promise.all([
    run('remote', 'get-url', '--all', 'origin'),
    run('remote', 'get-url', '--push', '--all', 'origin'),
    run('symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'),
    run('config', '--name-only', '--list', '-z'),
    run('for-each-ref', '--format=%(objectname) %(refname)', 'refs/remotes/origin/'),
  ])
  if (
    url !== push ||
    config
      .split('\0')
      .some((key) =>
        /^remote\.origin\.(mirror|push|pushurl|receivepack|uploadpack|vcs)|^url\..*\.(pushinsteadof|insteadof)$/i.test(
          key,
        ),
      )
  )
    return
  const repo = githubSlug(oneLine(url))
  const base = /^refs\/remotes\/origin\/([A-Za-z0-9_][A-Za-z0-9._/-]{0,159})\r?\n$/.exec(ref)?.[1]
  if (!repo || !base || base.toLowerCase() === branch.toLowerCase()) return
  const map = new Map()
  for (const line of refs.split(/\r?\n/)) {
    const match = /^([0-9a-f]{40}) refs\/remotes\/origin\/(.+)$/.exec(line)
    if (match) map.set(match[2], match[1])
  }
  if (map.get(base) !== parent) return
  const remote = map.get(branch)
  if (remote && remote !== head && remote !== parent) return
  return { repo, base, operation: remote === head ? 'pr' : 'push', remote }
}

// Reject any mode other than ordinary files. A hidden submodule pointer
// or link must never hitch a ride on an otherwise reviewable patch.
async function changedFiles(run, staged) {
  const raw = await run(
    'diff',
    '--raw',
    '-z',
    '--no-ext-diff',
    '--no-textconv',
    '--no-renames',
    '--ignore-submodules=none',
    ...(staged ? ['--cached', 'HEAD'] : ['HEAD^', 'HEAD']),
    '--',
  )
  const fields = raw.split('\0')
  const paths = new Set()
  if (fields.pop() !== '' || fields.length % 2) return
  for (let i = 0; i < fields.length; i += 2) {
    if (!/^:(?:100644|100755|000000) (?:100644|100755|000000) [0-9a-f]+ [0-9a-f]+ [AMD]$/.test(fields[i]))
      return
    paths.add(fields[i + 1])
  }
  if (paths.size && paths.size * 2 === fields.length) return paths
}

async function inspect({
  run,
  head,
  ref,
  counts,
  paths,
  stagedPatch,
  headPatch,
  maxPaths,
  maxText,
  identity,
}) {
  const branch = localBranch.exec(ref)?.[1]
  if (!branch || /^(main|master|HEAD)$/i.test(branch)) return unsupported
  if (counts.untracked || counts.unstaged || counts.conflicts || counts.both) return { status: 'dirty' }
  const index = () => run('ls-files', '--stage', '-z')
  const entries = await index()
  if (/(?:^|\0)160000 /.test(entries)) return unsupported
  const files = await changedFiles(run, !!counts.staged)
  if (!files) return unsupported
  if (files.size > maxPaths) return { status: 'tooLarge' }
  let plan
  if (counts.staged) {
    if (files.size !== paths.size || [...files].some((f) => !paths.has(f))) return unsupported
    const indexDigest = createHash('sha256').update(entries, 'latin1').digest('hex')
    plan = { kind: 'commit', head, branch, indexDigest, patch: await stagedPatch() }
  } else {
    if (!oid.test(head)) return unsupported
    const [treeId, parent, ...extra] = oneLine(
      await run('log', '-1', '--no-show-signature', '--format=%T %P', 'HEAD', '--'),
    ).split(' ')
    if (extra.length || !oid.test(parent) || !oid.test(treeId)) return unsupported
    const to = await target(run, branch, head, parent).catch(() => null)
    if (!to) return destination
    plan = { kind: 'publish', head, branch, parent, treeId, ...to, patch: await headPatch(files) }
  }
  if (plan.patch.length > maxText) return { status: 'tooLarge' }
  if ((await index()) !== entries) return { status: 'changed' }
  const result = { status: 'ok', ...plan, digest: digest('delivery', identity, JSON.stringify(plan)) }
  return deliveryStep(result) ? result : unsupported
}

export const deliveryReview = (connections, tree) => inspectTracked(connections, tree, inspect)

export async function matchesDelivery(connections, tree, body) {
  const step = deliveryStep(await deliveryReview(connections, tree))
  return !!step && step.expected === body.delivery && step.text === body.text
}
