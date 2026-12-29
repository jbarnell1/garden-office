import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { siteRules } from '../public/site-policy.js'
import { describeSite } from '../public/connected-sites.js'
import { webAddress } from '../public/web-address.js'
import { signInMemory } from './sign-in.mjs'
import { allowedRequest, navigation, workspaceTarget } from './workspace-policy.mjs'

const okta = 'https://canopy.okta.example'
const saml = okta + '/app/sso/saml?SAMLRequest=abc'
const github = workspaceTarget('https://github.com/orgs/canopy/sso', 'work')
const jira = workspaceTarget('https://canopy.atlassian.net/browse/SEAT-1', 'work')
const approved = new Set([okta])

test('only a step in signing in is worth a question', () => {
  const from = github.href
  assert.equal(navigation(github, saml, { from }), 'ask')
  assert.equal(navigation(github, okta + '/authorize?client_id=a&response_type=code', { from }), 'ask')
  assert.equal(navigation(github, okta + '/wsfed?wa=wsignin1.0&wtrealm=a', { from }), 'ask')
  assert.equal(navigation(github, okta + '/home', { from, redirected: true }), 'ask')
  assert.equal(navigation(github, okta + '/home', { from, posted: true }), 'ask')
  assert.equal(navigation(github, okta + '/home', { from }), 'block')
  assert.equal(navigation(github, okta + '/home?client_id=advert', { from }), 'block')
  assert.equal(navigation(github, 'https://github.com/x', { from: okta }), 'allow')
  for (const raw of [
    saml.replace('https:', 'http:'), 'file:///a?SAMLRequest=1', 'okta-verify://a?SAMLRequest=1', 'about:blank',
    'https://name:p@canopy.okta.example/?SAMLRequest=1', 'https://a\u202e.example/?SAMLRequest=1', undefined,
  ])
    assert.equal(navigation(github, raw, { from, redirected: true }), 'block', String(raw))
  // A redirect to a site's own download host is not a sign-in.
  assert.equal(navigation(github, 'https://objects.githubusercontent.com/a', { from, redirected: true }), 'block')
})

test('an agreed page is exact, and the next step from it still asks', () => {
  assert.equal(navigation(github, saml, { from: github.href, approved }), 'allow')
  for (const other of ['https://evil.canopy.okta.example/', okta + '.evil.example/', okta + ':444/'])
    assert.equal(navigation(github, other, { from: github.href, approved }), 'block', other)
  assert.equal(navigation(github, 'https://factor.example/prompt', { from: okta + '/x', approved }), 'ask')
  assert.equal(navigation(github, 'https://factor.example/prompt', { from: 'https://other.example/', approved }), 'block')
})

test('a reviewed list is the whole list, even after an earlier yes', () => {
  const rules = siteRules([
    { origin: 'https://github.com', service: 'github', mode: 'remember', signIn: ['https://login.example.org'] },
    { origin: 'https://canopy.atlassian.net', service: 'jira', mode: 'remember', projects: ['SEAT'], signIn: [] },
  ])
  const strict = workspaceTarget(github.href, 'work', rules)
  assert.equal(navigation(strict, 'https://login.example.org/x', { from: github.href }), 'allow')
  assert.equal(navigation(strict, saml, { from: github.href, approved, redirected: true }), 'block')
  const cloud = workspaceTarget(jira.href, 'work', rules)
  assert.equal(navigation(cloud, 'https://id.atlassian.com/login', { from: jira.href }), 'allow')
  assert.equal(navigation(cloud, saml, { from: 'https://id.atlassian.com/login' }), 'block')
  assert.ok(allowedRequest(cloud, 'https://a.b.atl-paas.net/x.js', 'script'))
  const base = { origin: 'https://code.example.org', service: 'github' }
  for (const signIn of [['http://login.example.org'], ['https://*.example.org'], ['https://a.example.org/x'], 'all', null])
    assert.throws(() => siteRules([{ ...base, signIn }]))
  assert.deepEqual(siteRules(siteRules([{ ...base, signIn: [] }])), siteRules([{ ...base, signIn: [] }]))
  assert.ok(!('signIn' in siteRules([base])[0]))
})

