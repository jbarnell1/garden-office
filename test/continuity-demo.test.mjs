import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { conversationSample } from '../public/conversation-demo.js'
import { canPass, providerReading, sameDeskReply } from '../public/continuity.js'
import { assembleSite } from '../scripts/site.mjs'

// The static API awaits the conversation demo at module scope. Importing
// api.js from a dependency of that demo would leave the office loading forever.
test(
  'the assembled conversation entry point finishes loading without a live API',
  // A real hang never ends. Copying the files alone can take 20 s on a busy disk.
  { timeout: 60000 },
  async (t) => {
    const folder = await mkdtemp(join(tmpdir(), 'garden-demo-'))
    const previous = globalThis.location
    t.after(async () => {
      if (previous === undefined) delete globalThis.location
      else globalThis.location = previous
      await rm(folder, { recursive: true, force: true, maxRetries: 3 })
    })
    const files = await assembleSite()
    await writeFile(join(folder, 'package.json'), '{"type":"module"}')
    // Hundreds of small modules. One at a time takes longer than the test may
    // when the rest of the suite is keeping the disk busy.
    const modules = [...files].filter(([name]) => /^[\w-]+\.js$/.test(name))
    await Promise.all(modules.map(([name, bytes]) => writeFile(join(folder, name), bytes)))
    globalThis.location = { hash: '#conversation' }
    const { request } = await import(pathToFileURL(join(folder, 'api.js')).href)
    assert.equal(typeof request.demoConversation, 'function')
  },
)

function example(decision) {
  let session
  const sample = conversationSample({
    name: 'Maya',
    motion: false,
    show: (update) => {
      session = update
    },
    schedule: (step) => {
      step()
    },
  })
  sample.start()
  sample.respond(session.id, session.prompts[0].key, { decision })
  return {
    sample,
    get view() {
      return session
    },
  }
}

for (const decision of ['allow', 'deny']) {
  test('fictional limit recovers only the completed ' + decision + ' decision', () => {
    const f = example(decision)
    f.sample.send(f.view.id, 'Private example text', [], f.view.turn)
    const done = f.view
    const note = f.sample.checkpoint(done.id, done.turn)
    f.sample.simulateLimit(done.id, done.turn)
    const paused = f.view
    assert.equal(paused.hasReply, false)
    assert.equal(paused.state, 'error')
    assert.ok(providerReading(paused))
    assert.ok(canPass(paused, { id: paused.id, files: [], answered: new Set() }))
    assert.equal(sameDeskReply(done, paused), false)
    assert.equal(f.sample.checkpoint(paused.id, paused.turn), note)
    assert.match(note, decision === 'allow' ? /changed the/ : /unchanged/)
    f.sample.transfer(done.id, done.turn)
    f.sample.simulateLimit(paused.id, paused.turn)
    assert.equal(f.view, paused)
    f.sample.transfer(paused.id, paused.turn)
    assert.equal(f.view.provider, 'codex')
    assert.equal(f.view.previousProvider, 'claude')
    assert.equal(f.view.name, done.name)
    assert.equal(f.view.providerLimit, undefined)
    assert.equal(f.view.checkpoint, undefined)
    assert.equal(f.view.messages[0].text, note)
    assert.doesNotMatch(JSON.stringify(f.view), /Private example|Simulated usage/)
    assert.match(f.view.messages.at(-1).text, /441 of 441/)
    const result = f.view
    f.sample.transfer(paused.id, paused.turn)
    assert.equal(f.view, result)
  })
}

test('replaying after a simulated limit drops the previous evidence and stale controls', () => {
  const f = example('allow')
  f.sample.simulateLimit(f.view.id, f.view.turn)
  const paused = f.view
  f.sample.send(paused.id, 'start over', [], paused.turn)
  f.sample.transfer(paused.id, paused.turn)
  assert.equal(f.view.provider, 'claude')
  assert.equal(f.view.state, 'waiting')
  assert.equal(f.view.checkpoint, undefined)
  assert.equal(f.view.checkpointNote, undefined)
  assert.equal(f.view.providerLimit, undefined)
})
