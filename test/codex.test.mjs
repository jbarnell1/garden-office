import test from 'node:test'
import assert from 'node:assert/strict'
import { realpath, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { startServer } from '../server.mjs'
import { sessionKey } from '../observer/events.mjs'
import { hookConfig } from '../observer/index.mjs'
import { checkoutHooks, hookCheck } from '../public/hook-check.js'
import { projectKey } from '../observer/project.mjs'
import { codexReader, codexUsage, threadDirectory } from '../lib/codex.mjs'
import { validDestination } from '../public/codex-link.js'
import { codexThread, codexDirectory } from '../public/codex.js'
import { usageText } from '../public/peek.js'
import { createDemo } from '../scripts/pages-api.mjs'

const now = 1800000000000
const root = process.cwd()
const project = '1'.repeat(24)
const id = randomUUID(),
  other = randomUUID()
const thread = {
  id,
  cwd: root,
  source: 'vscode',
  updatedAt: now / 1000,
  model: 'gpt-5',
  name: 'private',
  preview: 'private',
  path: 'private',
  turns: ['private'],
}
const roots = new Map([[process.platform === 'win32' ? root.toLowerCase() : root, { project }]])
const primary = { windowDurationMins: 10080, usedPercent: 32, resetsAt: now / 1000 + 86000 }
const limits = {
  rateLimitsByLimitId: { codex: { limitId: 'codex', primary, credits: { secret: 'private' } } },
}

test('only recent local Codex chats in the exact checkout enter the directory', () => {
  const list = (rows) => threadDirectory(rows, roots, now)
  const session = sessionKey(project, 'codex', id)
  assert.deepEqual(list([thread]).get(session).item, { session, at: now, model: 'gpt-5' })
  for (const change of [
    { cwd: join(root, 'nested') },
    { source: { subAgent: {} } },
    { source: 'cloud' },
    { ephemeral: true },
    { id: 'new' },
    { sessionId: 'bad' },
    { updatedAt: now / 1000 + 1 },
    { updatedAt: now / 1000 - 8 * 86400 },
  ])
    assert.equal(list([{ ...thread, ...change }]).size, 0)
  assert.equal(list([thread, { ...thread, id: other, sessionId: id }]).size, 0)
  assert.equal(
    list([{ ...thread, model: 'private', sessionId: other }]).get(sessionKey(project, 'codex', other)).item
      .model,
    undefined,
  )
})

test('Codex shared limits use the actual duration, expire and never imply context remaining', () => {
  const m = codexUsage(limits, now)
  assert.deepEqual(m, { windowMinutes: 10080, used: 32, resetsAt: primary.resetsAt * 1000, at: now })
  assert.match(usageText(m, now), /^Shared 7d limit 32% used · Resets /)
  assert.equal(usageText(m, now + 300000), undefined)
  assert.equal(codexUsage({ rateLimits: { limitId: 'other', primary } }, now), undefined)
  for (const change of [
    { usedPercent: -1 },
    { usedPercent: 101 },
    { windowDurationMins: 0 },
    { resetsAt: now / 1000 },
    { resetsAt: 'private' },
  ])
    assert.equal(
      codexUsage({ rateLimits: { limitId: 'codex', primary: { ...primary, ...change } } }, now),
      undefined,
    )
  const secondary = { windowDurationMins: 15, usedPercent: 0 }
  assert.equal(
    usageText(codexUsage({ rateLimits: { limitId: 'codex', secondary } }, now), now),
    'Shared 15m limit 0% used',
  )
})

test('desktop matching uses host, project session and checkout including the parent of a helper', () => {
  const chat = { session: 'abc', worktree: 'w', at: now }
  const desktop = { threads: [chat] }
  const p = { id: 'abc', host: 'codex', worktree: 'w', name: '<private>' }
  assert.equal(codexThread(desktop, p), chat)
  assert.equal(codexThread(desktop, { ...p, id: 'helper', parent: p.id }), chat)
  for (const change of [{ worktree: 'other' }, { id: 'other' }, { host: 'claude' }])
    assert.equal(codexThread(desktop, { ...p, ...change }), undefined)
  const html = codexDirectory(desktop, () => ({ p, seat: 1 }), true, now)
  assert.match(html, /data-visit=/)
  assert.doesNotMatch(html, /data-chat=|<private>|codex:\/\//)
  assert.equal(validDestination('codex://threads/' + id), true)
  for (const dest of [
    'codex://threads/new',
    'codex://settings',
    'codex://threads/' + id + '?prompt=bad',
    'https://example.org',
  ])
    assert.equal(validDestination(dest), false)
})

test('hook registration stays within each selected checkout and counts distinct event types', async (t) => {
  const path = await realpath(await mkdtemp(join(tmpdir(), 'garden-linked-')))
  t.after(() => rm(path, { recursive: true, force: true }))
  async function listing(cwd) {
    const config = await hookConfig(cwd, 'codex')
    const hooks = Object.entries(config.hooks).map(([name, groups]) => ({
      eventName: name[0].toLowerCase() + name.slice(1),
      command: groups[0].hooks[0].command,
      timeoutSec: 3,
      async: true,
      enabled: true,
      trustStatus: 'untrusted',
    }))
    return { cwd, hooks }
  }
  const home = await listing(root)
  const other = await listing(path)
  const count = home.hooks.length
  other.hooks[0].enabled = false
  other.hooks[1].async = false
  other.hooks[2].timeoutSec = 4
  other.hooks[3] = home.hooks[3]
  other.hooks.push(other.hooks[4])
  other.hooks.push({ ...other.hooks[4], eventName: 'private-unrelated', command: 'private-command' })
  const unrelated = { cwd: join(root, 'private'), hooks: home.hooks }
  const primary = 'a'.repeat(24)
  const secondary = 'b'.repeat(24)
  const reader = codexReader(
    {
      binary: process.execPath,
      inspect: async () => ({ threads: [], hooks: [other, unrelated, home] }),
    },
    {
      sources: async () => [
        { path: root, row: { id: primary, current: true } },
        { path, row: { id: secondary } },
      ],
    },
  )
  t.after(() => reader.close())
  const desktop = await reader.snapshot(true)
  const first = checkoutHooks(desktop, primary)
  const linked = checkoutHooks(desktop, secondary)
  assert.equal(first.pending, count)
  assert.equal(hookCheck(first).complete, true)
  assert.match(hookCheck(first).detail, /awaiting review in Codex Settings/)
  const { checks, ...totals } = linked
  assert.deepEqual(totals, {
    worktree: secondary,
    found: count - 3,
    pending: count - 4,
    disabled: 1,
    repeated: 1,
    expected: count,
  })
  const names = Object.keys((await hookConfig(root, 'codex')).hooks)
  assert.deepEqual(
    first.checks,
    names.map((name) => ({ name, state: 'pending', repeated: false })),
  )
  assert.deepEqual(
    checks,
    names.map((name, index) => ({
      name,
      state: index === 0 ? 'disabled' : index <= 3 ? 'unmatched' : 'pending',
      repeated: index === 4,
    })),
  )
  assert.equal(hookCheck(linked).complete, false)
  assert.match(hookCheck(linked).detail, /1 disabled.*multiple entries/)
  assert.equal(checkoutHooks(desktop), undefined)
  assert.equal(checkoutHooks(desktop, 'unknown'), undefined)
  assert.equal(desktop.linkedHooks.length, 1)
  assert.doesNotMatch(JSON.stringify(desktop), /private|command|capture|garden-linked-|cwd|eventName/)
  assert.match(
    codexDirectory(desktop, () => {}, false),
    /data-act="connect"/,
  )
  assert.doesNotMatch(
    codexDirectory(desktop, () => {}, true),
    /data-act="connect"|awaiting review/,
  )
})

test('unavailable or ambiguous hook listings leave recent chats usable without a status claim', async () => {
  const entry = { cwd: root, hooks: [] }
  for (const hooks of [
    undefined,
    [entry, entry],
    [{ cwd: root, hooks: {} }],
    [{ cwd: join(root, 'nested'), hooks: [] }],
  ]) {
    const reader = codexReader(
      {
        binary: process.execPath,
        inspect: async () => ({
          threads: [{ ...thread, updatedAt: Math.floor(Date.now() / 1000) }],
          hooks,
        }),
      },
      { sources: async () => [{ path: root }] },
    )
    const result = await reader.snapshot(true)
    assert.equal(result.threads.length, 1)
    assert.equal(hookCheck(result.hooks), undefined)
    reader.close()
  }
})

test('the morning demo shows sample Codex data and cannot resolve a chat link', async () => {
  const demo = await createDemo(() => {}, true, true)
  const { desktop } = await (await demo('api/activity')).json()
  assert.equal(desktop.threads.length, 3)
  assert.equal(
    (
      await demo('api/codex', {
        method: 'POST',
        body: JSON.stringify({ session: desktop.threads[0].session }),
      })
    ).status,
    404,
  )
})

test('a disconnected checkout invalidates any pending Codex response', async () => {
  let finish
  const reader = codexReader(
    { binary: process.execPath, inspect: () => new Promise((ok) => (finish = ok)) },
    { sources: async () => [{ path: root }] },
  )
  const first = await reader.snapshot()
  assert.equal(first.loading, true)
  const fetching = reader.snapshot(true)
  await new Promise((ok) => setImmediate(ok))
  reader.reset()
  finish({ threads: [{ ...thread, updatedAt: Math.floor(Date.now() / 1000) }] })
  assert.deepEqual(await fetching, { loading: true })
  assert.equal(await reader.link(sessionKey(await projectKey(root), 'codex', id)), undefined)
})

test('only a same-origin action can exchange an observed session for a fresh, fixed destination', async (t) => {
  const path = await realpath(await mkdtemp(join(tmpdir(), 'garden-codex-')))
  let calls = 0,
    archived = false
  const inspect = async (binary, paths, readLimits) => {
    assert.deepEqual(paths, [path])
    assert.equal(readLimits, false)
    calls++
    return {
      threads: archived ? [] : [{ ...thread, cwd: path, updatedAt: Math.floor(Date.now() / 1000) }],
      limits,
    }
  }
  const app = await startServer({ projectPath: path, codex: { binary: process.execPath, inspect } })
  t.after(async () => {
    await app.close()
    await rm(path, { recursive: true, force: true })
  })
  const post = (body, origin = new URL(app.url).origin) =>
    fetch(app.url + 'api/codex', {
      method: 'POST',
      headers: { Origin: origin, 'X-Garden': 'codex' },
      body: JSON.stringify(body),
    })
  assert.equal((await post({}, 'https://example.org')).status, 403)
  assert.equal((await post({ session: id })).status, 400)
  assert.equal((await post({ session: '1'.repeat(24) })).status, 409)
  assert.equal(calls, 0)
  const result = await (await post({})).json()
  const session = sessionKey(await projectKey(path), 'codex', id)
  assert.equal(result.threads[0].session, session)
  for (const forbidden of [id, 'private', 'usage', 'turns', 'preview', path])
    assert.ok(!JSON.stringify(result).includes(forbidden))
  assert.equal((await post({ session, url: 'bad' })).status, 400)
  assert.deepEqual(await (await post({ session })).json(), { url: 'codex://threads/' + id })
  archived = true
  assert.equal((await post({ session })).status, 409)
  assert.equal(calls, 3)
})

test('closing a project aborts only its reader and stops queued refreshes', async () => {
  let token,
    calls = 0
  const reader = codexReader(
    {
      binary: process.execPath,
      inspect: async (binary, paths, limits, signal) => {
        calls++
        token = signal
        return new Promise((resolve) =>
          signal.addEventListener('abort', () => resolve({ threads: [] }), { once: true }),
        )
      },
    },
    { sources: async () => [{ path: root }] },
  )
  assert.deepEqual(await reader.snapshot(), { loading: true })
  const queued = reader.snapshot(true)
  reader.close()
  assert.equal(token.aborted, true)
  assert.deepEqual(await queued, { unavailable: true })
  assert.deepEqual(await reader.snapshot(), { unavailable: true })
  assert.equal(calls, 1)
})

test('the native shell keeps verified destinations outside the renderer and discards them on close', async (t) => {
  const cwd = await realpath(root)
  const inspect = async () => ({ threads: [{ ...thread, cwd, updatedAt: Math.floor(Date.now() / 1000) }] })
  const app = await startServer({
    projectPath: cwd,
    codex: { binary: process.execPath, inspect },
    native: true,
  })
  t.after(() => app.close())
  const post = (body) =>
    fetch(app.url + 'api/codex', {
      method: 'POST',
      headers: { Origin: new URL(app.url).origin, 'X-Garden': 'codex' },
      body: JSON.stringify(body),
    })
  const list = await (await post({})).json()
  const session = list.threads[0].session
  assert.equal(JSON.stringify(list).includes(id), false)
  assert.equal((await post({ session })).status, 403)
  assert.equal(await app.resolveChat(id), undefined)
  assert.equal(await app.resolveChat(session), 'codex://threads/' + id)
  await app.close()
  assert.equal(await app.resolveChat(session), undefined)
})

test('the reader is opt-in, requires an explicit folder and tolerates a missing binary', async (t) => {
  await assert.rejects(startServer({ codex: { binary: process.execPath } }), RangeError)
  await assert.rejects(startServer({ projectPath: root, codex: { binary: 'codex' } }), RangeError)
  const app = await startServer({ projectPath: root })
  t.after(() => app.close())
  assert.equal((await fetch(app.url + 'api/codex')).status, 404)
  const reader = codexReader(
    { binary: join(root, 'nonexistent-codex-binary') },
    { sources: async () => [{ path: root }] },
  )
  assert.deepEqual(await reader.snapshot(true), { unavailable: true })
})
