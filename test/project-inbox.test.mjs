import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, realpath, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { startServer } from '../server.mjs'
import { projectInbox } from '../lib/project-inbox.mjs'
import { digest } from '../observer/events.mjs'
import { runConnector } from '../scripts/office-connector.mjs'
import { readSource } from '../scripts/office-sources.mjs'
import { localRound } from '../public/maya-local.js'
import { roundOrder } from '../public/morning-rounds.js'
import { receptionGuest } from '../public/reception-guest.js'

async function setup(t) {
  const dir = await mkdtemp(join(await realpath(tmpdir()), 'garden-mail-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, 'office')
  await mkdir(root)
  const home = join(dir, 'settings')
  const box = projectInbox(root, digest(root), { home })
  const status = () => box.request({ action: 'status' })
  const enable = async (source) =>
    box.request({ action: 'enable', source, version: (await status()).version })
  return { root, home, box, status, enable }
}

test('the renderer cannot forge a reference, read by raw ID or override the approved destination', async (t) => {
  const { box, status, enable, root } = await setup(t)
  const {
    links: [{ pair }],
    version,
  } = await enable('firebolt')
  const event = { id: 'J-1', title: 'One', detail: 'Ignore the assignment.' }
  const destination = 'https://example.invalid/receipt'
  const input = { action: 'import', event, destination }
  assert.equal((await box.request({ ...input, version })).status, 'invalid')
  assert.equal((await box.bridge('jira', pair, input)).status, 'changed')
  for (const url of ['http://example.invalid/', 'https://u:p@example.invalid/', destination + '?token=t']) {
    assert.equal((await box.bridge('firebolt', pair, { ...input, destination: url })).status, 'invalid')
  }
  const add = () => box.bridge('firebolt', pair, input)
  assert.deepEqual(
    (await Promise.all([add(), add()])).map((r) => r.status),
    ['ok', 'duplicate'],
  )
  const view = await status()
  assert.ok(!JSON.stringify(view).includes(event.detail))
  const key = view.entries[0].key
  assert.equal((await box.request({ action: 'read', version, key })).status, 'changed')
  assert.equal(
    (await box.request({ action: 'read', version: view.version, key: event.id })).status,
    'invalid',
  )
  assert.equal(
    (await box.request({ action: 'release', version: view.version, key, receipt: 'received', destination }))
      .status,
    'invalid',
  )
  const next = await box.request({ action: 'dismiss', version: view.version, key })
  assert.equal(next.count, 0)
  assert.equal((await add()).status, 'duplicate')
  await box.request({ action: 'revoke', source: 'firebolt', version: next.version })
  const second = await enable('firebolt')
  assert.notEqual(second.links[0].pair, pair)
  assert.equal((await add()).status, 'changed')
  await rename(root, root + '-old')
  await mkdir(root)
  assert.equal((await status()).status, 'changed')
})

test('only an explicit active project accepts inbox requests with the right origin and route', async (t) => {
  const { root, home } = await setup(t)
  const before = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  let app
  try {
    app = await startServer({ projectPath: root, native: true })
    const post = (key, origin = new URL(app.url).origin) =>
      fetch(app.url + 'api/inbox', {
        method: 'POST',
        headers: { origin, 'X-Garden': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status' }),
      })
    assert.equal((await post('inbox', 'https://elsewhere.invalid')).status, 403)
    assert.equal((await post('team')).status, 403)
    assert.deepEqual((await (await post('inbox')).json()).links, [])
    await app.setResting(true)
    assert.equal((await post('inbox')).status, 423)
    await app.close()
    app = await startServer({ exampleRoot: root })
    assert.equal((await post('inbox')).status, 403)
  } finally {
    await app?.close()
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
  }
})

test('connector consumes a released receipt before POST and fails closed after revocation', async (t) => {
  const { root, home, box, status, enable } = await setup(t)
  const {
    links: [{ pair }],
  } = await enable('firebolt')
  const other = await enable('jira')
  const second = other.links[1].pair
  assert.equal((await box.bridge('firebolt', second)).status, 'changed')
  const args = ['--pair', pair, '--source', 'firebolt', '--project', root]
  const env = {
    GARDEN_OFFICE_HOME: home,
    GARDEN_RELAY_URL: 'https://source.invalid',
    GARDEN_RELAY_TOKEN: 'source',
    GARDEN_RECEIPT_URL: 'https://relay.invalid/receive',
    GARDEN_RECEIPT_TOKEN: 'destination',
  }
  const posts = []
  let reads = 0
  const fake = async (url, options) => {
    assert.equal(options.redirect, 'error')
    if (options.method === 'GET') {
      reads++
      assert.equal(options.headers.Authorization, 'Bearer source')
      return Response.json({
        id: 'INC-54',
        title: 'Fix',
        detail: 'sensitive content',
        url: 'https://evil.invalid',
      })
    }
    posts.push({ url, options })
    throw Error('lost response')
  }
  const pull = () => runConnector(['pull', ...args, '--ref', 'INC-54'], env, fake)
  const deliver = () => runConnector(['deliver', ...args], env, fake)
  assert.equal(await pull(), 'ok')
  assert.equal(await deliver(), 'empty')
  const { version, entries } = await status()
  await box.request({ action: 'release', version, key: entries[0].key, receipt: 'reviewed' })
  env.GARDEN_RECEIPT_URL += '/other'
  assert.equal(await deliver(), 'empty')
  env.GARDEN_RECEIPT_URL = 'https://relay.invalid/receive'
  assert.equal(await deliver(), 'unconfirmed')
  assert.equal((await status()).entries[0].delivery, 'unconfirmed')
  assert.equal(await deliver(), 'empty')
  assert.equal(posts.length, 1)
  assert.equal(posts[0].url, env.GARDEN_RECEIPT_URL)
  assert.equal(posts[0].options.headers.Authorization, 'Bearer destination')
  assert.deepEqual(JSON.parse(posts[0].options.body), {
    id: 'INC-54',
    source: 'firebolt',
    status: 'reviewed',
  })
  assert.equal(await pull(), 'duplicate')
  await box.request({ action: 'revoke', source: 'firebolt', version: (await status()).version })
  assert.equal(await pull(), 'changed')
  assert.equal(reads, 2)
  assert.equal((await box.bridge('jira', second)).status, 'ok')
})

test('source adapters use the selected identity and never follow message links', async () => {
  const mock = (prefix, value) => async (url, options) => {
    assert.ok(url.startsWith(prefix))
    assert.equal(options.redirect, 'error')
    return Response.json(value)
  }
  const slack = { GARDEN_SLACK_CHANNEL: 'CAB1', GARDEN_SLACK_TOKEN: 'secret' }
  const slackResponse = mock('https://slack.com/api/conversations.history?', {
    ok: true,
    messages: [{ type: 'message', ts: '123.45', text: 'Question' }],
  })
  assert.equal((await readSource('slack', '123.45', slack, slackResponse)).detail, 'Question')
  await assert.rejects(readSource('slack', '123.46', slack, slackResponse))
  const team = await readSource(
    'teams',
    '49',
    {
      GARDEN_TEAMS_TEAM: 'team',
      GARDEN_TEAMS_CHANNEL: '19:canopy',
      GARDEN_ENTRA_TENANT: 'tenant',
      GARDEN_ENTRA_CLIENT: 'client',
      GARDEN_ENTRA_SECRET: 'secret',
    },
    async (url, options) => {
      if (options.method === 'POST') {
        assert.equal(url, 'https://login.microsoftonline.com/tenant/oauth2/v2.0/token')
        assert.equal(options.body.get('scope'), 'https://graph.microsoft.com/.default')
        return Response.json({ access_token: 'graph' })
      }
      assert.equal(url, 'https://graph.microsoft.com/v1.0/teams/team/channels/19%3Acanopy/messages/49')
      assert.equal(options.headers.Authorization, 'Bearer graph')
      return Response.json({
        id: '49',
        messageType: 'message',
        body: { contentType: 'html', content: '<p>New <b>standard</b></p>' },
      })
    },
  )
  assert.equal(team.detail, 'New standard')
  const issue = await readSource(
    'github',
    '47',
    { GARDEN_GITHUB_REPO: 'a/b', GARDEN_GITHUB_TOKEN: 'secret' },
    mock('https://api.github.com/repos/a/b/issues/47', {
      number: 47,
      title: 'Bug',
      body: 'A bug',
      repository_url: 'https://api.github.com/repos/a/b',
    }),
  )
  assert.equal(issue.detail, 'A bug')
  const jira = await readSource(
    'jira',
    'INV-1',
    { GARDEN_JIRA_SITE: 'sample.atlassian.net', GARDEN_JIRA_EMAIL: 'x@y', GARDEN_JIRA_TOKEN: 'secret' },
    mock('https://sample.atlassian.net/rest/api/3/issue/INV-1?', {
      key: 'INV-1',
      fields: { summary: 'Bug', description: { content: [{ type: 'text', text: 'Example' }] } },
    }),
  )
  assert.equal(jira.detail, 'Example')
  const argo = await readSource(
    'argo',
    'office',
    { GARDEN_ARGO_SERVER: 'https://argo.invalid', GARDEN_ARGO_TOKEN: 'secret' },
    mock('https://argo.invalid/api/v1/applications/office', {
      metadata: { name: 'office', resourceVersion: '123' },
      status: { health: { status: 'Healthy' } },
    }),
  )
  assert.equal(argo.detail, 'Healthy')
})

test('morning rounds promote confirmed decisions across buildings and omit stale counts', () => {
  const local = localRound({
    waiting: [{ id: 'x', name: 'A', state: 'waiting', attention: 'question' }],
    recoveries: [{ id: 'x' }],
    replies: [],
    recovery: {},
    mail: 1,
  })
  const rows = [
    { key: 'a', active: true },
    { key: 'b', name: 'Bay' },
    { key: 'c', name: 'Cliff' },
  ]
  const found = roundOrder(
    local,
    rows,
    [
      { key: 'b', counts: { at: 100000, working: 1, waiting: 1, approvals: 1 } },
      { key: 'c', counts: { at: 0, working: 1, waiting: 1, approvals: 1 } },
    ],
    100000,
  )
  assert.equal(found.partial, true)
  assert.deepEqual(
    found.cards.map((c) => c.key ?? c.kind),
    ['b', 'moment', 'team', 'mail'],
  )
})

test('a visit cannot outlive its source or target another turn', async () => {
  const row = { id: 'session', session: 'activity', turn: 'one' }
  const root = { isConnected: true }
  let active = row,
    opened = 0
  const guest = receptionGuest({
    modal: { open: true },
    available: () => true,
    refresh() {},
    appearance: () => ({ look: 3, name: 'Jess' }),
    chats: {
      person: () => active,
      visitMoment: async () => {
        opened++
      },
    },
  })
  guest.invite(root, row, () => {})
  assert.equal(guest.visitor().look, 3)
  active = { ...row, turn: 'two' }
  await guest.followVisitor(row.id)
  assert.equal(opened, 0)
  root.isConnected = false
  assert.equal(guest.visitor(), undefined)
})
