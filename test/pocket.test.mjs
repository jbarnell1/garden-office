import test from 'node:test'
import assert from 'node:assert/strict'
import {
  countPacket,
  pocketCounts,
  localDescription,
  readCode,
  officeLink,
  phoneLink,
} from '../public/pocket-link.js'
import { assembleSite } from '../scripts/site.mjs'

test('Pocket has exactly four non-identifying counts, limited to live office capacity', () => {
  const rows = ['closed', 'working', 'waiting', 'starting', 'idle', 'error', 'waiting'].map((state, i) => ({
    state,
    name: 'private',
    id: i,
    prompt: 'private',
  }))
  const counts = pocketCounts(rows)
  assert.deepEqual(counts, { working: 1, waiting: 2, idle: 1, error: 1 })
  assert.deepEqual(countPacket({ ...counts, private: 'secret', toJSON: () => ({ name: 'hidden' }) }), counts)
  for (const working of [-1, 0.5, NaN, null, '1', undefined, 21])
    assert.throws(() => countPacket({ ...counts, working }))
  assert.throws(() => countPacket(null))
})

const sample = [
  'v=0',
  'o=- 10 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'm=application 51637 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 192.168.1.2',
  'a=candidate:1 1 udp 12345 192.168.1.2 51637 typ host generation 0 network-cost 2',
  'a=fingerprint:sha-256 ' + Array(32).fill('0A').join(':'),
  'a=sctp-port:5000',
  'a=ice-ufrag:abcdefgh',
  'a=ice-pwd:123456789012345678901234',
].join('\r\n')
test('signaling retains only a data channel, host candidates and a unique certificate', () => {
  const local = localDescription(sample)
  assert.doesNotMatch(local.sdp, /network-cost|generation|127\.0\.0\.1/)
  assert.deepEqual(localDescription(local.sdp), local)
  assert.deepEqual(readCode('garden-invite-1.' + btoa(sample), 'offer'), { type: 'offer', sdp: local.sdp })
  for (const a of ['10.0.1.3', '172.25.199.16', 'fd00::4', 'fe80::2', 'aabb1122.local'])
    assert.ok(localDescription(sample.replaceAll('192.168.1.2', a)))
  for (const a of [
    '127.0.0.1',
    '172.32.0.1',
    '10.9.300.2',
    '198.51.100.3',
    'example.org',
    'www.example.local',
    '::1',
  ])
    assert.throws(() => localDescription(sample.replaceAll('192.168.1.2', a)))
  for (const bad of [
    'm=audio 6000 UDP/TLS/RTP/SAVPF 111',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'a=fingerprint:sha-256 00:22',
    '\0',
  ])
    assert.throws(() => localDescription(sample + '\r\n' + bad))
  for (const bad of [' udp ', ' typ host', ' 51637 typ', 'a=fingerprint'])
    assert.throws(() => localDescription(sample.replace(bad, ' ')))
  for (const code of ['garden-invite-1.' + btoa(sample), 'a'.repeat(33000), 'garden-answer-1.invalid!'])
    assert.throws(() => readCode(code, 'answer'))
})

test('closed and malformed pairings cannot send or recover an earlier approval', async () => {
  let ends = 0
  const callbacks = { ended: () => ends++, update: assert.fail, compare: assert.fail, answer: assert.fail }
  const receiver = phoneLink(callbacks)
  await assert.rejects(receiver.join('garden-invite-1.bad!'))
  receiver.close()
  const sender = officeLink(callbacks)
  assert.equal(sender.approve(), false)
  sender.close()
  sender.update(pocketCounts([]))
  assert.equal(sender.approve(), false)
  await assert.rejects(sender.start())
  assert.equal(ends, 2)
})

test('Pocket is a distinct static page with no project endpoint or agent controls', async () => {
  const files = await assembleSite()
  const html = files.get('pocket.html').toString()
  assert.match(html, /connect-src 'none'/)
  assert.match(html, /src="pocket.js"/)
  assert.doesNotMatch(html, /studio\.js|<form|api\.js|https?:\/\//)
  for (const path of ['pocket-link.js', 'pocket.js']) {
    const source = files.get(path).toString()
    assert.doesNotMatch(
      source,
      /fetch\(|localStorage|sessionStorage|\/api\/|getUserMedia|sendBeacon|clipboard\.read/,
    )
  }
})
