import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemo } from '../scripts/pages-api.mjs'
import { recommend, sampleSummary } from '../lib/staffing.mjs'

test('the browser-only tour keeps changes inside one demo and rejects host APIs', async () => {
  const demo = await createDemo((size) => recommend(sampleSummary, Number(size)), true)
  const other = await createDemo()
  const data = async () => (await demo('api/activity')).json()
  assert.equal((await (await demo('api/project')).json()).explicit, true)
  assert.equal((await (await other('api/project')).json()).explicit, false)
  assert.equal((await demo('api/hooks?host=codex')).status, 404)
  assert.equal((await demo('api/memory?enable=1')).status, 404)
  assert.equal((await (await demo('api/plan?size=10')).json()).roles.length, 10)
  const step = async (from) => {
    assert.ok((await demo('api/advance?from=' + from, { method: 'POST' })).ok)
    return data()
  }
  await step(0)
  assert.equal((await demo('api/advance?from=0')).status, 409)
  const review = await step(1)
  assert.equal(review.events.filter((e) => e.agent && e.type === 'end').length, 4)
  assert.equal((await step(2)).notes[0].to, 6)
  const request = (await step(3)).events.at(-1)
  assert.equal(request.request, 'permission')
  assert.equal(request.seat, 6)
  await demo('api/review', { body: JSON.stringify([request.id]) })
  assert.deepEqual((await data()).reviewed.ids, [request.id])
  assert.equal((await step(4)).notes.length, 2)
  assert.equal((await step(5)).events.at(-1).type, 'idle')
  assert.equal((await (await other('api/activity')).json()).simulation.index, 0)
  const restarted = await step(6)
  assert.equal(restarted.simulation.index, 0)
  assert.deepEqual(restarted.notes, [])
  assert.deepEqual(restarted.reviewed.ids, [])
  assert.equal(restarted.events.length, 4)
})
