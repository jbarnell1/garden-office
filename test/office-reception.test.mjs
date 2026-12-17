import assert from 'node:assert/strict'
import test from 'node:test'
import { intakeTopic } from '../public/contracts-conversation.js'
import { intakeRequest, intakeGoal, proposedJobs } from '../public/intake-prompt.js'
import { isReception } from '../public/contracts-intake.js'
import { receptionChoices, receptionDesk } from '../public/office-reception.js'
import { currentActivity, codexTools } from '../lib/conversation-activity.mjs'

const maya = { name: 'Maya', topic: intakeTopic, tree: null }
const heading = '### Proposed team\n'
test('bounded proposals supply jobs only, while the human keeps ownership of the goal', () => {
  const proposal = heading + '- Lead: Code\n- Helper: Draw\n- Reviewer: Verify'
  assert.equal(intakeGoal(intakeRequest(' My plan ', proposal)), 'My plan')
  assert.deepEqual(proposedJobs('Some background\n' + proposal), ['Code', 'Draw', 'Verify'])
  assert.deepEqual(proposedJobs(heading + '* Lead: Check the calendar'), ['Check the calendar'])
  for (const body of [
    '- Lead: Draw',
    '',
    heading,
    heading + '- Lead: ' + 'a'.repeat(76),
    heading + '- Helper: Code',
    heading + '- Lead: Code\n- Helper: Draw',
    proposal + '\n- Lead: more',
    proposal + '\nStart now',
    heading + '- Lead: <b>no</b>',
    heading + '- Lead: hidden\u202e!',
    '\x60\x60\x60\n' + proposal,
    heading + '- Lead: Code\n' + '- Helper: Test\n'.repeat(5) + '- Reviewer: Verify',
  ])
    assert.equal(proposedJobs(body), undefined)
})

test('a live project intake takes priority over saved links and excludes team or unrelated names', () => {
  const one = { ...maya, state: 'idle', id: 'one' }
  const two = { ...maya, id: 'two' }
  assert.equal(isReception({ ...one, member: {} }), false)
  const catalog = {
    rows: [one, { ...one, team: 'abc' }, { ...one, topic: 'Other' }, { ...one, tree: 'sibling' }],
    recent: [two, { ...two, open: 'x' }, { ...two, missing: true }],
  }
  assert.deepEqual(receptionChoices(catalog).desks, [one])
  assert.deepEqual(receptionChoices({ ...catalog, rows: [] }).desks, [two])
  assert.deepEqual(receptionChoices(catalog, 'Other').matches, [catalog.rows[2]])
})

test('returning to a saved thread requests review, and a stale catalog cannot open a sheet', async () => {
  const card = { ...maya, id: 'saved' }
  let ready
  const launched = []
  const modal = { open: false }
  const ask = receptionDesk({
    modal,
    available: () => true,
    launch: (v) => launched.push(v),
    catalog: () =>
      new Promise((resolve) => {
        ready = () => resolve({ rows: [], recent: [card] })
      }),
  })
  const first = ask()
  modal.open = true
  ready()
  await first
  assert.equal(launched.length, 0)
  modal.open = false
  const second = ask({ draft: 'Question' })
  ready()
  await second
  assert.equal(launched[0].card, card)
  assert.equal(launched[0].draft, 'Question')
})

test('only recognized provider tools map to specific actions and a prompt alone has no caption', () => {
  const activity = (text, provider = 'codex', type = 'tool') =>
    currentActivity({ state: 'working', messages: [{ type, text }], provider })
  assert.equal(activity(codexTools.fileChange), 'write')
  assert.equal(activity(codexTools.collabAgentToolCall), 'collab')
  assert.equal(activity(codexTools.webSearch), 'search')
  assert.equal(activity(codexTools.webSearch + ' secret'), 'tool')
  assert.equal(activity('Edit', 'copilot'), 'tool')
  assert.equal(activity('Edit', 'claude', 'user'), undefined)
})
