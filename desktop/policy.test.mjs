import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { glassEnabled, launchPolicy, projectArgument } from './policy.mjs'

test('desktop accepts an explicit folder or the server default', () => {
  assert.equal(projectArgument(['electron', 'desktop/main.mjs']), undefined)
  assert.equal(projectArgument(['--project', './Project A']), resolve('Project A'))
  assert.throws(() => projectArgument(['--project']))
  assert.throws(() => projectArgument(['--project', '--help']))
})

test('requests stay within this launch and its loopback origin', () => {
  const host = 'http://127.0.0.1:7619'
  const accepts = launchPolicy(host + '/token/')
  assert.equal(accepts(host + '/token/'), true)
  assert.equal(accepts(host + '/token/assets/office.webp?d=1'), true)
  for (const url of [
    host + '/token2/',
    host + '/token/../other',
    host + '/token/%2e%2e/other',
    host + '/',
    'http://127.0.0.1:7620/token/',
    'http://example.com/token/',
    'http://example.com@127.0.0.1:7619/token/',
    'file:///token/',
    'invalid',
  ])
    assert.equal(accepts(url), false, url)
  assert.throws(() => launchPolicy(host))
  assert.throws(() => launchPolicy('http://example.com:8080/token/'))
})

test('transparency respects accessibility and user preference', () => {
  assert.equal(glassEnabled('darwin', true, false), true)
  assert.equal(glassEnabled('darwin', true, true), false)
  assert.equal(glassEnabled('darwin', false, false), false)
  assert.equal(glassEnabled('win32', true, false), false)
  assert.equal(glassEnabled('linux', true, false), false)
})
