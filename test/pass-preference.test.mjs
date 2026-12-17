import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { startServer } from '../server.mjs'
import { filterPrefs } from '../lib/preferences.mjs'
import { passPreference } from '../lib/pass-preference.mjs'
import { passChoice, preferredProvider } from '../public/pass-preference.js'

test('only known preferences in the live alternatives qualify for preselection', () => {
  assert.equal(preferredProvider('claude', ['copilot', 'claude']), 'claude')
  assert.equal(preferredProvider('codex', ['claude']), '')
  assert.equal(preferredProvider('unknown', ['unknown']), '')
  assert.equal(preferredProvider(null, ['copilot']), '')
  const choices = Object.fromEntries(Array.from({ length: 49 }, (_, i) => [digest(i), 'codex']))
  const { fallbacks } = filterPrefs({ fallbacks: { ...choices, Iris: 'claude', [digest(52)]: 'agent' } })
  assert.equal(Object.keys(fallbacks).length, 48)
  assert.equal(fallbacks[digest(0)], undefined)
  assert.equal(fallbacks[digest(1)], 'codex')
  assert.equal(fallbacks[digest(52)], undefined)
  assert.equal(fallbacks.Iris, undefined)
})

test('a failed preference write leaves the manual choice available and excludes private text', async () => {
  const source = { id: digest('visit'), turn: digest('turn'), name: 'Iris', checkpointNote: 'Private' }
  const fields = {
    provider: { value: 'codex', focus() {} },
    fallback: {},
    prefer: {},
    forget: {},
    preference: {},
  }
  const calls = []
  const choice = passChoice({
    source,
    field: (key) => fields[key],
    fresh: () => true,
    refresh: () => choice.sync(),
    request: async (route, options) => {
      assert.equal(route, 'api/pass-preference')
      calls.push(JSON.parse(options.body))
      if (calls.length > 1) throw Error('Disk is full')
      return { ok: true, json: async () => ({ provider: null }) }
    },
  })
  assert.equal(await choice.load(['codex', 'copilot']), '')
  choice.sync()
  await fields.prefer.onclick()
  const { id, turn } = source
  assert.deepEqual(calls, [
    { id, turn },
    { id, turn, provider: 'codex' },
  ])
  assert.equal(choice.saving, false)
  assert.equal(fields.provider.value, 'codex')
  assert.match(fields.preference.textContent, /unavailable/)
  assert.equal(fields.prefer.hidden, true)
  assert.equal(fields.forget.hidden, true)
})

test('a preference follows an inherited look until a later visit gets its own appearance', async () => {
  const keys = { id: digest('visit'), turn: digest('turn') }
  const previousCharacter = digest('original')
  const character = digest('new')
  const row = {
    ...keys,
    character,
    previousCharacter,
    provider: 'copilot',
    state: 'error',
    checkpoint: digest('completed'),
  }
  const chats = {
    request: async (body) => {
      assert.deepEqual(body, { action: 'status' })
      return { rows: [row] }
    },
  }
  const settings = { fallbacks: { [character]: 'codex', [previousCharacter]: 'claude' } }
  const prefs = { flush() {}, load: async () => settings }
  const read = () => passPreference(keys, chats, prefs)
  assert.deepEqual(await read(), { provider: 'claude' })
  row.state = 'idle'
  settings.studio = { cast: { ['chat:' + character]: {} } }
  assert.deepEqual(await read(), { provider: 'codex' })
  delete row.checkpoint
  assert.equal(await read(), undefined)
  row.hasReply = true
  row.team = 'a'
  assert.equal(await read(), undefined)
  delete row.team
  row.passPending = true
  assert.equal(await read(), undefined)
})

test('a project stores one opaque choice, checks the live turn, survives restart and forgets on request', async (t) => {
  const previous = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-preference-'))
  const home = (process.env.GARDEN_OFFICE_HOME = join(root, 'state'))
  const path = join(root, 'office')
  const other = join(root, 'neighbor')
  let app,
    opened = 0,
    sent = 0
  t.after(async () => {
    await app?.close()
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(path)
  await mkdir(other)
  const post = (data, route = 'pass-preference', header = route) =>
    fetch(app.url + 'api/' + route, {
      method: 'POST',
      headers: { origin: new URL(app.url).origin, 'x-garden': header, 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
  const action = async (action, data) => (await post({ action, ...data }, 'conversations')).json()
  async function launch(projectPath) {
    await app?.close()
    app = await startServer({
      projectPath,
      conversationAdapters: {
        find: async () => ({ file: 'mock', stamp: 'test' }),
        async open(provider, { emit }) {
          opened++
          emit({ type: 'ready', hostId: '7f33e508-1f82-418d-a4ad-13ba37018f8e' })
          return {
            async send() {
              sent++
              emit({ type: 'text', text: 'Private answer' })
              emit({ type: 'done' })
            },
            async close() {},
          }
        },
      },
    })
    const { confirm } = await action('preview', {
      provider: 'codex',
      tree: null,
      seat: 1,
      remember: false,
      name: 'Iris',
    })
    const { id } = await action('open', { confirm, trusted: true })
    const status = async () => (await action('status', { id })).view
    await action('send', { id, turn: (await status()).turn, text: 'Private prompt' })
    return { id, turn: (await status()).turn }
  }
  let keys = await launch(path)
  const save = { ...keys, provider: 'claude' }
  assert.deepEqual(await (await post(keys)).json(), { provider: null })
  for (const data of [
    null,
    { ...save, extra: 1 },
    { ...save, provider: 'codex' },
    { ...save, provider: 'unknown' },
  ])
    assert.equal((await post(data)).status, 400)
  assert.equal((await post(save, 'pass-preference', 'preferences')).status, 403)
  assert.equal((await post({ ...save, turn: digest('stale') })).status, 409)
  assert.deepEqual(await (await post(save)).json(), { provider: 'claude' })
  const file = join(home, 'studios', digest(path) + '.json')
  const disk = await readFile(file, 'utf8')
  const { character } = (await action('status', { id: keys.id })).view
  assert.deepEqual(JSON.parse(disk).fallbacks, { [character]: 'claude' })
  assert.doesNotMatch(disk, /Iris|7f33e508|Private/)
  assert.ok(!disk.includes(keys.id) && !disk.includes(keys.turn))
  assert.equal((await post({ fallbacks: { [character]: 'copilot' } }, 'preferences')).status, 200)
  assert.doesNotMatch(await (await fetch(app.url + 'api/preferences')).text(), /fallbacks|claude/)
  assert.equal(opened, 1)
  assert.equal(sent, 1)
  keys = await launch(other)
  assert.deepEqual(await (await post(keys)).json(), { provider: null })
  keys = await launch(path)
  assert.deepEqual(await (await post(keys)).json(), { provider: 'claude' })
  assert.deepEqual(await (await post({ ...keys, provider: null })).json(), { provider: null })
  assert.equal(JSON.parse(await readFile(file, 'utf8')).fallbacks, undefined)
  await writeFile(file, '{')
  assert.equal((await post({ ...keys, provider: 'claude' })).status, 500)
  assert.equal(await readFile(file, 'utf8'), '{')
})
