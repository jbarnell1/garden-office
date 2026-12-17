import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { startServer } from '../server.mjs'
import { digest } from '../observer/events.mjs'
import { teamRecovery } from '../lib/team-recovery.mjs'
import { recoveryPanel } from '../public/team-planner.js'

const plan = {
  action: 'preview',
  goal: 'Private goal',
  context: 'Private handoff',
  members: [
    { name: 'Juniper', role: 'Private lead', provider: 'codex', tree: null, seat: 3 },
    { name: 'Poppy', role: 'Private specialist', provider: 'claude', tree: null, seat: 2 },
    { name: 'Moss', role: 'Private reviewer', provider: 'copilot', tree: null, seat: 12 },
  ],
  turns: 7,
  minutes: 5,
}
const status = { action: 'status' }
const approve = (confirm) => ({ action: 'start', trusted: true, confirm })

async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'team-recovery-'))
  const root = join(base, 'workspace')
  const home = join(base, 'private')
  await mkdir(root)
  const project = digest(root)
  const path = join(home, 'residents', project, 'team-summary.json')
  const old = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  const turns = [],
    launches = []
  let app
  t.after(async () => {
    await app?.close()
    if (old === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = old
    await rm(base, { recursive: true, force: true, maxRetries: 3 })
  })
  const adapters = {
    find: async (provider) => ({ file: 'private-binary-' + provider, stamp: 'fixture' }),
    async open(provider, { emit }) {
      launches.push(provider)
      emit({ type: 'ready', hostId: randomUUID() })
      return {
        async send(text) {
          turns.push({ text, emit })
        },
        async close() {},
        async interrupt() {
          emit({ type: 'done' })
        },
      }
    },
  }
  async function restart() {
    await app?.close()
    app = await startServer({ projectPath: root, conversationAdapters: adapters })
  }
  async function call(body) {
    const res = await fetch(app.url + 'api/team', {
      method: 'POST',
      headers: { origin: new URL(app.url).origin, 'x-garden': 'team', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    assert.equal(res.status, 200)
    return res.json()
  }
  async function turn(index) {
    for (let i = 0; !turns[index] && i < 300; i++) await delay(20)
    assert.ok(turns[index])
    return (to) => {
      const { emit, text } = turns[index]
      const gardenOffice = /"gardenOffice" must equal "([a-f0-9]{24})"/.exec(text)?.[1]
      const footer =
        to === undefined
          ? ''
          : '\n' + JSON.stringify({ gardenOffice, requests: [{ to, text: 'Private question' }] })
      emit({ type: 'text', text: 'Private return' + footer })
      emit({ type: 'done' })
    }
  }
  await restart()
  return { call, restart, turn, turns, launches, path, root, home, project }
}

test('a restart during review preserves only verified desks and leaves all sends uncertain', async (t) => {
  const { call, restart, turn, turns, launches, path } = await fixture(t)
  const { confirm } = await call(plan)
  assert.deepEqual(await call(status), { status: 'ok' })
  const { team } = await call(approve(confirm))
  const lead = await turn(0)
  assert.equal(JSON.parse(await readFile(path, 'utf8')).summary.incomplete, true)
  lead(2)
  await turn(1)
  await restart()
  const { recovery } = await call(status)
  assert.equal(recovery.review, 'requested')
  assert.equal(recovery.leadReplied, false)
  assert.equal(recovery.incomplete, true)
  assert.deepEqual(recovery.members, [
    { seat: 3, role: 'Lead', provider: 'codex', returned: false },
    { seat: 2, role: 'Specialist', provider: 'claude', returned: false },
    { seat: 12, role: 'Independent reviewer', provider: 'copilot', returned: false },
  ])
  const raw = await readFile(path, 'utf8')
  assert.doesNotMatch(raw, /private|Juniper|Poppy|Moss|context|goal|grants|nonce|token|tree|events|hostId/i)
  assert.ok(!raw.includes(confirm) && !raw.includes(team.id))
  assert.deepEqual((await call(status)).recovery, recovery)
  assert.equal((await call({ action: 'resume', id: team.id })).status, 'changed')
  assert.equal((await call(approve(confirm))).status, 'expired')
  assert.equal((await call(approve(recovery.version))).status, 'expired')
  const panel = recoveryPanel(recovery)
  assert.match(panel, /uncertain/)
  assert.match(panel, /Draft a fresh plan/)
  assert.doesNotMatch(panel, /data-start|data-control|data-trust|Private/)
  const preview = await call(plan)
  assert.equal((await call({ ...approve(preview.confirm), trusted: false })).status, 'expired')
  assert.deepEqual(launches, ['codex', 'copilot'])
  assert.equal(turns.length, 2)
  const fresh = await call(approve((await call(plan)).confirm))
  assert.ok(fresh.team && fresh.team.id !== team.id)
  await turn(2)
  assert.equal(turns.length, 3)
})

test('confirmed replies survive immediate close and stale removal cannot erase another run', async (t) => {
  const { call, restart, turn, turns } = await fixture(t)
  await call(approve((await call(plan)).confirm))
  const ask = await turn(0)
  ask(2)
  const review = await turn(1)
  review()
  const answer = await turn(2)
  answer()
  await restart()
  const { recovery } = await call(status)
  assert.equal(recovery.review, 'returned')
  assert.equal(recovery.leadReplied, true)
  assert.equal(recovery.incomplete, false)
  assert.deepEqual(
    recovery.members.map((m) => m.returned),
    [true, false, true],
  )
  assert.match(recoveryPanel(recovery), /Reviewer replied/)
  assert.equal((await call({ action: 'forget', version: digest('old') })).status, 'changed')
  const current = await call(plan)
  assert.equal((await call({ action: 'forget', version: recovery.version })).status, 'ok')
  assert.equal((await call(approve(current.confirm))).status, 'expired')
  await restart()
  assert.deepEqual(await call(status), { status: 'ok' })
  assert.equal(turns.length, 3)
})

test('partial writes, foreign records and replaced folders fail closed without dispatch', async (t) => {
  const { call, path, root, home, project, launches } = await fixture(t)
  const store = teamRecovery({ root, project, home })
  const journal = await store.begin(plan)
  const previous = await store.read()
  const raw = await readFile(path, 'utf8')
  const bad = JSON.parse(raw)
  bad.summary.members[1].role = 'Private text'
  for (const broken of ['{', JSON.stringify(bad), raw.replace(project, digest('foreign'))]) {
    await writeFile(path, broken)
    assert.deepEqual(await call(status), { status: 'ok', recoveryUnavailable: true })
    assert.equal((await call(plan)).status, 'changed')
    assert.equal(await readFile(path, 'utf8'), broken)
  }
  await writeFile(path, raw)
  const { confirm } = await call(plan)
  const newer = await store.begin(plan, previous.version)
  journal.record({ returned: new Set([0]), leadReplied: true, review: 'none', incomplete: false })
  await journal.finish()
  assert.ok(journal.failed)
  assert.equal((await call(approve(confirm))).status, 'changed')
  assert.equal((await store.read()).recovery.leadReplied, false)
  await rename(root, root + '-old')
  await mkdir(root)
  assert.deepEqual(await call(status), { status: 'ok', recoveryUnavailable: true })
  await assert.rejects(newer.clear())
  assert.deepEqual(launches, [])
})
