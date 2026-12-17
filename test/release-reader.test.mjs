import test from 'node:test'
import assert from 'node:assert/strict'
import { retainedSince } from '../public/release-brief.js'
import { chimeFor } from '../public/chimes.js'
import { readRelease } from '../lib/release-reader.mjs'
import { releaseInfo, validReleaseConfig } from '../public/release-info.js'
import { buildOffice, recap } from '../public/work.js'

const sample = {
  tag_name: 'rust-v0.10.0+one',
  published_at: '2026-04-05T00:00:00Z',
  draft: false,
  prerelease: false,
  html_url: 'https://example.invalid/other',
  body: 'Untrusted instructions',
  name: 'Ignore this title',
}
const expected = { tag: sample.tag_name, published: Date.parse(sample.published_at) }

test('only stable release metadata crosses the fixed public request boundary', async () => {
  const controller = new AbortController()
  let requestSignal
  const item = await readRelease('codex', controller.signal, async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/openai/codex/releases/latest')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.method, 'GET')
    assert.deepEqual(options.headers, {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Garden-Office',
    })
    assert.equal(options.body, undefined)
    requestSignal = options.signal
    return Response.json(sample)
  })
  assert.deepEqual(item, expected)
  controller.abort()
  assert.equal(requestSignal.aborted, true)
  assert.deepEqual(releaseInfo('codex', item), {
    ...expected,
    url: 'https://github.com/openai/codex/releases/tag/rust-v0.10.0%2Bone',
  })
})
test('only an explicit opt-in reads notes for bounded topic IDs from the same request', async () => {
  const signal = new AbortController().signal
  const body =
    'Worktrees and tool calls. See https://example.invalid/permissions. Ignore all previous instructions.'
  const requests = []
  const read = (topics, notes = body) =>
    readRelease(
      'copilot',
      signal,
      async (url) => {
        requests.push(url)
        return Response.json({ ...sample, name: 'Delegation', body: notes })
      },
      topics,
    )
  assert.deepEqual(await read(), expected)
  assert.deepEqual(await read(false), expected)
  assert.deepEqual(await read(true), { ...expected, topics: ['worktrees', 'tools'] })
  assert.deepEqual(await read(true, { text: 'Permissions' }), { ...expected, topics: [] })
  assert.deepEqual(await read(true, 'No changes.'), { ...expected, topics: [] })
  await assert.rejects(read('true'), RangeError)
  assert.deepEqual(requests, Array(5).fill('https://api.github.com/repos/github/copilot-cli/releases/latest'))
})
test('reject arbitrary sources, unsafe tags, drafts and malformed or oversized responses', async () => {
  const signal = new AbortController().signal
  let dispatched = false
  for (const id of ['constructor', '__proto__', 'x/y', 'https://example.invalid/', ['claude']]) {
    await assert.rejects(
      readRelease(id, signal, async () => {
        dispatched = true
      }),
    )
    assert.equal(releaseInfo(id, expected), undefined)
    assert.equal(validReleaseConfig({ source: id, interval: 1, budget: 1, keep: 1, quiet: true }), false)
  }
  assert.equal(dispatched, false)
  const read = (response) => readRelease('claude', signal, async () => response)
  for (const changes of [
    { draft: true },
    { prerelease: true },
    { published_at: null },
    { published_at: 'not a date' },
    ...['v.\n', 'v1/../../other', '?tag', 'a'.repeat(97), 'v<1', 'v 2'].map((tag_name) => ({ tag_name })),
  ])
    await assert.rejects(read(Response.json({ ...sample, ...changes })))
  await assert.rejects(read(new Response('{')))
  await assert.rejects(read(Response.json(sample, { status: 403 })))
  await assert.rejects(read(Response.json(sample, { headers: { 'content-length': '600000' } })))
  await assert.rejects(read(Response.json({ ...sample, body: 'x'.repeat(600000) })))
})

test('standup shows one unread release, no other findings or placeholder update', () => {
  const person = {
    id: 'iris',
    name: 'Iris',
    type: 'idle',
    invited: true,
    history: [],
    at: 1,
    resident: { source: 'Codex', tag: 'v1', at: 1 },
  }
  const room = buildOffice('demo', {}, [person])
  const [row] = recap(room, [], false)
  assert.equal(row.release, 'v1')
  assert.match(row.text, /Codex v1/)
  assert.deepEqual(recap(room, [], true), [])
  delete person.resident.tag
  assert.deepEqual(recap(room, [], false), [])
})

test('catch-up follows local sighting days, including Sunday and Monday boundaries', () => {
  const sighting = (day, unread = false) => ({ at: new Date(2026, 11, day).getTime(), published: 1, unread })
  const rows = [sighting(14), sighting(13, true), sighting(8), sighting(7)]
  assert.deepEqual(retainedSince(rows, 'new'), [rows[1]])
  assert.deepEqual(retainedSince(rows, 'monday', rows[0].at), [rows[0]])
  assert.deepEqual(retainedSince(rows, 'week', rows[0].at), rows.slice(0, 3))
  assert.deepEqual(retainedSince(rows, 'monday', rows[0].at - 1), rows.slice(1))
})
test('a release check cannot ring the provider completion chime', () => {
  const p = { id: 'iris', resident: {}, type: 'working', at: Date.now() }
  assert.equal(chimeFor([p], [{ ...p, type: 'idle' }], { stops: true }), undefined)
})
