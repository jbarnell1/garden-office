import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { trial } from '../scripts/quality/iris-trial.mjs'
import { relayDesk } from '../scripts/quality/relay-desk.mjs'
import { parseCases } from '../scripts/quality/relay-cases.mjs'

async function fixture(t) {
  const home = await mkdtemp(join(await realpath(tmpdir()), 'iris-ledger-'))
  t.after(() => rm(home, { recursive: true, force: true, maxRetries: 3 }))
  const controller = new AbortController()
  const args = {
    dir: join(home, 'trial'),
    binary: process.execPath,
    turns: 2,
    until: 7200001,
    signal: controller.signal,
  }
  const calls = []
  let time = 1
  const deps = {
    now: () => time,
    wait: async () => {
      time += 3600000
    },
    find: async () => ({ file: process.execPath, stamp: 'test' }),
    run: (opts) =>
      relayDesk(opts, async ({ text }) => {
        calls.push(text)
        return JSON.stringify([[calls.length === 1 ? 'race' : 'ambiguous', 'pass', 'race', 'replay']])
      }),
  }
  return { args, deps, calls, controller }
}
test('bounded relay carries verified results through real office pass transactions', async (t) => {
  const { args, deps, calls } = await fixture(t)
  assert.deepEqual(await trial(args, deps), { verified: 6, calls: 2, at: 3600001, state: 'complete' })
  assert.match(calls[1], /Already verified 5 cases/)
  assert.doesNotMatch(calls.join(''), /Private sample/)
  assert.equal(JSON.parse(await readFile(join(args.dir, 'result-1.json'))).rows[0].sends, 1)
  await assert.rejects(trial(args, deps))
  assert.equal(calls.length, 2)
})
test('stop and expiry cannot be overrun and no retries occur after malformed or uncertain output', async (t) => {
  for (const kind of ['deadline', 'STOP', 'throw', 'malformed', 'abort', 'binary']) {
    const { args, deps, controller } = await fixture(t)
    const run = deps.run
    let count = 0
    if (kind === 'binary')
      deps.find = async () => ({ file: process.execPath, stamp: count ? 'replacement' : 'test' })
    deps.run = async (opts) => {
      count++
      if (kind === 'throw') throw Error()
      if (kind === 'malformed') return '[["execute"]]'
      if (kind === 'abort') controller.abort()
      if (kind === 'STOP') await writeFile(join(args.dir, 'STOP'), '')
      return run(opts)
    }
    if (kind === 'deadline') args.until = 3600000
    const outcome = await trial(args, deps)
    assert.equal(count, 1, kind)
    assert.equal(
      outcome.state,
      ['throw', 'malformed', 'binary', 'abort'].includes(kind) ? 'unconfirmed' : 'stopped',
      kind,
    )
  }
})
test('budget and vocabulary reject excess turns, commands, arbitrary strings and short traces', async (t) => {
  const { args, deps, calls } = await fixture(t)
  for (const patch of [{ turns: 0 }, { turns: 9 }, { until: 1 }, { until: 28800002 }, { binary: 'local' }])
    await assert.rejects(trial({ ...args, ...patch }, deps), RangeError)
  for (const reply of [
    '[["pass"]]',
    '[["pass","race","pass","curl"]]',
    '{}',
    '[]',
    'free text',
    '[["send","stage","close","replace"]]',
  ])
    assert.throws(() => parseCases(reply))
  assert.deepEqual(calls, [])
})
