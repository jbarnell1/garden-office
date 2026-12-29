import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { appendFile, link, mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { claudeHistory } from '../lib/claude-history.mjs'
import { conversationHistory } from '../lib/conversation-history.mjs'

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-history-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const cwd = join(root, 'nested project')
  const home = join(root, 'fixture-only')
  const dir = join(home, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'))
  await mkdir(cwd)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const first = (sessionId) => ({
    type: 'user',
    cwd,
    sessionId,
    isSidechain: false,
    message: { role: 'user', content: 'Private prompt', customTitle: 'Spoof' },
  })
  const label = (sessionId, customTitle = 'A garden review') => ({
    type: 'custom-title',
    sessionId,
    customTitle,
  })
  const file = (id) => join(dir, id + '.jsonl')
  const add = async (make = (id) => [first(id), label(id)]) => {
    const id = randomUUID()
    await writeFile(
      file(id),
      make(id)
        .map((row) => JSON.stringify(row))
        .join('\n') + '\n',
      { mode: 0o600 },
    )
    return id
  }
  const list = (query = async () => []) => claudeHistory(cwd, { home, query })
  return { root, cwd, home, dir, first, label, file, add, list }
}

test('a Windows home written with forward slashes is the same home', { skip: process.platform !== 'win32' }, async (t) => {
  const { cwd, home, add } = await fixture(t)
  const hostId = await add()
  const rows = await claudeHistory(cwd, { home: home.replaceAll('\\', '/'), query: async () => [] })
  assert.deepEqual(rows.map((row) => row.hostId), [hostId])
  const settings = process.env.GARDEN_OFFICE_HOME
  t.after(() => (settings === undefined ? delete process.env.GARDEN_OFFICE_HOME : (process.env.GARDEN_OFFICE_HOME = settings)))
  process.env.GARDEN_OFFICE_HOME = home.replaceAll('\\', '/')
  const recent = conversationHistory('a'.repeat(24))
  const card = { provider: 'claude', hostId, folder: 'b'.repeat(24), name: 'Ivy', topic: '', model: '', seat: 1, at: 1 }
  await recent.remember(card)
  assert.deepEqual((await recent.list()).map((row) => row.name), ['Ivy'])
})

test('only explicit names in the exact Claude checkout qualify, with no message or tool content', async (t) => {
  const { cwd, first, label, add, list, dir } = await fixture(t)
  const hostId = await add((id) => [
    first(id),
    label(id, 'Obsolete'),
    { type: 'assistant', cwd, sessionId: id, message: { content: 'Do not use this' } },
    label(id, 'The coast'),
    { type: 'user', toolUseResult: label(id, 'Spoofed title') },
  ])
  const unnamed = await add((id) => [first(id), { type: 'ai-title', sessionId: id, aiTitle: 'AI text' }])
  await add((id) => [first(id), label(id, 'Hidden\u202e control')])
  const cleared = await add((id) => [first(id), label(id), label(id, '')])
  await add((id) => [first(id), label(randomUUID())])
  await add((id) => [first(id), label(id), { type: 'relocated', relocatedCwd: cwd }])
  for (const patch of [
    { cwd: cwd.replace(' ', '-') },
    { cwd: join(cwd, 'child') },
    { isSidechain: true },
    { agentId: 'a' },
    { sessionId: randomUUID() },
    { cwd: undefined },
  ])
    await add((id) => [{ ...first(id), ...patch }, label(id)])
  await mkdir(join(dir, 'subagents'))
  const other = await add()
  await rename(join(dir, other + '.jsonl'), join(dir, 'subagents', other + '.jsonl'))
  const rows = await list()
  assert.equal(rows.length, 3)
  assert.deepEqual(Object.keys(rows[0]).sort(), ['at', 'hostId', 'readOnly', 'stamp', 'title'])
  assert.equal(rows.find((row) => row.hostId === hostId).title, 'The coast')
  assert.equal(rows.find((row) => row.hostId === unnamed).title, '')
  assert.equal(rows.find((row) => row.hostId === cleared).title, '')
  assert.equal(rows[0].readOnly, false)
  assert.deepEqual(await list(), rows)
})

test('a chat stays listed after its agent changes folder, but only where it started', async (t) => {
  const { cwd, first, add, list } = await fixture(t)
  const at = (id, folder) => ({ ...first(id), cwd: folder })
  const moved = await add((id) => [first(id), at(id, join(cwd, 'web')), at(id, cwd)])
  await add((id) => [at(id, join(cwd, 'web')), first(id)])
  await add((id) => [first(id), at(id, 'web')])
  assert.deepEqual((await list()).map((row) => row.hostId), [moved])
})

test('the last recorded branch identifies a chat, and unusual values are dropped', async (t) => {
  const { first, add, list } = await fixture(t)
  const on = (id, gitBranch) => ({ ...first(id), gitBranch })
  const named = await add((id) => [on(id, 'main'), on(id, 'fix/calendar-overlap')])
  const spoofed = await add((id) => [
    { ...first(id), message: { role: 'user', content: 'text', gitBranch: 'from-a-message' } },
  ])
  for (const value of ['HEAD', '', 'a b', 'x\u202ey', '../up', 'a'.repeat(101), 7, null])
    await add((id) => [on(id, 'main'), on(id, value)])
  const rows = await list()
  assert.equal(rows.length, 10)
  assert.deepEqual(
    rows.filter((row) => row.branch).map((row) => [row.hostId, row.branch]),
    [[named, 'fix/calendar-overlap']],
  )
  assert.ok(rows.some((row) => row.hostId === spoofed))
})

test('a specific known thread can be reverified outside the most recent page', async (t) => {
  const { list, add, cwd, home } = await fixture(t)
  const all = []
  for (let i = 0; i < 35; i++) all.push(await add())
  const page = await list()
  assert.equal(page.length, 32)
  const hostId = all.find((id) => !page.some((card) => card.hostId === id))
  const query = async () => []
  const wanted = await claudeHistory(cwd, { home, query, hostId })
  assert.equal(wanted.length, 1)
  assert.equal(wanted[0].hostId, hostId)
  assert.deepEqual(await claudeHistory(cwd, { home, query, hostId: '../not-a-session' }), [])
})

test('unavailable or malformed writer status leaves all records read-only, and idle is still current', async (t) => {
  const { cwd, list, add } = await fixture(t)
  const id = await add()
  const other = await add()
  const rows = await list(async (folder) => {
    assert.equal(folder, cwd)
    return [{ cwd, sessionId: id, status: 'idle', kind: 'interactive' }]
  })
  assert.equal(rows.find((row) => row.hostId === id).readOnly, true)
  assert.equal(rows.find((row) => row.hostId === other).readOnly, false)
  for (const result of [null, {}, [{}], [{ sessionId: 'invalid' }], undefined]) {
    const all = await list(async () => {
      if (result === undefined) throw Error('CLI unavailable')
      return result
    })
    assert.equal(all.length, 2)
    assert.ok(all.every((row) => row.readOnly))
  }
})

test('bounded edge reads and physical identity reject truncated metadata, stale stamps, links and swaps', async (t) => {
  const { cwd, root, label, first, file, list, add } = await fixture(t)
  const id = await add((id) => [first(id), { type: 'tool', data: 'x'.repeat(500000) }, label(id)])
  const [card] = await list()
  assert.equal(card.hostId, id)
  await appendFile(file(id), JSON.stringify(label(id, 'New name')) + '\n')
  assert.notEqual((await list())[0].stamp, card.stamp)
  assert.deepEqual(
    await list(async () => {
      await appendFile(file(id), '{"type":')
      return []
    }),
    [],
  )
  assert.deepEqual(await list(), [])
  if (process.platform !== 'win32') {
    const linked = await add()
    await link(file(linked), join(root, 'second'))
    await symlink(file(linked), file(randomUUID()))
    const dup = await add()
    await writeFile(file(dup.toUpperCase()), '{}')
  }
  assert.deepEqual(await list(), [])
  await add()
  assert.deepEqual(
    await list(async () => {
      await rename(cwd, cwd + '-original')
      await mkdir(cwd)
      return []
    }),
    [],
  )
})

test('only reviewed single-session excerpts include text, excluding meta, tools and thinking', async (t) => {
  const { cwd, home, first, list, add } = await fixture(t)
  const hostId = await add((id) => [
    first(id),
    { ...first(id), isMeta: true },
    {
      ...first(id),
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [
          { type: 'thinking', text: 'hidden' },
          { type: 'tool_use', text: 'hidden' },
          { type: 'text', text: 'Visible' },
        ],
      },
    },
  ])
  assert.ok(!(await list())[0].messages)
  const [row] = await claudeHistory(cwd, { home, hostId, excerpt: true, query: async () => [] })
  assert.deepEqual(row.messages, [
    { type: 'user', text: 'Private prompt' },
    { type: 'text', text: 'Visible' },
  ])
})
