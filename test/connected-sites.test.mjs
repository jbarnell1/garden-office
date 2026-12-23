import { test } from 'node:test'
import assert from 'node:assert/strict'
import { webAddress } from '../public/web-address.js'
import { siteRules } from '../public/site-policy.js'
import { resolveReference } from '../public/contracts-sites.js'
import { describeSite } from '../public/connected-sites.js'
import { workspaceTarget, allowedRequest } from '../desktop/workspace-policy.mjs'
import { intakeTools, reportedServices } from '../lib/intake-tools.mjs'

const jira = { origin: 'https://ticket.example.org', service: 'jira', mode: 'remember', projects: ['SEAT'] }
const rules = siteRules([
  jira,
  { origin: 'https://code.example.org', service: 'github', repositories: ['canopy/desk'] },
  {
    origin: 'https://metrics.example.org',
    service: 'grafana',
    environment: 'production',
    mode: 'temporary',
    assets: ['https://cdn.example.org'],
  },
  { origin: 'https://stage.example.org', service: 'argo', environment: 'staging' },
])

test('private rules accept only exact approved origins and bounded identities', () => {
  for (const origin of [
    'http://example.org',
    'https://*.example.org',
    'https://bad.example.org/path',
    'https://name@example.org',
    'https://github.com',
    'https://example.org?token=1',
  ])
    assert.throws(() => siteRules([{ ...jira, origin }]))
  for (const change of [
    { projects: ['../x'] },
    { mode: 'always' },
    { secret: 'anything' },
    { environment: 'prod' },
    { assets: ['*'] },
  ])
    assert.throws(() => siteRules([{ ...jira, ...change }]))
  assert.throws(() => siteRules([jira, jira]))
  assert.equal(resolveReference('SEAT-3', rules), 'https://ticket.example.org/browse/SEAT-3')
  assert.equal(resolveReference('canopy/desk#42', rules), 'https://code.example.org/canopy/desk/pull/42')
  assert.equal(
    resolveReference('SEAT-3', siteRules([jira, { ...jira, origin: 'https://other.example.org' }])),
    undefined,
  )
  for (const token of ['SEAT-0', 'other/project#42', 'SEAT-1/../x', '#42'])
    assert.equal(resolveReference(token, rules), undefined)
})

test('classification preserves evidence and never turns a path into site authority', () => {
  const site = (url) => describeSite(webAddress(url), rules)
  assert.equal(
    site('https://stage.example.org/applications/argo/booking?env=production').environment,
    'staging',
  )
  assert.equal(site('https://stage.example.org/applications/argo/booking').subject, 'argo/booking')
  const graph = site('https://metrics.example.org/d/uid/p95-duration?from=now-6h&to=now&var-env=staging')
  assert.equal(graph.subject, 'p95 duration · Last 6h')
  assert.equal(graph.environment, 'production')
  assert.equal(site('https://github.com/a/b/pull/44/files').subject, 'a/b #44')
  const fake = site('https://ticket.example.org.untrusted.invalid/browse/SEAT-123')
  assert.equal(fake.name, 'Jira')
  assert.equal(fake.configured, false)
  assert.equal(fake.mode, 'temporary')
  assert.equal(fake.environment, '')
})
test('profiles, browser-only policy and extra assets stay scoped to the specific origin', () => {
  const target = (url, profile = 'work') => workspaceTarget(url, profile, rules)
  assert.ok(target(jira.origin))
  assert.equal(target(jira.origin + ':8443'), undefined)
  assert.equal(target('https://metrics.example.org'), undefined)
  assert.equal(target('https://stage.example.org', 'temporary').site.mode, 'browser')
  const asset = 'https://cdn.example.org/font'
  for (const type of ['mainFrame', 'subFrame'])
    assert.equal(allowedRequest(target('https://metrics.example.org', 'temporary'), asset, type), false)
  assert.ok(allowedRequest(target('https://metrics.example.org', 'temporary'), asset, 'font'))
  assert.equal(allowedRequest(target(jira.origin), asset, 'font'), false)
})
test('intake shares limited relevant names without descriptions, permissions or tool execution', async () => {
  const services = reportedServices({
    data: [
      { name: 'work_github', tools: { read: { description: 'SECRET' } } },
      { name: 'jira', tools: {} },
      { name: 'grafana', tools: { list: {} } },
    ],
  })
  assert.deepEqual(services, ['GitHub', 'Grafana'])
  const handle = { reportServices: async () => services }
  const inspect = async (names) => names.map((x) => x === 'jira')
  assert.equal(
    await intakeTools('Write a poem\n\nReference material for intake only\nJira', handle, null, () =>
      assert.fail(),
    ),
    '',
  )
  const context = await intakeTools('Jira issue SEAT-55 and GitHub PR', handle, null, inspect)
  assert.match(context, /Local CLI hints: jira\./)
  assert.match(context, /Session MCP hints: GitHub\./)
  assert.doesNotMatch(context, /SECRET|Grafana|SEAT-55|work_github/)
  assert.match(
    await intakeTools('release', {}, null, async () => {
      throw Error()
    }),
    /none confirmed/,
  )
})
