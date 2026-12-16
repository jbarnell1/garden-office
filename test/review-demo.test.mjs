import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { episode } from '../public/episode.js'
import { assembleSite } from '../scripts/site.mjs'
import {
  outsideCheckout,
  reviewedEpisode,
  reviewedStories,
  reviewSite,
  requireApproval,
} from '../lib/review-demo.mjs'

const revision = 'b'.repeat(40)
const stamp = { revision, date: '2026-09-14' }
const fixture = {
  version: 1,
  revision,
  question: 'What if I prefer a keyboard?',
  approach: 'Let me visit the next desk with one key.',
  result: 'Press J or K to move between desks.',
  try: 'shortcuts',
}
const story = (changes = {}) => reviewedEpisode(JSON.stringify({ ...fixture, ...changes }), stamp)

test('one short line per desk and a known last action, without release-controlled markup', () => {
  assert.deepEqual(story(), {
    ...stamp,
    question: fixture.question,
    approach: fixture.approach,
    result: fixture.result,
    try: fixture.try,
  })
  assert.equal(story({ try: 'landscape' }).try, 'landscape')
  assert.equal(story({ try: 'worktrees', question: 'Qué?' }).question, 'Qué?')
  for (const patch of [
    { version: 2 },
    { revision: 'a'.repeat(40) },
    { try: 'open' },
    { try: '__proto__' },
    { try: ['worktrees'] },
    { linkToPublicCommit: true },
    { session: 'anything' },
    { result: undefined },
    { result: null },
    { result: '   ' },
    { result: 'a'.repeat(111) },
    { approach: 'a\nb' },
    { question: '<script>' },
    { question: 'a\u202eb' },
    { question: 'https://invalid.invalid' },
    { question: 'example.com' },
    { question: 'user@example.org' },
    { question: 'C:\\files' },
    { question: './secret' },
  ])
    assert.throws(() => story(patch))
  assert.throws(() => reviewedEpisode('{invalid', stamp), /UTF-8/)
})

test('a shelf can revisit one target and follow up without changing the earlier digest', async () => {
  const { version, ...fields } = fixture
  const historical = 'a'.repeat(40)
  const first = { id: 'initial', title: 'Before', ...fields, revision: historical, try: 'none' }
  const second = { id: 'after', title: 'After', ...fields, try: 'none', follows: 'initial' }
  const build = (stories) =>
    reviewedStories(JSON.stringify({ version: 2, stories }), stamp, async (revision) => {
      assert.equal(revision, historical)
      return { revision, date: '2026-04-11' }
    })
  const original = await build([first])
  const result = await build([first, second])
  assert.equal(result.sha256, original.sha256)
  assert.match(result.more[0].sha256, /^[\da-f]{64}$/)
  assert.notEqual(result.sha256, result.more[0].sha256)
  assert.equal(result.more[0].follows, first.id)
  assert.equal(result.buildRevision, revision)
  assert.equal(result.date, '2026-04-11')
  const change = await build([first, { ...second, try: 'portrait' }])
  assert.notEqual(change.more[0].sha256, result.more[0].sha256)
  assert.notEqual(reviewSite([], result).digest, reviewSite([], change).digest)
  for (const bad of [
    [],
    [second],
    [first, first],
    [first, { ...second, title: '<b>' }],
    [first, { ...second, id: 'x/y' }],
    [first, { ...second, linkToPublicCommit: true }],
    [first, second, { ...second, id: 'third' }],
    [first, { ...second, revision: '--git-dir' }],
  ])
    await assert.rejects(build(bad))
  for (const target of ['none', 'window', 'portrait', 'records'])
    assert.equal(story({ try: target }).try, target)
})

test('a separate output requires a matching review of every filename, byte and caption', async () => {
  const site = await assembleSite()
  const base = site.get('episode.js').toString()
  assert.ok(base.includes(episode.revision))
  const preview = reviewSite(site, story())
  assert.equal(site.get('episode.js').toString(), base)
  assert.equal(preview.output.size, site.size)
  assert.ok(!preview.output.get('episode.js').toString().includes(episode.revision))
  assert.ok(!preview.output.get('episode.js').toString().includes('linkToPublicCommit'))
  assert.equal(requireApproval(preview, preview.digest), preview.output)
  for (const digest of [
    undefined,
    'anything',
    '0'.repeat(64),
    reviewSite(site, story({ try: 'landscape' })).digest,
    reviewSite(site, story({ question: 'May I use a key?' })).digest,
    reviewSite(new Map(site).set('index.html', Buffer.from('edit')), story()).digest,
    reviewSite(new Map(site).set('extra.txt', Buffer.alloc(0)), story()).digest,
  ])
    assert.throws(() => requireApproval(preview, digest), /SHA-256/)
  assert.equal(reviewSite(new Map([...site].reverse()), story()).digest, preview.digest)
})

test('a rehearsal only takes tracked art and code, and stays outside the checkout', async () => {
  const site = await assembleSite(new Set(['public/episode.js']))
  assert.ok(site.has('episode.js'))
  assert.ok(!site.has('studio.js'))
  const root = resolve('test-office')
  for (const dir of [root, resolve(root, 'public'), resolve(root, '.tmp', '..', 'dist')])
    assert.equal(outsideCheckout(root, dir), false)
  for (const dir of [resolve('test-office-sibling'), resolve(root, '..')])
    assert.equal(outsideCheckout(root, dir), true)
})
