import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cloudSessions, sendResult } from '../lib/cloud-sessions.mjs'
import { cloudId, cloudList, cloudName } from '../public/contracts-cloud.js'
import { kiteTitle } from '../public/cloud-visits.js'

const id = 'session_01HJKLMNOPQRSTUVWXYZ'
const project = 'a'.repeat(24)

test('only a claude.ai session link or its ID is accepted', () => {
  for (const good of [
    id,
    ' ' + id + ' ',
    'claude.ai/code/' + id,
    `https://claude.ai/code/${id}?from=cli&m=0`,
    `https://claude.ai/code/${id}/#x`,
  ])
    assert.equal(cloudId(good), id, good)
  assert.equal(cloudId('cse_01HJKLMNOP'), 'cse_01HJKLMNOP')
  for (const bad of [
    '',
    null,
    7,
    '--help',
    'session_',
    'session_01 --model x',
    'session_01HJKLMNOP\nrm',
    'http://claude.ai/code/' + id,
    'https://claude.ai.example.org/code/' + id,
    'https://example.org/code/' + id,
    'https://claude.ai/chat/' + id,
    'https://claude.ai/code/../' + id,
    'https://name@claude.ai/code/' + id,
  ])
    assert.equal(cloudId(bad), undefined, String(bad))
  assert.equal(cloudName('  Tidy\u202e the\n beds ' + 'x'.repeat(99)).length, 40)
  assert.deepEqual(
    cloudList([{ id, name: '', at: 1 }, { id, name: 'Twice', at: 2 }, { id: 'x', at: 1 }, null]),
    [{ id, name: 'Cloud session', at: 1 }],
  )
  assert.equal(kiteTitle([]), undefined)
})

test('a message counts as sent only when Claude Code says so', () => {
  const said = (value, code = 1) => sendResult({ code, stdout: JSON.stringify(value) })
  assert.equal(said({ ok: true, session_id: id, url: 'x' }, 0), 'sent')
  assert.equal(said({ ok: false, error: 'Session not found: ' + id }), 'missing')
  assert.equal(
    said({ ok: false, error: 'cloud session x is archived and cannot accept new messages' }),
    'archived',
  )
  assert.equal(said({ ok: false, error: 'invalid session ID: must be a tagged ID' }), 'missing')
  assert.equal(said({ ok: false, error: 'busy' }), 'refused')
  assert.equal(sendResult({ code: 1, stdout: '' }), 'refused')
  // Cut short, or saying something new. It may have arrived.
  for (const result of [
    { code: null, stdout: '' },
    { code: 'ABORT_ERR', stdout: '' },
    { code: 0, stdout: 'Done' },
    { code: 0, stdout: '' },
    { code: 0, stdout: '{}' },
    { code: 0, stdout: 'null' },
  ])
    assert.equal(sendResult(result), 'uncertain')
})

test('saved sessions stay with their project, and a message goes only to one of them', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'garden-cloud-'))
  const before = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  t.after(async () => {
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
    await rm(home, { recursive: true })
  })
  const sent = []
  let release,
    supported = true,
    file = 'claude'
  const office = cloudSessions(project, {
    find: async () => file,
    check: async () => supported,
    run: (...args) => {
      sent.push(args)
      return new Promise((done) => (release = () => done({ code: 0, stdout: '{"ok":true}' })))
    },
  })
  assert.deepEqual(await office.request({ action: 'list' }), { status: 'ok', rows: [] })
  assert.equal((await office.request({ action: 'add', link: 'https://example.org' })).status, 'unreadable')
  const { rows } = await office.request({ action: 'add', link: 'https://claude.ai/code/' + id, name: 'Beds' })
  assert.deepEqual(
    rows.map((r) => [r.id, r.name]),
    [[id, 'Beds']],
  )
  assert.deepEqual((await cloudSessions('b'.repeat(24), {}).request({ action: 'list' })).rows, [])

  const message = { action: 'send', id, text: '--model x\nWater the beds' }
  const first = office.request(message)
  while (!sent.length) await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(await office.request(message), { status: 'busy' })
  release()
  assert.deepEqual(await first, { status: 'sent' })
  assert.deepEqual(sent, [['claude', id, message.text]])
  // Nothing anyone wrote is kept.
  const [name] = await readdir(join(home, 'cloud'))
  assert.doesNotMatch(await readFile(join(home, 'cloud', name), 'utf8'), /Water/)

  supported = false
  assert.equal((await office.request(message)).status, 'old')
  file = undefined
  assert.equal((await office.request(message)).status, 'absent')
  assert.equal((await office.request({ ...message, id: 'session_somebodyelse' })).status, 'changed')
  for (const bad of [
    {},
    { action: 'constructor' },
    { action: 'list', x: 1 },
    { ...message, text: '' },
    { ...message, id: 'claude.ai/code/' + id },
  ])
    await assert.rejects(office.request(bad), RangeError)
  assert.equal(sent.length, 1)

  await Promise.all(
    Array.from({ length: 11 }, (_, i) =>
      office.request({ action: 'add', link: 'session_0000000' + (100 + i) }),
    ),
  )
  assert.equal((await office.request({ action: 'add', link: 'session_onetoomany' })).status, 'full')
  assert.equal((await office.request({ action: 'remove', id })).rows.length, 11)
  // An unreadable file is left alone, never replaced with an empty one.
  await writeFile(join(home, 'cloud', name), '{')
  await assert.rejects(office.request({ action: 'add', link: id }))
  assert.equal(await readFile(join(home, 'cloud', name), 'utf8'), '{')
})
