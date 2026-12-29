import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { conversationHistory, conversationKey } from '../lib/conversation-history.mjs'
import { digest } from '../observer/events.mjs'

async function fixture(t) {
  const home = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-recent-'))
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  t.after(async () => {
    if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = home
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  const project = digest(root)
  const card = {
    provider: 'claude',
    hostId: randomUUID(),
    folder: digest('folder'),
    name: 'Finch',
    model: '',
    seat: 1,
    at: Date.now(),
  }
  return { root, project, card, id: conversationKey(card) }
}

test('another office can read Recent while this one is saving it', async (t) => {
  const { project, card, id } = await fixture(t)
  const here = conversationHistory(project)
  const there = conversationHistory(project)
  await here.remember(card)
  let saving = true
  const saves = (async () => {
    for (let i = 0; i < 40; i++) await here.keep(id, i % 2 === 0)
  })().finally(() => (saving = false))
  let reads = 0
  while (saving) {
    assert.deepEqual((await there.list()).map((row) => row.id), [id])
    reads++
  }
  await saves
  assert.ok(reads > 10)
})

test('a damaged Recent file is still refused', async (t) => {
  const { root, project, card } = await fixture(t)
  const history = conversationHistory(project)
  await history.remember(card)
  await writeFile(join(root, 'state', 'conversations', project + '.json'), '[{"provider":"claude"}]')
  await assert.rejects(history.list(), RangeError)
  await writeFile(join(root, 'state', 'conversations', project + '.json'), 'not a list')
  await assert.rejects(history.list(), RangeError)
})
