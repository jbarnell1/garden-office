import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectSignals, releaseFit } from '../public/release-fit.js'
import { releaseDraft } from '../public/release-draft.js'
import { briefProblem } from '../public/contracts-team.js'

const now = Date.UTC(2026, 11, 16, 12)
const session = 'a'.repeat(24)
const agent = 'b'.repeat(24)
const day = 86400000
const event = { host: 'codex', type: 'waiting', request: 'permission', session, at: now }
const watch = {
  id: 'watch',
  version: 'version',
  config: { source: 'codex', topics: true },
  items: [
    { tag: 'v3', published: now, topics: ['worktrees', 'approvals', 'delegation'] },
    { tag: 'v2', published: now - day, topics: ['approvals', 'delegation'] },
    { tag: 'v1', published: now - 2 * day, topics: ['delegation'] },
  ],
}
const pick = { watchId: watch.id, watchVersion: watch.version, source: 'codex', ...watch.items[0] }

test('one same-provider observation takes priority over mere recurrence', () => {
  const choose = (events, trees) => releaseFit(watch, 'v3', projectSignals('codex', events, trees, now))
  const fallback = choose(
    [
      { ...event, host: 'claude' },
      { ...event, at: now + 1 },
      { ...event, session: null },
      { ...event, at: now - 7 * day - 1 },
      { ...event, request: 'question' },
    ],
    [{ id: session }, { id: session }, { id: agent, missing: true }],
  )
  assert.equal(fallback.label, 'Delegation')
  assert.equal(fallback.observation, undefined)
  assert.equal(fallback.recurring, 3)
  assert.deepEqual(
    fallback.sources.map((s) => s.tag),
    ['v3', 'v2'],
  )
  const fit = choose([event])
  assert.equal(fit.label, 'Permissions')
  assert.match(fit.observation, /permission request/)
  assert.equal(choose([], [{ id: session }, { id: agent }]).label, 'Worktrees')
  assert.equal(choose([{ ...event, agent }]).label, 'Delegation')
})

test('every matched topic has one check and a reason to stop, even with no activity', () => {
  for (const id of ['worktrees', 'delegation', 'approvals', 'tools', 'review', 'context']) {
    const next = { ...watch, items: [{ ...watch.items[0], topics: [id] }] }
    const study = releaseFit(next, 'v3')
    assert.ok(study.question && study.test && study.stop)
    assert.equal(study.sources.length, 1)
    assert.equal(study.observation, undefined)
  }
  for (const topics of [[], ['unknown'], ['tools', 'tools'], undefined])
    assert.equal(releaseFit({ ...watch, items: [{ ...watch.items[0], topics }] }, 'v3'), undefined)
  assert.equal(releaseFit({ ...watch, config: { source: 'codex' } }, 'v3'), undefined)
  assert.equal(releaseFit(watch, 'v4'), undefined)
})

test('draft uses trusted tags and authored checks only, never raw activity or release notes', () => {
  const signals = projectSignals('codex', [{ ...event, task: 'my secret' }], [], now)
  const { study, proposal, text, experiment } = releaseDraft(
    watch,
    { ...pick, topics: ['tools'], url: 'https://example.invalid' },
    signals,
  )
  assert.equal(study.label, 'Permissions')
  assert.equal(briefProblem(proposal.goal, proposal.context), undefined)
  assert.equal(briefProblem(experiment.goal, experiment.context), undefined)
  assert.match(
    experiment.context,
    /Planning only.*baseline.*isolated checkout.*independent reviewer.*roll back/,
  )
  assert.equal(releaseDraft(watch, pick).experiment, undefined)
  for (const content of [text, proposal.context, experiment.context]) {
    assert.match(content, /denied sample edit/)
    assert.match(content, /github.com\/openai\/codex\/releases\/tag\/v2/)
    assert.doesNotMatch(content, /permission request appeared|my secret|example.invalid|v1\b/)
    assert.equal(content.includes(session), false)
  }
  assert.equal(releaseDraft({ ...watch, version: 'other' }, pick, signals), undefined)
  assert.equal(releaseDraft({ ...watch, config: { source: 'codex' } }, pick, signals), undefined)
})
