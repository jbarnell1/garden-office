import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdir, mkdtemp, realpath, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServer } from '../server.mjs'
import { digest } from '../observer/events.mjs'

async function fixture(t, sharedThread) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-conversation-folders-'))
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(base, 'private')
  const root = join(base, 'project')
  const other = join(base, 'sibling')
  await mkdir(root)
  await mkdir(other)
  const launches = [],
    messages = []
  let beforeFind, onSend
  const conversationAdapters = {
    async find(provider) {
      await beforeFind?.()
      return { file: 'example-' + provider, stamp: 'fixture' }
    },
    async open(provider, { cwd, emit, resumeId, team }) {
      const hostId = resumeId || sharedThread || randomUUID()
      launches.push({ cwd, provider, hostId, team, resumeId })
      emit({ type: 'ready', hostId })
      return {
        async close() {},
        async send(text) {
          messages.push(text)
          if (onSend) return onSend(text, emit)
          emit({ type: 'text', text: 'Sample reply' })
          emit({ type: 'done' })
        },
      }
    },
  }
  const services = new Set()
  let app
  async function restart(native = true, projectPath = root) {
    await app?.close()
    app = await startServer({ projectPath, native, conversationAdapters })
  }
  async function secondOffice() {
    const service = await startServer({ projectPath: other, native: true, conversationAdapters })
    services.add(service)
    return (body) => post(body, 'conversations', 200, service)
  }
  t.after(async () => {
    await app?.close()
    for (const service of services) await service.close()
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    await rm(base, { recursive: true, force: true, maxRetries: 3 })
  })
  await restart()
  async function post(body, route = 'conversations', status = 200, service = app) {
    const response = await fetch(service.url + 'api/' + route, {
      method: 'POST',
      headers: { origin: new URL(service.url).origin, 'x-garden': route, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    assert.equal(response.status, status)
    if (response.ok) return response.json()
  }
  const choose = (remember = false) => app.workspaces.connect(other, remember, () => true)
  const remove = (id) => app.workspaces.disconnect(id, () => true)
  const preview = (tree, opts = {}) => post({ ...plan, tree, ...opts })
  const open = (confirm, trusted = true) => post({ action: 'open', confirm, trusted })
  const catalog = () => post({ action: 'catalog' })
  return {
    post,
    choose,
    remove,
    preview,
    open,
    restart,
    secondOffice,
    catalog,
    messages,
    launches,
    other,
    root,
    onSend(callback) {
      onSend = callback
    },
    onFind(callback) {
      beforeFind = callback
    },
    get app() {
      return app
    },
  }
}

const plan = { action: 'preview', name: 'Lark', provider: 'codex', remember: false, seat: 1 }

function teamProposal(tree, extra = {}) {
  return {
    action: 'preview',
    goal: 'Check the sample and request review',
    context: '',
    turns: 5,
    minutes: 5,
    members: [
      { seat: 2, name: 'Maya', provider: 'codex', role: 'Lead', tree: null },
      {
        seat: 3,
        name: 'Kai',
        provider: 'claude',
        role: 'Independent reviewer',
        tree,
        workspace: true,
        ...extra,
      },
    ],
  }
}

async function until(check) {
  for (let i = 0; i < 150; i++) {
    const result = await check()
    if (result) return result
    await delay(20)
  }
  assert.fail('Timed out waiting for the simulated assignment.')
}

function askForReview(text, emit) {
  const gardenOffice = /"gardenOffice" must equal "([0-9a-f]{24})"/.exec(text)?.[1]
  assert.ok(gardenOffice)
  const requests = [{ to: 1, text: 'Review the sample with your evidence' }]
  emit({ type: 'text', text: 'Ready for review.\n' + JSON.stringify({ gardenOffice, requests }) })
  emit({ type: 'done' })
}

test('manual team grant cannot import a path, auto-placement, existing chat or stale assignment', async (t) => {
  const f = await fixture(t)
  const { id } = await f.choose()
  for (const invalid of [
    teamProposal(null),
    teamProposal(f.other),
    teamProposal(id, { workspace: 'yes' }),
    teamProposal(id, { autoTree: true, autoBranch: 'test', autoHead: 'b'.repeat(40) }),
    teamProposal(id, { resume: 'b'.repeat(24) }),
  ])
    await f.post(invalid, 'team', 400)
  const proposal = await f.post(teamProposal(id), 'team')
  assert.equal(proposal.status, 'ok')
  assert.deepEqual(
    proposal.locations.map((row) => row.folder),
    [f.root, f.other],
  )
  assert.equal(proposal.locations[1].workspace, true)
  const start = (confirm) => f.post({ action: 'start', confirm, trusted: true }, 'team')
  assert.equal((await f.remove(id)).status, 'ok')
  const replacement = await f.choose()
  assert.equal((await start(proposal.confirm)).status, 'folderChanged')
  assert.equal((await start(proposal.confirm)).status, 'expired')
  const next = await f.post(teamProposal(replacement.id), 'team')
  await rename(f.other, f.other + '-before')
  await mkdir(f.other)
  assert.equal((await start(next.confirm)).status, 'folderChanged')
  assert.deepEqual(f.launches, [])
})

test('approved team opens fresh adapters in the chosen roots, protecting pending and active links', async (t) => {
  const f = await fixture(t)
  const { id } = await f.choose(true)
  const personal = await f.open((await f.preview(id, { remember: true })).confirm)
  assert.equal(personal.status, 'ok')
  await f.post({ action: 'close', id: personal.id })
  const proposal = await f.post(teamProposal(id), 'team')
  let review
  f.onSend((text, emit) => {
    if (f.messages.length === 1) {
      review = () => askForReview(text, emit)
      return
    }
    emit({
      type: 'text',
      text: f.messages.length === 2 ? 'Independent check completed.' : 'Review returned.',
    })
    emit({ type: 'done' })
  })
  const started = await f.post({ action: 'start', confirm: proposal.confirm, trusted: true }, 'team')
  assert.equal(started.status, 'ok')
  await until(() => review)
  assert.equal((await f.remove(id)).status, 'busy')
  assert.equal(f.launches.length, 2)
  review()
  const status = async () => (await f.post({ action: 'status' }, 'team')).team
  await until(async () => (await status()).evidence.leadReplied)
  assert.equal((await status()).evidence.review, 'returned')
  assert.deepEqual(
    f.launches.map(({ cwd, team }) => [cwd, team]),
    [
      [f.other, false],
      [f.root, true],
      [f.other, true],
    ],
  )
  assert.equal(f.launches[2].resumeId, undefined)
  assert.notEqual(f.launches[2].hostId, f.launches[0].hostId)
  assert.equal(f.messages.length, 3)
  for (const text of f.messages) {
    assert.match(text, /Member indices map to folder groups as follows\. 0=1, 1=2/)
    assert.ok(!text.includes(f.root) && !text.includes(f.other) && !text.includes(id))
  }
  const reviewer = (await status()).members[1]
  assert.equal((await f.post({ action: 'review', id: reviewer.id })).status, 'unavailable')
  assert.equal((await f.remove(id)).status, 'busy')
  await f.post({ action: 'stop', id: started.team.id }, 'team')
  await until(async () => (await status()).finished)
  assert.equal((await f.remove(id)).status, 'ok')
})

test('a queued teammate cannot open a replacement checkout after the lead has started', async (t) => {
  const f = await fixture(t)
  const { id } = await f.choose(true)
  let review
  f.onSend((text, emit) => {
    review = () => askForReview(text, emit)
  })
  const { confirm } = await f.post(teamProposal(id), 'team')
  const started = await f.post({ action: 'start', confirm, trusted: true }, 'team')
  await until(() => review)
  await rename(f.other, f.other + '-before')
  await mkdir(f.other)
  review()
  await until(async () => (await f.post({ action: 'status' }, 'team')).team.evidence.incomplete)
  assert.equal(f.messages.length, 1)
  assert.equal(f.launches.length, 1)
  await f.post({ action: 'stop', id: started.team.id }, 'team')
})

test('personal links do not silently extend to team assignments or Git tools', async (t) => {
  const f = await fixture(t)
  const { id } = await f.choose(true)
  assert.deepEqual((await f.catalog()).workspaces, [
    { id, label: 'sibling', path: f.other, missing: false, remembered: true },
  ])
  await f.post({ ...plan, tree: f.other }, 'conversations', 400)
  await f.post({ ...plan, tree: id, cwd: f.other }, 'conversations', 400)
  await f.post({ action: 'connect', path: f.other }, 'conversations', 400)
  assert.equal((await f.preview(digest(f.other))).status, 'changed')
  const team = await f.post(
    {
      action: 'preview',
      goal: 'Check the fixture',
      context: '',
      turns: 1,
      minutes: 5,
      members: [{ name: 'Lark', role: 'Lead', provider: 'codex', tree: id, seat: 1 }],
    },
    'team',
  )
  assert.equal(team.status, 'changed')
  const grant = await f.preview(id)
  assert.equal(grant.folder, f.other)
  assert.equal((await f.open(grant.confirm, false)).status, 'expired')
  assert.equal((await f.open(grant.confirm)).status, 'expired')
  assert.deepEqual(f.launches, [])
  const desk = await f.open((await f.preview(id)).confirm)
  assert.equal(desk.status, 'ok')
  assert.equal(f.launches[0].cwd, f.other)
  assert.equal((await f.remove(id)).status, 'busy')
  for (const action of ['review', 'delivery', 'bases', 'departure']) {
    const inspection = await f.post({ action, id: desk.id })
    assert.ok(['changed', 'unavailable'].includes(inspection.status))
  }
  assert.deepEqual(f.messages, [])
  await f.post({ action: 'close', id: desk.id })
  assert.equal((await f.remove(id)).status, 'ok')
  assert.equal((await f.preview(id)).status, 'changed')
})

test('unlinking during provider lookup cancels launch before an adapter opens', async (t) => {
  const f = await fixture(t)
  const { id } = await f.choose()
  const { confirm } = await f.preview(id)
  let removed
  f.onFind(async () => {
    removed = await f.remove(id)
  })
  const opened = await f.open(confirm)
  assert.equal(removed.status, 'ok')
  assert.deepEqual(f.launches, [])
  assert.equal(opened.status, 'changed')
})

test('a disconnected or physically replaced folder invalidates single-use launch approvals', async (t) => {
  const f = await fixture(t)
  const first = await f.choose()
  const stale = await f.preview(first.id)
  await f.remove(first.id)
  const next = await f.choose(true)
  assert.notEqual(first.id, next.id)
  assert.equal((await f.open(stale.confirm)).status, 'changed')
  const pending = await f.preview(next.id)
  await rename(f.other, f.other + '-old')
  await mkdir(f.other)
  assert.equal((await f.open(pending.confirm)).status, 'changed')
  assert.equal((await f.catalog()).workspaces[0].missing, true)
  assert.equal((await f.preview(next.id)).status, 'changed')
  assert.deepEqual(f.launches, [])
})

test('replacing the working folder after launch blocks the next turn', async (t) => {
  const f = await fixture(t)
  const link = await f.choose(true)
  const { id } = await f.open((await f.preview(link.id)).confirm)
  const { turn } = (await f.post({ action: 'status', id })).view
  await rename(f.other, f.other + '-old')
  await mkdir(f.other)
  const result = await f.post({ action: 'send', id, turn, text: 'Check this folder' })
  assert.equal(result.status, 'changed')
  assert.deepEqual(f.messages, [])
  assert.equal((await f.remove(link.id)).status, 'ok')
})

test('restart restores remembered links only in the owning desktop office', async (t) => {
  const f = await fixture(t)
  const temporary = await f.choose()
  await f.restart()
  assert.equal((await f.preview(temporary.id)).status, 'changed')
  const { id } = await f.choose(true)
  await f.restart(false)
  assert.equal(f.app.workspaces, undefined)
  assert.deepEqual((await f.catalog()).workspaces ?? [], [])
  assert.equal((await f.preview(id)).status, 'changed')
  await f.restart(true, f.other)
  assert.deepEqual((await f.catalog()).workspaces ?? [], [])
  assert.equal((await f.preview(id)).status, 'changed')
  await f.restart()
  assert.equal((await f.preview(id)).folder, f.other)
  assert.deepEqual(f.launches, [])
})

test('Recent follows the verified folder across visits, never a bare link or a same-name replacement', async (t) => {
  const f = await fixture(t)
  const { id: tree } = await f.choose()
  const { id } = await f.open((await f.preview(tree, { remember: true })).confirm)
  const { turn } = (await f.post({ action: 'status', id })).view
  assert.equal((await f.post({ action: 'send', id, turn, text: 'Example question' })).status, 'ok')
  await f.restart()
  const recent = async () => (await f.catalog()).recent[0]
  const card = await recent()
  assert.equal(card.missing, true)
  const resume = { remember: true, resume: card.id }
  assert.equal((await f.preview(null, resume)).status, 'changed')
  const saved = await f.choose(true)
  assert.notEqual(saved.id, tree)
  await f.restart()
  assert.equal((await recent()).tree, saved.id)
  assert.equal((await recent()).workspace, 'sibling')
  const second = await f.open((await f.preview(saved.id, resume)).confirm)
  assert.equal(second.status, 'ok')
  assert.equal(f.launches[0].hostId, f.launches[1].hostId)
  assert.equal(f.launches[1].cwd, f.other)
  assert.equal(f.messages.length, 1)
  await f.post({ action: 'close', id: second.id })
  await f.remove(saved.id)
  await rename(f.other, f.other + '-old')
  await mkdir(f.other)
  const replacement = await f.choose(true)
  assert.equal((await recent()).missing, true)
  assert.equal((await f.preview(replacement.id, resume)).status, 'changed')
  assert.equal(f.launches.length, 2)
})

test('two project offices sharing a folder cannot both resume the same provider thread, even with a stale preview', async (t) => {
  // Record the same simulated native identity on two separate visits.
  const thread = randomUUID()
  const f = await fixture(t, thread)
  const { id: tree } = await f.choose(true)
  const first = await f.open((await f.preview(tree, { remember: true })).confirm)
  const send = async (request, id, text) => {
    const { view } = await request({ action: 'status', id })
    assert.equal((await request({ action: 'send', id, turn: view.turn, text })).status, 'ok')
  }
  await send(f.post, first.id, 'First shift')
  await f.restart()
  const second = await f.secondOffice()
  const preview = await second({ ...plan, tree: null, remember: true })
  const actor = await second({ action: 'open', confirm: preview.confirm, trusted: true })
  await send(second, actor.id, 'Second shift')
  const catalog = async () => (await f.catalog()).recent[0]
  const card = await catalog()
  assert.equal(card.elsewhere, true)
  const resume = { remember: true, resume: card.id }
  assert.equal((await f.preview(tree, resume)).status, 'busy')
  await second({ action: 'close', id: actor.id })
  await until(async () => !(await catalog()).elsewhere)
  const other = (await second({ action: 'catalog' })).recent[0]
  const queued = await second({ ...plan, tree: null, resume: other.id, remember: true })
  const next = await f.open((await f.preview(tree, resume)).confirm)
  assert.equal(next.status, 'ok')
  const competing = await second({ action: 'open', confirm: queued.confirm, trusted: true })
  assert.equal(competing.status, 'busy')
  assert.equal(f.launches.length, 3)
  assert.equal(f.launches[2].resumeId, thread)
  assert.deepEqual(f.messages, ['First shift', 'Second shift'])
  await f.post({ action: 'close', id: next.id })
  await until(async () => !(await second({ action: 'catalog' })).recent[0].elsewhere)
  const again = await second({ ...plan, tree: null, resume: other.id, remember: true })
  assert.equal((await second({ action: 'open', confirm: again.confirm, trusted: true })).status, 'ok')
  assert.equal(f.launches.at(-1).resumeId, thread)
})
