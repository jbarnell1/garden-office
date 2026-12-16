import assert from 'node:assert/strict'
import test from 'node:test'
import { conversationSample } from '../scripts/conversation-demo.mjs'
import { assembleSite } from '../scripts/site.mjs'

function fixture(motion = true) {
  let view
  const queue = []
  const sample = conversationSample({
    name: 'Maya',
    motion,
    show: (session) => {
      view = session
    },
    schedule: (f) => {
      queue.push(f)
    },
  })
  const flush = () => {
    while (queue.length) queue.shift()()
  }
  sample.start()
  return {
    sample,
    flush,
    step: () => queue.shift()(),
    get view() {
      return view
    },
    get last() {
      return view.messages.at(-1).text
    },
    send: (text) => sample.send(view.id, text, [], view.turn),
    choose: (decision) => sample.respond(view.id, view.prompts[0].key, { decision }),
  }
}

test('Pages keeps the fictional conversation behind its dedicated fragment', async () => {
  const files = await assembleSite()
  assert.match(
    files.get('api.js').toString(),
    /if \(location.hash === '#conversation'\) \{\s+request.demoConversation = \(await import\('\.\/conversation-demo.js'\)/,
  )
  const sample = files.get('conversation-demo.js').toString()
  assert.match(sample, /from '\.\/conversation.js'/)
  assert.doesNotMatch(
    sample,
    /fetch\s*\(|localStorage|sessionStorage|indexedDB|WebSocket|\.sendBeacon|\/api\/|FileReader/,
  )
  const rehearsal = await assembleSite(new Set(['public/studio.js']))
  assert.ok(!rehearsal.has('conversation-demo.js'))
  assert.doesNotMatch(rehearsal.get('api.js').toString(), /conversation-demo/)
})

test('the scripted booking streams in fragments and one example approval opens follow-ups', () => {
  const f = fixture()
  assert.equal(f.view.state, 'working')
  f.step()
  const initial = f.last
  f.flush()
  assert.ok(f.last.startsWith(initial) && f.last !== initial)
  assert.equal(f.view.state, 'waiting')
  const key = f.view.prompts[0].key
  f.choose('allow')
  f.sample.respond(f.view.id, key, { decision: 'deny' })
  f.flush()
  assert.equal(f.view.state, 'idle')
  assert.match(f.last, /checks pass/)
  assert.equal(f.view.git, true)
  assert.match(f.sample.review().unstaged, /reservations\.js/)
  f.send('Please test the changes. Report what you ran, any failures and what remains untested.')
  f.flush()
  assert.match(f.last, /Three checks passed/)
  f.send('Show the diff')
  f.flush()
  assert.match(f.last, /~~~diff/)
  f.send('tests')
  f.flush()
  assert.match(f.last, /10:00/)
  f.send('start over')
  f.flush()
  assert.equal(f.view.state, 'waiting')
  assert.notEqual(f.view.prompts[0].key, key)
  assert.doesNotMatch(JSON.stringify(f.view), /Show the diff/)
})

test('decline, interrupt and closing discard late callbacks and simulated inputs', () => {
  const f = fixture(false)
  f.step()
  assert.equal(f.view.state, 'waiting')
  f.choose('deny')
  f.flush()
  assert.match(f.last, /alone/)
  assert.equal(f.view.git, false)
  assert.equal(f.sample.review().status, 'unavailable')
  assert.doesNotMatch(JSON.stringify(f.view), /Edited/)
  f.send('tests')
  f.sample.interrupt(f.view.id, f.view.turn)
  f.flush()
  assert.match(f.last, /Paused/)
  f.send('diff')
  const before = f.view
  f.sample.clear()
  f.flush()
  f.send('new text')
  assert.equal(f.view, before)
})

test('fictional Copilot review exercises the fixed sample without applying a declined change', () => {
  const f = fixture(false)
  f.flush()
  f.choose('deny')
  f.flush()
  f.send('review')
  f.flush()
  const question = f.view.prompts[0]
  assert.equal(question.type, 'question')
  assert.match(JSON.stringify(f.view), /June · Copilot/)
  f.sample.respond(f.view.id, question.key, { answer: question.choices[1] })
  f.flush()
  assert.match(f.last, /441 of 441/)
  assert.match(f.last, /still unchanged/)
  assert.equal(f.sample.review().status, 'unavailable')
  const before = f.last
  f.sample.respond(f.view.id, question.key, { answer: 'Another answer' })
  f.flush()
  assert.equal(f.last, before)
})
