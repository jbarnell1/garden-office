import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowedRequest, boundsForView, workspaceTarget } from './workspace-policy.mjs'
import { webAddress } from '../public/web-address.js'

test('only normalized absolute web addresses can reach a workspace', () => {
  for (const raw of [
    null,
    {},
    '',
    'file:///tmp/a',
    '//github.com',
    'mailto:a@example.org',
    'javascript:alert(1)',
    'data:,abc',
    'https:///example.org',
    'http://@example.org',
    'https://name:p@github.com/',
    'http://a:b/',
    'https://github.com\\@example.org',
    'https://a/\u202eexe',
    'https://a/\n',
    'https://a/' + 'x'.repeat(4096),
  ])
    assert.equal(webAddress(raw), undefined)
  assert.equal(
    webAddress('HTTPS://GITHUB.COM:443/a/../b?q=x&lang=1#L5').href,
    'https://github.com/b?q=x&lang=1#L5',
  )
  assert.equal(webAddress('http://[::1]:3000').host, '[::1]:3000')
})
test('only the exact GitHub origin may use persistent partitions', () => {
  for (const raw of [
    'http://github.com',
    'https://github.com:444',
    'https://github.com.example.org',
    'https://example.org/github.com',
    'http://localhost:5555',
    'https://github.com.',
  ]) {
    assert.ok(workspaceTarget(raw, 'temporary'))
    assert.equal(workspaceTarget(raw, 'work'), undefined)
    assert.equal(workspaceTarget(raw, 'personal'), undefined)
  }
  assert.equal(workspaceTarget('https://github.com', 'default'), undefined)
  assert.ok(workspaceTarget('https://github.com', 'work'))
  assert.ok(workspaceTarget('https://github.com', 'personal'))
})
test('asset exceptions do not allow navigating off-site, frames or using other accounts', () => {
  const gh = webAddress('https://github.com/o/r')
  assert.ok(allowedRequest(gh, 'https://github.com/login', 'mainFrame'))
  for (const asset of [
    'https://github.githubassets.com/style.css',
    'https://avatars.githubusercontent.com/u/1',
    'https://api.github.com/x',
  ]) {
    assert.ok(allowedRequest(gh, asset, 'image'))
    assert.equal(allowedRequest(gh, asset, 'mainFrame'), false)
    assert.equal(allowedRequest(webAddress('https://example.org'), asset, 'image'), false)
  }
  for (const raw of [
    'https://github.com.evil.org',
    'https://badgithubassets.com',
    'https://githubassets.com.evil.org',
    'file:///example',
    'http://github.com',
    'https://github.com:444',
  ])
    assert.equal(allowedRequest(gh, raw, 'script'), false)
  assert.equal(allowedRequest(gh, 'wss://github.com', 'mainFrame'), false)
  assert.equal(allowedRequest(gh, 'https://github.com', 'subFrame'), false)
  assert.ok(allowedRequest(gh, 'wss://alive.github.com', 'webSocket'))
})
test('native content stays below the office header and inside the window at different zooms', () => {
  assert.deepEqual(boundsForView([10, 70, 400, 320], 900, 800, 2), { x: 20, y: 140, width: 800, height: 640 })
  for (const rect of [
    null,
    [],
    [-1, 55, 200, 400],
    [0, 43, 300, 300],
    [20, 90, 1000, 200],
    [1, 60, 200, 800],
    [1, 60, 200, NaN],
    [1, 70, -1, 10],
  ])
    assert.equal(boundsForView(rect, 900, 800), undefined)
})