test('a sign-in page may bring its own parts, only while it is on screen', () => {
  const during = { page: okta + '/login', approved }
  for (const [raw, type] of [
    ['https://cdn.example/widget.js', 'script'], ['https://factor.example/frame', 'subFrame'], ['about:blank', 'subFrame'],
    ['wss://push.example/', 'webSocket'], ['http://127.0.0.1:8769/probe', 'xhr'], ['http://localhost:65111/probe', 'xhr'],
  ]) {
    assert.ok(allowedRequest(github, raw, type, during), raw)
    assert.equal(allowedRequest(github, raw, type, { page: github.href, approved }), false, raw)
    assert.equal(allowedRequest(github, raw, type, { page: okta + '/login' }), false, raw)
  }
  for (const [raw, type] of [
    ['http://127.0.0.1:4173/api/state', 'xhr'], ['http://127.0.0.1:8769/a.js', 'script'], ['http://127.0.0.1:8769/', 'subFrame'],
    ['https://127.0.0.1:8769/', 'xhr'], ['https://192.168.1.1/', 'xhr'], ['https://[::1]/', 'xhr'], ['https://localhost/', 'xhr'],
    ['http://cdn.example/a.js', 'script'], ['file:///a', 'subFrame'], ['https://cdn.example/', 'mainFrame'],
  ])
    assert.equal(allowedRequest(github, raw, type, during), false, raw)
})

test('Jira Cloud is known by its exact address and brings Atlassian with it', () => {
  assert.equal(jira.site.service, 'jira')
  assert.ok(allowedRequest(jira, 'https://a.frontend.public.atl-paas.net/a.js', 'script'))
  assert.ok(allowedRequest(jira, 'https://api.media.atlassian.com/a', 'image'))
  assert.equal(navigation(jira, 'https://id.atlassian.com/login', { from: jira.href }), 'allow')
  assert.equal(allowedRequest(jira, 'https://atl-paas.net.evil.example/a.js', 'script'), false)
  assert.equal(allowedRequest(jira, 'https://notatlassian.com/a.js', 'script'), false)
  for (const other of [
    'http://canopy.atlassian.net/', 'https://canopy.atlassian.net.evil.example/', 'https://a.b.atlassian.net/',
    'https://canopy.atlassian.net:444/', 'https://atlassian.net/', 'https://notatlassian.net/',
  ])
    assert.equal(workspaceTarget(other, 'work'), undefined, other)
  const name = (path) => describeSite(webAddress('https://canopy.atlassian.net' + path))
  assert.equal(name('/browse/SEAT-1').subject, 'SEAT-1')
  assert.equal(name('/wiki/spaces/SEAT').name, 'Confluence')
  const [rule] = siteRules([{ origin: 'https://canopy.atlassian.net', service: 'jira', projects: ['SEAT'] }])
  assert.equal(workspaceTarget(jira.href, 'temporary', [rule]).site.mode, 'browser')
})

test('a long signed address still goes through, without widening ordinary links', () => {
  const long = okta + '/saml?SAMLRequest=' + 'x'.repeat(12000)
  assert.equal(navigation(github, long, { from: github.href }), 'ask')
  assert.equal(webAddress(long), undefined)
  assert.equal(navigation(github, okta + '/saml?SAMLRequest=' + 'x'.repeat(40000), { from: github.href }), 'block')
})

test('agreed pages last per remembered profile, and forgetting clears one', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'garden-sign-in-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const file = join(folder, 'garden-sign-in.json')
  const memory = signInMemory(() => folder)
  const visit = memory.read()
  memory.add(undefined, visit, okta)
  assert.deepEqual([...visit], [okta])
  await assert.rejects(readFile(file))
  const work = memory.read('github-work')
  memory.add('github-work', work, okta)
  memory.add('github-work', work, 'http://plain.example')
  memory.add('github-personal', memory.read('github-personal'), 'https://home.example')
  assert.deepEqual([...signInMemory(() => folder).read('github-work')], [okta])
  memory.forget('github-work')
  assert.equal(work.size, 0)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { 'github-personal': ['https://home.example'] })
  for (const broken of ['not json', '[]', 'null', '{"github-work":"all","other":["https://a.example"]}', '{"github-work":["https://a.example/x",4]}']) {
    await writeFile(file, broken)
    assert.equal(signInMemory(() => folder).read('github-work').size, 0, broken)
  }
})
