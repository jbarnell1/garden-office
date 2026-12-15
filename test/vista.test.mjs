import test from 'node:test'
import assert from 'node:assert/strict'
import { floorPlan } from '../public/blocking.js'
import { outdoors } from '../public/garden.js'
import { observe, signalRows } from '../public/core.js'
import { fromHook } from '../observer/events.mjs'

test('window panoramas meet at the corner and respond to light, motion settings and camera', () => {
  for (const floor of [0, 1]) {
    const { scene, update } = outdoors(floorPlan({ floor }), 'Winter')
    const [rear, left] = scene.children.filter((mesh) => mesh.name === 'Lake panorama')
    const u = rear.material.uniforms
    assert.equal(left.material, rear.material)
    assert.equal(rear.geometry.attributes.uv.getX(0), left.geometry.attributes.uv.getX(1))
    assert.equal(u.winter.value, 1)
    update(5, 0, true, 480, 0.495, 0.51)
    assert.equal(u.phase.value, 0)
    assert.equal(u.drift.value, 0)
    assert.equal(u.tick.value, 5)
    update(15, 0, true, 980, 0.87, 0.65, true)
    assert.equal(u.tick.value, 0)
    assert.equal(u.gold.value, 1)
    assert.ok(u.drift.value > 0)
    update(23, 1, false, 1020)
    assert.equal(u.dusk.value, 1)
  }
})
test('signal snapshot merges selected desks and only passes display fields', () => {
  const record = (i, fields) =>
    fromHook('a'.repeat(24), 'claude', { session_id: 'parent', prompt: 'PRIVATE', ...fields }, 1000 + i)
  const records = [
    record(1, { hook_event_name: 'SessionStart', model: 'claude-sonnet-4-5' }),
    record(2, { hook_event_name: 'SubagentStart', agent_id: 'child' }),
    record(3, { hook_event_name: 'PreToolUse', agent_id: 'child', tool_name: 'Edit' }),
    record(4, { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' }),
  ]
  const pair = observe(records, 1006)
  assert.equal(pair[1].parent, pair[0].id)
  const output = signalRows(pair)
  assert.deepEqual(
    output.map((r) => r.title),
    ['Needs you', 'Editing', 'Subagent started', 'Session started'],
  )
  assert.deepEqual(
    output.map((r) => r.desk),
    [0, 1, 1, 0],
  )
  assert.equal(output.at(-1).model, 'claude-sonnet-4-5')
  assert.equal(output[0].host, 'Claude Code')
  assert.equal(output[0].model, undefined)
  assert.equal(signalRows([undefined, pair[1]], 1)[0].title, 'Editing')
  assert.deepEqual(signalRows([undefined, undefined]), [])
  for (const id of ['PRIVATE', pair[0].id, pair[1].id]) assert.ok(!JSON.stringify(output).includes(id))
})
