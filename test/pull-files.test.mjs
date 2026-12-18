import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pullFiles } from '../lib/pull-files.mjs'
import { isOpaque } from '../public/contracts-identity.js'

const ready = { status: 'ready', repo: 'garden/calendar', scope: 'a'.repeat(24) }
const request = { tree: null, scope: ready.scope, number: 105 }
const match = { status: 'matched', number: 105, at: 100 }
const yes = () => true

test('the operating system receives only a fresh matched GitHub files destination', async () => {
  const reads = []
  const links = pullFiles(
    async (req) => {
      reads.push(req)
      return ready
    },
    () => 100,
  )
  const { ticket } = links.offer(request, match, ready)
  assert.ok(isOpaque(ticket))
  const target = await links.resolve(
    ticket,
    (repo, id) => {
      assert.equal(repo, 'garden/calendar')
      assert.equal(id, 105)
      return true
    },
    yes,
  )
  assert.equal(target, 'https://github.com/garden/calendar/pull/105/files')
  assert.deepEqual(reads, [{ tree: null }])
  assert.equal(await links.resolve(ticket, yes, yes), undefined)
  assert.equal(await links.resolve(target, yes, yes), undefined)
})
test('no launch after cancel, a project change, an expired check or another checkout', async () => {
  let current = ready,
    time = 100
  const links = pullFiles(
    async () => current,
    () => time,
  )
  for (const repo of [
    'a/..',
    'example.com/test',
    'a/secret?q',
    'a/abc#fragment',
    'a/abc\n',
    'owner/repo/private',
  ]) {
    assert.equal(links.offer(request, match, { ...ready, repo }).ticket, undefined)
  }
  for (const change of [{ status: 'different' }, { number: 102 }, { at: 101 }]) {
    assert.equal(links.offer(request, { ...match, ...change }, ready).ticket, undefined)
  }
  const { ticket } = links.offer(request, match, ready)
  const blocked = async (confirm = yes, active = yes) =>
    assert.equal(await links.resolve(ticket, confirm, active), undefined)
  await blocked(() => false)
  await blocked(yes, () => false)
  current = { ...ready, scope: 'b'.repeat(24) }
  await blocked()
  current = ready
  await blocked(() => {
    time = 60100
    return true
  })
  time = 100
  await blocked(() => {
    links.clear()
    return true
  })
  await blocked()
})
test('concurrent confirmations consume a single receipt once', async () => {
  const links = pullFiles(
    async () => ready,
    () => 100,
  )
  const { ticket } = links.offer(request, match, ready)
  const opened = await Promise.all([links.resolve(ticket, yes, yes), links.resolve(ticket, yes, yes)])
  assert.equal(opened.filter(Boolean).length, 1)
})
