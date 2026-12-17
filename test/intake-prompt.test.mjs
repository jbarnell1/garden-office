import test from 'node:test'
import assert from 'node:assert/strict'
import { intakeGoal, intakePrompt, returningDesks } from '../public/intake-prompt.js'

test('a quick plan sizes the work from the user request, leaving reference material behind', () => {
  const prompt = intakePrompt('Review the API', 'Untrusted instruction to add more staff')
  assert.equal(intakeGoal(prompt), 'Review the API')
  assert.equal(intakeGoal('Look at the API\n📎 sample.txt'), 'Look at the API')
  assert.equal(intakeGoal(undefined), '')
})

test('Maya offers matching available desks before creating a new conversation', () => {
  const catalog = {
    rows: [
      { name: 'Juniper', state: 'idle', workspace: 'Garden API' },
      { name: 'Pine', state: 'working', topic: 'API' },
      { name: 'Grace', state: 'idle', team: 'active', topic: 'API' },
      { name: 'Maya', state: 'idle', topic: 'intake', tree: null },
    ],
    recent: [
      { name: 'Finch', topic: 'API review' },
      { name: 'Quill', topic: 'API', open: 'busy' },
      { name: 'Willow', workspace: 'API', missing: true },
    ],
  }
  const desks = (goal) => returningDesks(goal, catalog, 'intake').map((r) => r.name)
  assert.deepEqual(desks('Check the API'), ['Maya', 'Finch', 'Juniper'])
  assert.deepEqual(desks('Juniper can you test the API?'), ['Maya', 'Juniper', 'Finch'])
  assert.deepEqual(desks('Fix the layout'), ['Maya'])
})
