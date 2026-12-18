import test from 'node:test'
import assert from 'node:assert/strict'
import { holdToDraft, localRecorder, lastReply, localVoice } from '../public/local-speech.js'

const deferred = () => {
  let resolve
  const promise = new Promise((done) => (resolve = done))
  return { promise, resolve }
}
function desk(record) {
  const changes = [],
    writes = []
  const field = { value: 'Hello' }
  const draft = holdToDraft({
    record,
    limit: 30,
    read: () => field.value,
    write: (text) => writes.push(text),
    notify: (phase) => changes.push(phase),
  })
  return { draft, field, writes, changes }
}
test('a release appends one editable draft, never during the hold', async () => {
  const { draft, writes, changes } = desk(() => ({ finish: async () => '  Maya  ' }))
  await draft.hold()
  assert.deepEqual(writes, [])
  await Promise.all([draft.release(), draft.release()])
  assert.deepEqual(changes, ['starting', 'listening', 'finishing', 'off'])
  assert.deepEqual(writes, ['Hello Maya'])
})
test('late dictation cannot overwrite typing, cancellation, a replacement desk or the message limit', async () => {
  for (const reason of ['edit', 'cancel', 'hide', 'too long', 'empty']) {
    const late = deferred()
    const { draft, field, writes } = desk(() => ({ finish: () => late.promise }))
    await draft.hold()
    const finishing = draft.release()
    if (reason === 'edit') field.value += '!'
    if (reason === 'cancel') draft.cancel()
    if (reason === 'hide') field.value = undefined
    late.resolve(reason === 'too long' ? 'a'.repeat(31) : reason === 'empty' ? ' ' : 'Maya')
    await finishing
    assert.equal(draft.busy, false)
    assert.deepEqual(writes, [])
  }
})
test('desktop capture is opt-in and an interrupted start cannot reopen the microphone', async () => {
  const pending = deferred(),
    cancelled = []
  const api = {
    start: () => pending.promise,
    finish: () => assert.fail(),
    cancel: (id) => cancelled.push(id),
  }
  const host = { gardenDesktop: { dictation: api }, crypto: { randomUUID: () => 'opaque' } }
  assert.equal(localRecorder(host), undefined)
  api.local = true
  const { draft, writes } = desk(localRecorder(host))
  const press = draft.hold()
  await draft.release()
  pending.resolve(true)
  await press
  assert.ok(cancelled.length >= 1)
  assert.ok(cancelled.every((id) => id === 'opaque'))
  assert.deepEqual(writes, [])
})
test('only loopback recognition with an available local language can start', async () => {
  let support = 'downloadable',
    instance
  class Recognition {
    get processLocally() {
      return this.local
    }
    set processLocally(value) {
      this.local = value
    }
    static available(options) {
      assert.deepEqual(options, { langs: ['en-US'], processLocally: true })
      return support
    }
    start() {
      assert.equal(this.local, true)
      instance = this
    }
    stop() {
      this.onend()
    }
    abort() {
      assert.fail()
    }
  }
  const host = {
    navigator: { language: 'en-US' },
    isSecureContext: true,
    location: { hostname: 'example.com' },
    SpeechRecognition: Recognition,
  }
  assert.equal(localRecorder(host), undefined)
  host.location.hostname = '127.0.0.1'
  const { draft, writes } = desk(localRecorder(host))
  await draft.hold()
  assert.equal(instance, undefined)
  assert.equal(draft.busy, false)
  support = 'available'
  await draft.hold()
  instance.onresult({
    results: [
      { isFinal: true, 0: { transcript: 'Maya' } },
      { isFinal: false, 0: { transcript: 'interim' } },
    ],
  })
  await draft.release()
  assert.deepEqual(writes, ['Hello Maya'])
})
test('playback uses a matching local voice and a completed agent reply', () => {
  const local = { lang: 'en-GB', localService: true }
  const synth = { getVoices: () => [{ lang: 'en-US', localService: false }, local] }
  assert.equal(localVoice(synth, 'en-US'), local)
  assert.equal(localVoice(synth, 'de-DE'), undefined)
  const session = { state: 'idle', messages: [{ type: 'text', text: 'Hi [there](https://example.com)' }] }
  assert.equal(lastReply(session), 'Hi there')
  for (const type of ['user', 'tool', 'approval', 'note', 'error'])
    assert.equal(lastReply({ ...session, messages: [{ type, text: 'never' }] }), '')
  assert.equal(lastReply({ ...session, state: 'working' }), '')
  assert.equal(lastReply({ ...session, prompts: [{}] }), '')
})
