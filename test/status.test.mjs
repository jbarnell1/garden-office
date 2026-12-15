import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { chmod, mkdir, mkdtemp, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { clearUpdates, publishUpdate, readUpdates } from '../observer/status.mjs'
import { readEvents } from '../observer/index.mjs'
import { startServer } from '../server.mjs'

const script = fileURLToPath(new URL('../observer/status.mjs', import.meta.url))
const run = promisify(execFile)
const enabled = { enabled: true }
const status = { seat: 1, kind: 'status', text: 'Mapping the gallery.' }
const request = { seat: 2, to: 1, kind: 'request', text: 'Can you review the room plan?' }

async function fixture(t) {
  const temp = await mkdtemp(join(tmpdir(), 'garden-updates-'))
  const home = join(temp, 'private')
  const project = join(temp, 'project with spaces')
  const other = join(temp, 'other')
  await mkdir(project)
  await mkdir(other)
  const oldHome = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  t.after(async () => {
    if (oldHome === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = oldHome
    await rm(temp, { recursive: true, force: true })
  })
  async function cli(args, env = {}) {
    const result = await run(process.execPath, [script, '--project', project, ...args], {
      env: { ...process.env, GARDEN_UPDATES: '', GARDEN_SEAT: '', ...env },
    })
    assert.equal(result.stderr, '')
    return JSON.parse(result.stdout)
  }
  return { home, project, other, cli }
}

test('updates require explicit opt-in and valid seat, target, kind and text', async (t) => {
  const { project, cli, home } = await fixture(t)
  await assert.rejects(cli(['--seat', '1', '--kind', 'status', '--text', 'Hello']), /opt-in/)
  await assert.rejects(cli(['--enable', '--seat', '2e1', '--inbox']), /seat/)
  await assert.rejects(cli(['--enable', '--seat', '1', '--text', 'Hello', '--inbox']))
  await assert.rejects(publishUpdate(project, status))
  for (const input of [
    null,
    [],
    { seat: '1' },
    { seat: 0 },
    { seat: 51 },
    { seat: 1.5 },
    { to: 1 },
    { to: 0 },
    { to: 99 },
    { to: null },
    { kind: 'review' },
    { kind: 'reply' },
    { kind: 'unknown' },
    { prompt: 'private' },
    { text: [] },
    { text: '  ' },
    { text: 'x'.repeat(281) },
    { text: 'one\ntwo' },
    { text: 'x\x1b' },
    { text: 'x\u202e' },
    { text: '\ud800' },
  ]) {
    const data = input === null || Array.isArray(input) ? input : { ...status, ...input }
    await assert.rejects(publishUpdate(project, data, enabled), RangeError)
  }
  assert.deepEqual(await readUpdates(project), [])
  await assert.rejects(stat(home), { code: 'ENOENT' })
})

test('concurrent CLI publishers survive with unique records, ordered non-destructive inboxes and project isolation', async (t) => {
  const { project, other, cli } = await fixture(t)
  const kinds = ['brief', 'review', 'deliver', 'request', 'reply']
  const results = await Promise.all(
    kinds.map((kind, i) =>
      cli(['--enable', '--seat', String(i + 2), '--kind', kind, '--to', '1', '--text', 'Update ' + i]),
    ),
  )
  await cli(['--enable', '--seat', '1', '--kind', 'status', '--text', 'Hello'])
  await cli(['--kind', 'reply', '--to', '2', '--text', 'Reply'], { GARDEN_SEAT: '1', GARDEN_UPDATES: '1' })
  const all = await readUpdates(project)
  assert.equal(all.length, 7)
  assert.equal(new Set(all.map((x) => x.id)).size, 7)
  assert.deepEqual(
    all.map((x) => x.at),
    all.map((x) => x.at).sort((a, b) => a - b),
  )
  const inbox = await cli(['--enable', '--seat', '1', '--inbox'])
  assert.deepEqual(new Set(inbox.map((u) => u.id)), new Set(results.map((u) => u.id)))
  assert.deepEqual(await cli(['--inbox'], { GARDEN_UPDATES: '1', GARDEN_SEAT: '1' }), inbox)
  assert.deepEqual(await readEvents(project), [])
  assert.deepEqual(await readUpdates(other), [])
  const survivor = await publishUpdate(other, status, enabled)
  assert.deepEqual(await cli(['--enable', '--clear']), { cleared: true })
  assert.deepEqual(await readUpdates(project), [])
  assert.deepEqual(await readUpdates(other), [survivor])
})

test('files are private, bounded, and expired or malformed updates never enter the feed', async (t) => {
  const { project, home } = await fixture(t)
  const created = await publishUpdate(project, { ...status, text: '  ' + '🍃'.repeat(280) + '  ' }, enabled)
  assert.equal(created.text, '🍃'.repeat(280))
  const folder = join(home, 'updates', (await readdir(join(home, 'updates')))[0])
  const file = join(folder, (await readdir(folder))[0])
  if (process.platform !== 'win32') {
    assert.equal((await stat(folder)).mode & 0o777, 0o700)
    assert.equal((await stat(file)).mode & 0o777, 0o600)
    await chmod(file, 0o644)
    assert.deepEqual(await readUpdates(project), [])
    await chmod(file, 0o600)
  }
  const old = join(folder, String(Date.now() - 43_200_001) + '-' + created.id + '.json')
  await rename(file, old)
  assert.deepEqual(await readUpdates(project), [])
  await assert.rejects(stat(old), { code: 'ENOENT' })
  await writeFile(file, JSON.stringify({ ...status, prompt: 'Do not disclose' }), { mode: 0o600 })
  await writeFile(file.replace('.json', '.part'), 'unfinished', { mode: 0o600 })
  assert.deepEqual(await readUpdates(project), [])
  await clearUpdates(project)
  for (let i = 0; i < 8; i++)
    await Promise.all(Array.from({ length: 16 }, () => publishUpdate(project, status, enabled)))
  assert.equal((await readUpdates(project)).length, 120)
  assert.equal((await readdir(folder)).length, 120)
})

test('local viewer to native CLI round trip, origin checks, validation and shared clear', async (t) => {
  const { project, cli } = await fixture(t)
  const app = await startServer({ projectPath: project })
  t.after(() => app.close())
  const origin = new URL(app.url).origin
  const url = app.url + 'api/updates'
  const headers = { origin, 'x-garden': 'update', 'content-type': 'application/json' }
  const post = (input, overrides = {}) =>
    fetch(url, {
      method: 'POST',
      headers: { ...headers, ...overrides },
      body: typeof input === 'string' ? input : JSON.stringify(input),
    })
  const data = { ...request, ...enabled }
  assert.deepEqual(await (await fetch(url)).json(), [])
  assert.equal((await fetch(origin + '/api/updates')).status, 403)
  assert.equal((await post(data, { origin: 'https://example.org' })).status, 403)
  assert.equal((await post(data, { 'x-garden': 'clear' })).status, 403)
  assert.equal((await post(request)).status, 403)
  assert.equal((await post('{')).status, 400)
  assert.equal((await post({ ...data, kind: 'deliver' })).status, 400)
  assert.equal((await post({ ...data, text: 'no\nnewlines' })).status, 400)
  assert.equal((await post({ ...data, prompt: 'private' })).status, 400)
  assert.equal((await post('x'.repeat(4097))).status, 413)
  const sent = await (await post(data)).json()
  assert.deepEqual(sent, { id: sent.id, at: sent.at, ...request })
  assert.deepEqual(await cli(['--enable', '--seat', '1', '--inbox']), [sent])
  await cli(['--enable', '--seat', '1', '--to', '2', '--kind', 'reply', '--text', '📚 I can take it.'])
  const feed = await (await fetch(url)).json()
  assert.equal(feed.length, 2)
  assert.equal(feed.at(-1).text, '📚 I can take it.')
  assert.equal(
    (await fetch(app.url + 'api/clear', { method: 'POST', headers: { origin, 'x-garden': 'clear' } })).status,
    200,
  )
  assert.deepEqual(await (await fetch(url)).json(), [])
})
