import assert from 'node:assert/strict'
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { providerModels } from '../lib/provider-models.mjs'

async function fixture(t) {
  const before = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-models-'))
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  t.after(async () => {
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
    await rm(root, { recursive: true, force: true })
  })
  return { file: join(root, 'state', 'models.json') }
}
const is = (opus) => ({ default: 'claude-' + opus, opus: 'claude-' + opus })

test('the first list is only a list, and a later version is news until somebody has seen it', async (t) => {
  const { file } = await fixture(t)
  const models = providerModels()
  await models.ready()
  assert.deepEqual(models.lists(), {})
  assert.equal(await models.report('claude', ['opus', 'haiku'], is('opus-5-5')), true)
  assert.deepEqual(models.news(), [])
  assert.deepEqual(models.lists(), { claude: ['opus', 'haiku'] })
  assert.equal(await models.report('claude', ['opus', 'haiku'], is('opus-5-5')), false)
  await models.report('claude', ['opus', 'haiku', 'claude-opus-5-5'], is('opus-5-6'))
  const [item, ...rest] = models.news()
  assert.equal(item.model, 'claude-opus-5-6')
  assert.deepEqual(rest, [])
  assert.ok(models.arrived('claude', 'claude-opus-5-6'))
  assert.ok(models.familiar('claude', 'claude-opus-5-5') && !models.familiar('claude', 'claude-opus-5-6'))
  // Another window or the next day.
  const next = providerModels()
  await next.ready()
  assert.deepEqual(next.news(), models.news())
  await next.seen(item.id)
  assert.deepEqual(next.news(), [])
  assert.ok(next.arrived('claude', 'claude-opus-5-6'))
  assert.ok(!/displayName|description/.test(await readFile(file, 'utf8')))
})

test('an older or returning model is not news, and only the latest of a family is', async (t) => {
  await fixture(t)
  const models = providerModels()
  await models.report('codex', ['gpt-5.4'])
  await models.report('codex', ['gpt-5.4', 'gpt-5.2'])
  assert.deepEqual(models.news(), [])
  await models.report('codex', ['gpt-5.6', 'gpt-5.5', 'gpt-5.4'])
  assert.deepEqual(
    models.news().map((n) => n.model),
    ['gpt-5.6'],
  )
  await models.report('codex', ['gpt-5.7'])
  assert.deepEqual(
    models.news().map((n) => n.model),
    ['gpt-5.7'],
  )
  await models.report('codex', [])
  assert.deepEqual(models.lists(), { codex: ['gpt-5.7'] })
})

test('a damaged file is never trusted or fatal', async (t) => {
  const { file } = await fixture(t)
  await providerModels().report('copilot', ['a-1'])
  await writeFile(file, JSON.stringify({ copilot: { models: ['a-1', '--bad', { x: 1 }], known: 'a', news: [{ model: 'a-2' }, { model: '../x', at: 5 }] }, other: { models: ['b'] } }))
  const models = providerModels()
  await models.ready()
  assert.deepEqual(models.lists(), { copilot: ['a-1'] })
  assert.deepEqual(models.news(), [])
  assert.throws(() => models.seen('nope'), RangeError)
})
