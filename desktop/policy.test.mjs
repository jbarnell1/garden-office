import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { projectOptions } from '../lib/launch.mjs'
import { glassEnabled, launchPolicy, mayUse, officeRequest, returnToChat } from './policy.mjs'

test('only the explicit launch project can opt in to Codex or account limits', () => {
  const path = resolve('Project A')
  const args = ['--project', './Project A']
  assert.deepEqual(projectOptions(['electron', 'desktop/main.mjs']), { projectPath: undefined })
  assert.deepEqual(projectOptions(args), { projectPath: path })
  assert.deepEqual(projectOptions([...args, '--codex', process.execPath]), {
    projectPath: path,
    codex: { binary: process.execPath, limits: false },
  })
  assert.ok(projectOptions([...args, '--codex', process.execPath, '--codex-limits']).codex.limits)
  for (const input of [
    ['--project'],
    ['--project', '--help'],
    [...args, ...args],
    ['--codex', process.execPath],
    [...args, '--codex-limits'],
    [...args, '--codex', 'codex'],
    [...args, '--codex'],
  ])
    assert.throws(() => projectOptions(input), RangeError)
})

test('a desktop chat jump needs an observed session, confirmation and the original active window', async () => {
  const id = 'abcdabcd-1234-5678-9012-abcdefabcdef'
  const session = 'ab'.repeat(12)
  const url = 'codex://threads/' + id
  const log = []
  let active = true
  const attempt = (options) =>
    returnToChat({
      session,
      current: () => active,
      resolveChat: async (key) => {
        log.push(key)
        return url
      },
      confirm: async () => true,
      open: async (link) => log.push(link),
      ...options,
    })
  for (const key of [id, url, '', null, {}, session + 'x'])
    assert.equal(await attempt({ session: key }), 'unavailable')
  assert.equal(await attempt({ resolveChat: undefined }), 'unavailable')
  assert.equal(await attempt({ confirm: async () => false }), 'cancelled')
  assert.equal(
    await attempt({
      confirm: async () => {
        active = false
        return true
      },
    }),
    'unavailable',
  )
  active = true
  assert.equal(
    await attempt({
      resolveChat: async () => {
        active = false
        return url
      },
    }),
    'unavailable',
  )
  active = true
  for (const target of [url + '?prompt=test', url + '#x', undefined, 'file:///bad', 'https://example.com'])
    assert.equal(await attempt({ resolveChat: async () => target }), 'unavailable')
  assert.deepEqual(log, [])
  assert.equal(await attempt({}), 'requested')
  assert.deepEqual(log, [session, url])
  assert.equal(
    await attempt({
      open: async () => {
        throw Error()
      },
    }),
    'no-handler',
  )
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

test('only the office window in use can take the mouse, and nothing else is granted', () => {
  const page = {}
  const office = { page, mainFrame: true, trusted: true, office: page, companion: false }
  assert.equal(mayUse('pointerLock', office), true)
  assert.equal(mayUse('clipboard-sanitized-write', { ...office, office: undefined }), true)
  for (const change of [
    { page: undefined }, { page: {} }, { mainFrame: false }, { trusted: false }, { office: undefined }, { companion: true },
  ])
    assert.equal(mayUse('pointerLock', { ...office, ...change }), false, JSON.stringify(change))
  // Two missing pages are not the same page.
  assert.equal(mayUse('pointerLock', { ...office, page: undefined, office: undefined }), false)
  for (const other of ['media', 'geolocation', 'notifications', 'fullscreen', 'keyboardLock', 'clipboard-read', 'hid', 'openExternal', 'display-capture', 'unknown'])
    assert.equal(mayUse(other, office), false, other)
})

test('a frame in the office may hold only a page the server has open', () => {
  const host = 'http://127.0.0.1:4173'
  const held = '/' + 'a'.repeat(48) + '/'
  const allows = officeRequest(host + '/token/', (path) => path.startsWith(held))
  assert.ok(allows(host + '/token/studio.js', 'script'))
  assert.ok(allows(host + held + 'report.html', 'subFrame'))
  assert.ok(allows(host + held + 'picture.png', 'image'))
  assert.equal(allows(host + '/token/index.html', 'subFrame'), false)
  assert.equal(allows(host + held + 'report.html', 'mainFrame'), false)
  assert.equal(allows(host + held + 'report.html', 'xhr'), false)
  for (const raw of ['http://127.0.0.1:4174' + held, 'https://example.org' + held, 'http://a@127.0.0.1:4173' + held, 'nonsense'])
    assert.equal(allows(raw, 'subFrame'), false)
  assert.equal(officeRequest(host + '/token/')(host + held, 'subFrame'), false)
})
