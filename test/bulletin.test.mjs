import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { signBulletin, signingFingerprint, verifyBulletin } from '../lib/bulletin.mjs'

const { privateKey } = generateKeyPairSync('ed25519')
const at = Date.UTC(2026, 11, 16, 9)
const hour = 3600000
const config = { source: 'claude', interval: 6, budget: 4, quiet: true, keep: 5, topics: true }
const item = { tag: 'v1.2.3', at, published: at - hour, topics: ['review'], unread: true }
const watch = {
  config,
  items: [item],
  used: 1,
  state: 'waiting',
  lastAttempt: at,
  lastSuccess: at,
  next: at + 6 * hour,
}
const body = { sequence: 1, at, expires: at + 168 * hour, stopped: false, watch }
const raw = signBulletin(privateKey, body)

test('Ed25519 covers the public key, status, assignment and findings', () => {
  const fingerprint = signingFingerprint(privateKey)
  assert.match(fingerprint, /^[a-f0-9]{24}$/)
  assert.deepEqual(verifyBulletin(raw + '\n', at), { fingerprint, ...body })
  assert.deepEqual(verifyBulletin(raw, body.expires + 1), { fingerprint, ...body })
  const { key: another } = JSON.parse(signBulletin(generateKeyPairSync('ed25519').privateKey, body))
  for (const patch of [
    { key: another },
    { signature: 'x' },
    { extra: 'field' },
    { format: 'other' },
    { body: { ...body, sequence: 2 } },
  ]) {
    assert.throws(() => verifyBulletin(JSON.stringify({ ...JSON.parse(raw), ...patch }), at))
  }
  for (const invalid of [
    raw.replace('v1.2.3', 'v1.2.4'),
    raw.replace('claude', 'codex'),
    raw.replace('"used":1', '"used":2'),
    raw.replace('"used":1', '"used":2,"used":1'),
    raw + ' '.repeat(32768),
    Buffer.from(raw),
    'null',
    '{',
  ]) {
    assert.throws(() => verifyBulletin(invalid, at))
  }
  assert.throws(() => verifyBulletin(raw, at - 120001))
  assert.throws(() => signBulletin(generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey, body))
})

test('even a valid signature cannot introduce a URL, arbitrary topics, private fields or invalid timing', () => {
  // Simulate an untrusted worker that bypasses the normal signing helper.
  const { format, key } = JSON.parse(raw)
  function packet(body) {
    const payload = { format, key, body }
    const signature = sign(null, Buffer.from(JSON.stringify(payload)), privateKey).toString('base64url')
    return JSON.stringify({ ...payload, signature })
  }
  const changes = [
    { discussion: 'private' },
    { id: 'hidden' },
    { state: 'connected' },
    { used: -1 },
    { used: 5 },
    { lastSuccess: at + 1 },
    { lastAttempt: at + 1 },
    { lastSuccess: undefined },
    { failed: 'true' },
    { next: at + 49 * hour },
    { items: [item, item] },
    { items: [item, { ...item, tag: 'old', published: at }] },
    ...[
      { source: 'https://outside.invalid' },
      { interval: 2 },
      { topics: false },
      { quietDesk: true },
      { account: 'x' },
    ].map((patch) => ({ config: { ...config, ...patch } })),
    ...[
      { tag: '../action' },
      { topics: ['unknown'] },
      { unread: false },
      { follow: true },
      { body: 'private' },
      { url: 'https://outside.invalid' },
      { at: at + 1 },
      { published: at + hour },
    ].map((patch) => ({ items: [{ ...item, ...patch }] })),
  ]
  for (const patch of [
    { sequence: 0 },
    { sequence: 1.5 },
    { sequence: Number.MAX_SAFE_INTEGER + 1 },
    { expires: at },
    { expires: body.expires + 1 },
    { stopped: true },
    { note: 'private' },
    ...changes.map((change) => ({ watch: { ...watch, ...change } })),
  ])
    assert.throws(() => verifyBulletin(packet({ ...body, ...patch }), at), JSON.stringify(patch))
})
