import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { promisify } from 'node:util'
import { digest, isOpaque } from '../observer/events.mjs'
import { connectedPaths, verifyCheckout } from './checkout.mjs'
import { gitReader } from './git.mjs'

const run = promisify(execFile)
const fields = 'number,url,state,headRefOid,isDraft,reviewDecision,statusCheckRollup'
const oid = /^[a-f0-9]{40}$/
const allowedReviews = new Set(['APPROVED', 'CHANGES_REQUESTED', 'REVIEW_REQUIRED'])
const results = new Map([
  ['SUCCESS', 'passed'],
  ['FAILURE', 'failed'],
  ['ERROR', 'failed'],
  ['TIMED_OUT', 'failed'],
  ['STARTUP_FAILURE', 'failed'],
  ['ACTION_REQUIRED', 'attention'],
  ['CANCELLED', 'cancelled'],
  ['NEUTRAL', 'neutral'],
  ['SKIPPED', 'skipped'],
  ['PENDING', 'pending'],
  ['EXPECTED', 'pending'],
])

// Accept only an unambiguous github.com origin. Never pass a remote URL,
// credential, alias or user-provided branch name to the CLI.
export function githubSlug(remote) {
  const match =
    /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,100}?)(?:\.git)?\/?$/i.exec(
      remote,
    )
  if (!match || /^\.+$/.test(match[2])) return
  return match[1] + '/' + match[2]
}

async function checkout(connections, tree) {
  const [path] = await connectedPaths(connections, [tree])
  await verifyCheckout(path)
  const git = gitReader(path, 2500)
  const [origin, commit] = await Promise.all([
    git(['config', '--local', '--no-includes', '--get-all', 'remote.origin.url']),
    git(['rev-parse', '--verify', 'HEAD^{commit}']),
  ])
  const repo = githubSlug(origin.stdout.replace(/\r?\n$/, ''))
  const head = commit.stdout.trim()
  if (!repo || !oid.test(head)) throw Error('Unsupported checkout')
  return { repo, head, scope: digest('pull', tree, path, repo, head) }
}

export async function queryPull(repo, number, signal) {
  const { stdout } = await run(
    'gh',
    ['pr', 'view', String(number), '--repo', 'github.com/' + repo, '--json', fields],
    {
      cwd: homedir(),
      windowsHide: true,
      signal,
      timeout: 12000,
      maxBuffer: 1024 * 1024,
      env: {
        ...process.env,
        GH_HOST: 'github.com',
        GH_PROMPT_DISABLED: '1',
        GH_NO_UPDATE_NOTIFIER: '1',
        GH_NO_EXTENSION_UPDATE_NOTIFIER: '1',
        GH_PAGER: 'cat',
      },
    },
  )
  return JSON.parse(stdout)
}

function checkState(row) {
  if (row?.__typename === 'StatusContext') return results.get(row.state) ?? 'unknown'
  if (row?.__typename !== 'CheckRun') return 'unknown'
  if (row.status === 'COMPLETED') return results.get(row.conclusion) ?? 'unknown'
  return ['IN_PROGRESS', 'QUEUED', 'PENDING', 'REQUESTED', 'WAITING'].includes(row.status)
    ? 'pending'
    : 'unknown'
}

export function summarizePull(info, { repo, head }, number) {
  if (
    info?.number !== number ||
    typeof info.url !== 'string' ||
    info.url.toLowerCase() !== 'https://github.com/' + repo.toLowerCase() + '/pull/' + number ||
    typeof info.headRefOid !== 'string' ||
    !oid.test(info.headRefOid)
  )
    throw Error('Unverified pull request')
  if (info.headRefOid !== head) return { status: 'different' }
  if (!['OPEN', 'MERGED', 'CLOSED'].includes(info.state)) throw Error('Unexpected pull request state')
  const checks = {}
  const rows = info.statusCheckRollup
  if (Array.isArray(rows)) {
    for (const row of rows) {
      const key = checkState(row)
      checks[key] = (checks[key] ?? 0) + 1
    }
  }
  return {
    status: 'matched',
    state: info.state === 'OPEN' && info.isDraft ? 'DRAFT' : info.state,
    review: allowedReviews.has(info.reviewDecision) ? info.reviewDecision : null,
    checks,
    partial: !Array.isArray(rows) || rows.length >= 100,
  }
}

// First read is local. Bind Check and every explicit Follow refresh to
// that same origin and commit. Never move a watch onto a newer commit.
export async function readPull(connections, body, query = queryPull, signal) {
  if (!body || (body.tree !== null && !isOpaque(body.tree))) throw new RangeError('Choose a checkout.')
  const preview = Object.keys(body).length === 1
  if (
    !preview &&
    (Object.keys(body).length !== 3 ||
      !isOpaque(body.scope) ||
      !Number.isInteger(body.number) ||
      body.number < 1 ||
      body.number > 999999999)
  )
    throw new RangeError('Choose a pull request.')
  if (signal?.aborted) return { status: 'cancelled' }
  const target = await checkout(connections, body.tree).catch(() => null)
  if (signal?.aborted) return { status: 'cancelled' }
  if (!target) return { status: 'unsupported' }
  if (preview) return { status: 'ready', repo: target.repo, scope: target.scope }
  if (target.scope !== body.scope) return { status: 'changed' }
  try {
    const info = await query(target.repo, body.number, signal)
    if (signal?.aborted) return { status: 'cancelled' }
    const after = await checkout(connections, body.tree).catch(() => null)
    if (signal?.aborted) return { status: 'cancelled' }
    if (after?.scope !== target.scope) return { status: 'changed' }
    return { ...summarizePull(info, target, body.number), number: body.number, at: Date.now() }
  } catch (err) {
    if (signal?.aborted || err?.code === 2) return { status: 'cancelled' }
    if (err?.code === 4) return { status: 'unauthenticated' }
    if (err?.code === 'ENOENT') return { status: 'missing' }
    if (err?.killed && err.signal === 'SIGTERM') return { status: 'timeout' }
    // Unknown CLI errors include revoked credentials. Do not retry them.
    return { status: 'unavailable' }
  }
}
