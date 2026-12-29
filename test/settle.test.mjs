import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../public/roster.js'
import { goesHome, unansweredAt } from '../public/settle.js'
import { contact } from '../public/contact.js'
import { isActive } from '../public/architect.js'
import { observe } from '../public/core.js'
import { recordHook, readEvents } from '../observer/index.mjs'
import { projectKey } from '../observer/project.mjs'
import { sendHome } from '../lib/settle.mjs'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const now = Date.UTC(2026, 11, 15, 14, 30)
const minutes = (n) => now - n * 60000
const waiting = (id, session, ago, extra) => ({ id, session, host: 'claude', type: 'waiting', request: 'permission', at: minutes(ago), ...extra })
const at = (events, id) => {
  const people = roster(events, {}, now)
  return unansweredAt(people.find((p) => p.id === id), people, events, now)
}

test('a desk offers its own old requests and its helpers’, never a new one', () => {
  const helper = (id, agent, ago) => waiting(id, 'aa', ago, { agent, parent: 'aa' })
  const lead = { id: 'e0', session: 'aa', host: 'claude', type: 'start', at: minutes(40) }
  assert.deepEqual(at([lead, waiting('e1', 'aa', 20)], 'aa'), ['e1'])
  assert.deepEqual(at([lead, waiting('e1', 'aa', 2)], 'aa'), [])
  assert.deepEqual(at([lead, helper('e2', 'b1', 9), helper('e3', 'b2', 1)], 'aa'), ['e2'])
  assert.deepEqual(at([lead, waiting('e4', 'cc', 20)], 'aa'), [])
  assert.deepEqual(at([lead, waiting('e1', 'aa', 20, { handled: true })], 'aa'), [])
})

test('the office’s own conversations are answered, not marked', () => {
  const events = [waiting('e1', 'aa', 20)]
  const [p] = roster(events, {}, now)
  assert.deepEqual(unansweredAt({ ...p, invited: true }, [p], events, now), [])
  // A status with no line in the log has nothing to mark.
  assert.deepEqual(unansweredAt(p, [p], [], now), [])
})

test('a quiet session leaves when somebody sends it home, and returns when it works', async (t) => {
  const before = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'office-home-'))
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  t.after(async () => {
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
    await rm(root, { recursive: true, force: true })
  })
  const path = join(root, 'project')
  await mkdir(path)
  const key = await projectKey(path)
  const hook = (hook_event_name, ago) =>
    recordHook(key, 'claude', { cwd: path, session_id: 'one', hook_event_name }, Date.now() - ago)
  const connections = { sources: async () => [{ path }] }
  const person = async () => observe(await readEvents(path))[0]
  await hook('UserPromptSubmit', 20000)
  const { id } = await person()
  assert.equal(await sendHome(connections, id), false, 'nobody is sent home in the middle of something')
  await hook('Stop', 10000)
  const events = await readEvents(path)
  assert.equal(goesHome(await person(), events), true)
  assert.equal(goesHome({ ...(await person()), invited: true }, events), false)
  assert.equal(await sendHome(connections, id), true)
  assert.equal(isActive(await person(), Date.now()), false)
  assert.equal(await sendHome(connections, id), false)
  await new Promise((done) => setTimeout(done, 5))
  await hook('UserPromptSubmit', 0)
  assert.equal(isActive(await person(), Date.now()), true)
  await assert.rejects(sendHome(connections, '../'), RangeError)
})

test('a session Claude Code still reports stays, and one lost check is no news', () => {
  const quiet = { type: 'idle', at: now - 30 * 3600000 }
  assert.equal(isActive(quiet, now), false)
  assert.equal(isActive({ ...quiet, history: [{ presence: 'interactive' }] }, now), true)
  const line = contact()
  assert.deepEqual([line.missed(), line.missed()], [false, false])
  line.heard()
  assert.deepEqual([line.missed(), line.missed(), line.missed()], [false, false, true])
})
