import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'
import { conversationSample } from '../public/conversation-demo.js'
import { assembleSite } from '../scripts/site.mjs'

function fixture(motion = true, release = false) {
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
  sample.start(release)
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

test('Pages keeps the fictional conversation behind the two dedicated practice fragments', async () => {
  const files = await assembleSite()
  assert.match(
    files.get('api.js').toString(),
    /if \(location.hash === '#conversation' \|\| location.hash === '#release'\) \{\s+request.demoConversation = \(await import\('\.\/conversation-demo.js'\)/,
  )
  const sample = files.get('conversation-demo.js').toString()
  assert.match(sample, /from '\.\/conversation.js'/)
  assert.doesNotMatch(
    sample + files.get('workspace-example.js').toString(),
    /fetch\s*\(|localStorage|sessionStorage|indexedDB|WebSocket|\.sendBeacon|\/api\/|FileReader/,
  )
  const rehearsal = await assembleSite(new Set(['public/studio.js']))
  assert.ok(!rehearsal.has('conversation-demo.js'))
  assert.doesNotMatch(rehearsal.get('api.js').toString(), /conversation-demo/)
})

test('the release starts with four fictional references and no pending approvals', () => {
  const f = fixture(false, true)
  f.flush()
  assert.equal(f.view.state, 'idle')
  assert.deepEqual(f.view.prompts, [])
  const urls = Array.from(f.last.matchAll(/\]\((https:\/\/[^)]+)\)/g), (match) => new URL(match[1]))
  assert.deepEqual(urls.map((url) => url.hostname), [
    'issues.canopy.invalid',
    'code.canopy.invalid',
    'deploy.canopy.invalid',
    'metrics.canopy.invalid',
  ])
  assert.equal(urls[3].searchParams.get('from'), 'now-6h')
  f.sample.start()
  f.flush()
  assert.equal(f.view.state, 'waiting')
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

test('the practice chat never loads the API that waits for it', async () => {
  const seen = new Set()
  const follow = async (name) => {
    if (seen.has(name)) return
    seen.add(name)
    const source = await readFile(new URL('../public/' + name, import.meta.url), 'utf8')
    for (const [, next] of source.matchAll(/^(?:import|export|\})[^'\n]*'\.\/([\w-]+\.js)'/gm)) await follow(next)
  }
  await follow('conversation-demo.js')
  assert.ok(seen.has('document-window.js') && seen.has('reply-markup.js'))
  assert.equal(seen.has('api.js'), false, 'the hosted demo would never finish loading')
})
