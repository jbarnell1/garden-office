import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { publishUpdate, readUpdates } from '../observer/status.mjs'
import { stageLabel } from '../public/review-stages.js'

test('stage reports round-trip through local CLI storage with an explicit check outcome', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'garden-checks-'))
  const home = process.env.GARDEN_OFFICE_HOME
  t.after(async () => {
    if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = home
    await rm(dir, { recursive: true, force: true })
  })
  process.env.GARDEN_OFFICE_HOME = join(dir, 'home')
  const cli = async (...args) => {
    const script = fileURLToPath(new URL('../observer/status.mjs', import.meta.url))
    const { stdout } = await promisify(execFile)(process.execPath, [
      script,
      '--enable',
      '--project',
      dir,
      '--seat',
      '2',
      ...args,
    ])
    return JSON.parse(stdout)
  }
  await assert.rejects(cli('--kind', 'checks', '--text', 'Tests passed.'), /--result/)
  await assert.rejects(cli('--inbox', '--result', 'pass'))
  await cli('--kind', 'checks', '--result', 'fail', '--text', 'Keyboard test.')
  await cli('--kind', 'checks', '--result', 'pass')
  await cli('--kind', 'ready')
  await cli('--kind', 'rework', '--text', 'Address the labels.')
  await cli('--kind', 'blocked')
  const notes = await readUpdates(dir)
  assert.deepEqual(notes.map(stageLabel), [
    'Reported checks failed',
    'Reported checks passed',
    'Reported ready for review',
    'Reported rework requested',
    'Reported blocked',
  ])
  assert.equal(notes[0].text, 'Keyboard test.')
  assert.equal(notes[0].result, 'fail')
  assert.equal(notes[1].result, 'pass')
  assert.equal(notes[2].text, stageLabel(notes[2]))
  assert.equal(notes[3].text, 'Address the labels.')
  assert.deepEqual(await cli('--inbox'), [])
  assert.equal(
    notes.every((n) => n.seat === 2 && n.to === undefined),
    true,
  )
})

test('stage notes reject invented outcomes, ambiguous recipients and extraneous fields before writing', async () => {
  const enabled = { enabled: true }
  for (const fields of [
    { kind: 'checks', result: 'passed' },
    { kind: 'checks', result: ['pass'] },
    { kind: 'checks', result: '__proto__' },
    { kind: 'checks', result: 'pass', text: 'x'.repeat(281) },
    { kind: 'blocked', text: 'two\nlines' },
    { kind: 'ready', to: 3 },
    { kind: 'rework', ticket: 'USER-1' },
    { kind: 'rework', result: 'fail' },
    { kind: 'reply', text: 'Hi', to: 2, result: 'pass' },
    { kind: 'status', text: 'Hi', result: 'pass' },
  ])
    await assert.rejects(
      publishUpdate('', { seat: 1, ...fields }, enabled),
      (err) => err instanceof RangeError && !err.message.includes('project folder'),
    )
  await assert.rejects(publishUpdate('', { seat: 1, kind: 'ready' }), /explicitly/)
})
