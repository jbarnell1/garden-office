import assert from 'node:assert/strict'
import test from 'node:test'
import { driveClient, driveProblem } from '../public/drive-client.js'
import { compose } from '../public/drive.js'
import { buildOffice } from '../public/work.js'
import { roster } from '../public/roster.js'

const session = 'b'.repeat(24)
const initial = { status: 'ok', enabled: true, sessions: [] }
const row = {
  status: 'ok',
  tree: null,
  session,
  type: 'idle',
  name: 'Willow',
  attach: 'claude attach 1a2b3c4d',
}
const at = Date.now()
const create = async (request = async ({ enabled }) => ({ ...initial, enabled })) => {
  const model = driveClient(
    () => {},
    request,
    () => at,
  )
  assert.equal(model.enabled, false)
  await model.enable(true)
  return model
}

test('enter at a requested drawing desk without forging a host seat or leaking launch metadata', async () => {
  const model = await create()
  model.accept('start', row, 2)
  const events = model.merge([], [])
  assert.equal(events.length, 1)
  assert.equal(events[0].session, session)
  assert.ok(!JSON.stringify(events).includes('Willow'))
  assert.ok(!JSON.stringify(events).includes('attach'))
  const people = roster(events, {}, at)
  model.mark(people)
  const office = buildOffice('demo', {}, people, at + 180000)
  const guest = office.occupied.get(2)
  assert.equal(office.floors[0].plan.zones[1], 'review')
  assert.equal(guest.id, session)
  assert.equal(guest.seat, undefined)
  assert.equal(guest.name, 'Willow')
  assert.ok(!JSON.stringify(office.settings).includes('Willow'))
  model.accept('stop', { ...row, type: 'end' })
  assert.equal(model.get(session), undefined)
  assert.equal(model.merge(events, []).at(-1).type, 'end')
})

test('stale listings cannot undo a stop and disabling forgets every owned reference', async () => {
  let release
  const model = await create((body) =>
    body.action === 'enable'
      ? { ...initial, enabled: body.enabled }
      : new Promise((resolve) => (release = resolve)),
  )
  model.accept('start', row, 1)
  const read = model.tick(true)
  model.accept('stop', { ...row, type: 'end' })
  release({ ...initial, sessions: [row] })
  await read
  assert.equal(model.get(session), undefined)
  model.accept('start', row, 1)
  await model.enable(false)
  assert.equal(model.get(session), undefined)
  assert.deepEqual(model.merge([], []), [])
})

test('withdrawn checkout and permission prompts do not expose a live message action', async () => {
  const model = await create()
  const tree = 'd'.repeat(24)
  model.accept('start', { ...row, tree, type: 'waiting' }, 2)
  assert.deepEqual(model.merge([], []), [])
  assert.deepEqual(model.merge([], [{ id: tree, missing: true }]), [])
  assert.equal(model.merge([], [{ id: tree }])[0].type, 'waiting')
  assert.match(compose(model.get(session)), /required disabled/)
  assert.ok(!compose({ ...row, attach: '<output>' }).includes('<output>'))
  assert.match(driveProblem('copy'), /copy/)
  assert.match(driveProblem('constructor'), /No confirmation/)
})
