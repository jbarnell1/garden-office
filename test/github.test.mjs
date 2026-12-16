import assert from 'node:assert/strict'
import test from 'node:test'
import { githubSlug, summarizePull } from '../lib/github.mjs'
import { checkSummary, pullResult } from '../public/pull.js'
import { createDemo } from '../scripts/pages-api.mjs'

test('only recognize direct, credential-free GitHub.com origins', () => {
  for (const prefix of ['https://github.com/', 'git@github.com:', 'ssh://git@github.com/'])
    for (const suffix of ['/', '.git', '.git/', ''])
      assert.equal(githubSlug(prefix + 'Canopy-Org/ui.web' + suffix), 'Canopy-Org/ui.web')
  for (const remote of [
    'https://github.com.evil.invalid/a/b',
    'file://github.com/a/b',
    'ssh://github.com/a/b',
    'http://github.com/a/b',
    'https://name:token@github.com/a/b',
    'git@enterprise:a/b',
    'https://github.com/a/..',
    'https://github.com/a/c?query=1',
    'https://github.com/a/b\nhttps://github.com/a/c',
    'https://github.com/a/b/extra',
    '--help',
    'https://github.com/a/b\n',
  ])
    assert.equal(githubSlug(remote), undefined)
})

const repo = 'Canopy/calendar'
const head = 'a'.repeat(40)
const run = (conclusion) => ({ __typename: 'CheckRun', conclusion, status: 'COMPLETED' })
const view = {
  number: 48,
  state: 'OPEN',
  url: 'https://github.com/canopy/calendar/pull/48',
  headRefOid: head,
  reviewDecision: 'CHANGES_REQUESTED',
  statusCheckRollup: [run('SUCCESS')],
  title: 'never render',
}
const status = (patch = {}) => summarizePull({ ...view, ...patch }, { repo, head }, 48)
test('only a matching repository, PR number and head can display checks or review decisions', () => {
  assert.throws(() => status({ number: 22 }))
  assert.throws(() => status({ url: view.url + '/files' }))
  assert.throws(() => status({ headRefOid: head.slice(0, 8) }))
  assert.deepEqual(status({ headRefOid: 'b'.repeat(40) }), { status: 'different' })
  const summary = status({ isDraft: true })
  assert.equal(summary.state, 'DRAFT')
  const html = pullResult({ ...summary, at: 100, number: 48 })
  assert.match(html, /Checks passed/)
  assert.match(html, /Changes requested/)
  assert.doesNotMatch(html, /never render|calendar|aaaaa/)
})

test('report skipped, waiting and unknown checks without turning an incomplete suite green', () => {
  const checks = [
    run('SUCCESS'),
    run('FAILURE'),
    run('ACTION_REQUIRED'),
    run('TIMED_OUT'),
    run('SKIPPED'),
    run('CANCELLED'),
    run('NEUTRAL'),
    { status: 'QUEUED', __typename: 'CheckRun' },
    { __typename: 'StatusContext', state: 'EXPECTED' },
    { __typename: 'StatusContext', state: 'ERROR' },
    { __typename: 'other', state: 'SUCCESS' },
    null,
  ]
  const result = status({ statusCheckRollup: checks })
  assert.deepEqual(result.checks, {
    passed: 1,
    failed: 3,
    attention: 1,
    cancelled: 1,
    neutral: 1,
    skipped: 1,
    pending: 2,
    unknown: 2,
  })
  assert.equal(checkSummary(result).tone, 'trouble')
  for (const rows of [
    null,
    [],
    [run('NEUTRAL')],
    [run('SKIPPED'), run('SUCCESS')],
    Array(100).fill(run('SUCCESS')),
    [run('FUTURE')],
  ])
    assert.equal(checkSummary(status({ statusCheckRollup: rows })).tone, 'quiet')
})

test('the static demo handles three independent review outcomes without reaching a host', async () => {
  const demo = await createDemo(undefined, true, true)
  const api = async (body) => (await demo('api/pull', { method: 'POST', body: JSON.stringify(body) })).json()
  const { worktrees } = await (await demo('api/activity')).json()
  for (const [i, { id: tree }] of worktrees.entries()) {
    const { number, scope } = await api({ tree })
    const result = await api({ tree, scope, number })
    assert.equal(checkSummary(result).tone, ['busy', 'clear', 'trouble'][i])
    assert.equal((await api({ tree, scope, number: 6 })).status, 'different')
  }
  assert.equal((await (await createDemo())('api/pull')).status, 404)
})
