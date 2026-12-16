import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { filterPrefs } from '../lib/preferences.mjs'
import { startServer } from '../server.mjs'
import { chatKey } from '../public/codex-link.js'
import { codexDirectory } from '../public/codex.js'
import { createDemo } from '../scripts/pages-api.mjs'

test('only the exact chat receives a saved label or a link, even when Codex reuses its hook session', async (t) => {
  const previous = process.env.GARDEN_OFFICE_HOME
  const home = await realpath(await mkdtemp(join(tmpdir(), 'office-chats-')))
  process.env.GARDEN_OFFICE_HOME = home
  let app
  t.after(async () => {
    await app?.close()
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    await rm(home, { recursive: true, force: true })
  })
  const project = join(home, 'Juniper')
  await mkdir(project)
  const cwd = await realpath(project)
  const sessionId = randomUUID()
  let id = sessionId
  const inspect = async () => ({
    threads: [
      {
        id,
        sessionId,
        cwd,
        source: 'vscode',
        updatedAt: Math.floor(Date.now() / 1000),
        name: 'private title',
        preview: 'private preview',
      },
    ],
  })
  async function launch(enabled = true) {
    await app?.close()
    app = await startServer({
      projectPath: cwd,
      native: true,
      codex: enabled ? { binary: process.execPath, inspect } : undefined,
    })
  }
  const post = (body, action = 'chat-label', header = action) =>
    fetch(app.url + 'api/' + action, {
      method: 'POST',
      headers: { origin: new URL(app.url).origin, 'x-garden': header },
      body: JSON.stringify(body),
    })
  const listing = async () => (await post({}, 'codex')).json()
  await launch()
  const original = (await listing()).threads[0]
  const key = chatKey(original)
  const label = 'Window lighting'
  for (const body of [
    { key: id, label },
    { key, label: 'x'.repeat(33) },
    { key, label: 'a\u202eb' },
    { key, label, extra: true },
    { clear: true, key },
    null,
  ]) {
    assert.equal((await post(body)).status, 400)
  }
  assert.equal((await post({ key, label }, 'chat-label', 'codex')).status, 403)
  assert.equal((await post({ key: digest('unlisted'), label })).status, 409)
  assert.equal((await (await post({ key, label })).json()).threads[0].label, label)
  assert.equal(await app.resolveChat(key), 'codex://threads/' + sessionId)
  await post({ roles: ['review'] }, 'studio', 'preferences')
  await post({ chatLabels: { [key]: 'override' } }, 'preferences')
  const disk = await readFile(join(home, 'studios', digest(cwd) + '.json'), 'utf8')
  assert.equal(JSON.parse(disk).chatLabels[key], label)
  assert.ok(!disk.includes(sessionId))
  assert.doesNotMatch(disk, /private|preview|override/)
  await launch(false)
  assert.equal((await post({ key, label })).status, 405)
  assert.doesNotMatch(await (await fetch(app.url + 'api/preferences')).text(), /Window lighting|chatLabels/)
  await launch()
  assert.equal((await listing()).threads[0].label, label)
  id = randomUUID()
  assert.equal(await app.resolveChat(key), undefined)
  const fresh = (await listing()).threads[0]
  assert.equal(fresh.session, original.session)
  assert.notEqual(chatKey(fresh), key)
  assert.equal(fresh.label, undefined)
  assert.equal(await app.resolveChat(key), undefined)
  assert.equal(await app.resolveChat(chatKey(fresh)), 'codex://threads/' + id)
  assert.equal((await post({ key, label: 'stale' })).status, 409)
  assert.equal((await post({ clear: true })).status, 200)
  id = sessionId
  await launch()
  assert.equal((await listing()).threads[0].label, undefined)
})

test('a crowded directory keeps chat numbering, surfaces saved and seated rows, and folds earlier chats', () => {
  const threads = Array.from({ length: 24 }, (_, i) => ({ session: digest(i), at: Date.now() - i * 60000 }))
  threads[12].label = '<private>'
  const locate = (id) =>
    id === threads[20].session ? { seat: 1, p: { id, host: 'codex', name: 'Ivy' } } : undefined
  const html = codexDirectory({ threads }, locate, false)
  assert.doesNotMatch(html, /<private>/)
  assert.match(html, /Saved chats.*?At a desk.*?Ivy.*?Recent chats.*?Earlier chats · 20/s)
  assert.match(html, /Chat 24/)
  assert.equal(html.match(/data-chat=/g).length, 24)
  const chatLabels = Object.fromEntries(Array.from({ length: 55 }, (_, i) => [digest(i), 'Light ' + i]))
  const labels = filterPrefs({ chatLabels }).chatLabels
  assert.equal(Object.keys(labels).length, 48)
  assert.equal(labels[digest(0)], undefined)
})

test('the public morning demo keeps labels only in this tab and offers visits without return links', async () => {
  const open = () => createDemo(() => {}, true, true)
  const demo = await open()
  const view = async (api) => (await (await api('api/activity')).json()).desktop
  const key = (await view(demo)).threads[0].session
  const label = 'Morning review'
  await demo('api/chat-label', { method: 'POST', body: JSON.stringify({ key, label }) })
  const current = await view(demo)
  assert.equal(current.threads[0].label, label)
  assert.doesNotMatch(
    codexDirectory(current, () => {}, true),
    /data-chat=|codex:\/\//,
  )
  assert.equal((await view(await open())).threads[0].label, undefined)
})
