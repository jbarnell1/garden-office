import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { trial } from '../scripts/quality/iris-trial.mjs'
import { relayDesk } from '../scripts/quality/relay-desk.mjs'
import { readTrial } from '../public/relay-story.js'
import { measure, parseCases } from '../scripts/quality/relay-cases.mjs'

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
  const reasons = {
    deadline: 'deadline',
    STOP: 'cancelled',
    throw: 'response',
    empty: 'response',
    malformed: 'format',
    abort: 'cancelled',
    binary: 'startup',
    failure: 'evaluation',
    collision: 'record',
    clock: 'clock',
  }
  for (const [kind, reason] of Object.entries(reasons)) {
    const { args, deps, controller } = await fixture(t)
    const run = deps.run
    let count = 0
    if (kind === 'binary')
      deps.find = async () => ({ file: process.execPath, stamp: count ? 'replacement' : 'test' })
    deps.run = async (opts) => {
      count++
      if (kind === 'throw') throw Error('secret error')
      if (kind === 'empty') return ' '
      if (kind === 'collision') await writeFile(join(args.dir, 'result-0.json'), 'secret fixture')
      if (kind === 'malformed') return '[["execute"]]'
      if (kind === 'abort') controller.abort()
      if (kind === 'STOP') await writeFile(join(args.dir, 'STOP'), '')
      return run(opts)
    }
    if (kind === 'deadline') args.until = 3600000
    if (kind === 'clock') {
      let at = 2
      deps.wait = async () => {
        at = 1
      }
      deps.now = () => at
    }
    if (kind === 'failure')
      deps.evaluate = (traces, history) => {
        if (history) throw Error('secret error')
        return measure(traces)
      }
    const outcome = await trial(args, deps)
    assert.equal(count, 1, kind)
    assert.equal(
      outcome.state,
      ['deadline', 'STOP', 'clock'].includes(kind) ? 'stopped' : 'unconfirmed',
      kind,
    )
    assert.equal(outcome.reason, reason, kind)
    assert.equal(outcome.verified, ['deadline', 'binary', 'clock'].includes(kind) ? 5 : 4, kind)
    const raw = await readFile(join(args.dir, 'outcome.json'), 'utf8')
    assert.deepEqual(JSON.parse(raw), outcome)
    assert.doesNotMatch(raw, /secret|execute/)
    assert.equal(readTrial(raw).summary.review, true)
    if (kind === 'collision')
      assert.equal(await readFile(join(args.dir, 'result-0.json'), 'utf8'), 'secret fixture')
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

test('a replaced assignment directory never receives a result or an outcome', async (t) => {
  const { args, deps } = await fixture(t)
  deps.run = async () => {
    await rename(args.dir, args.dir + '-original')
    await mkdir(args.dir)
    return '[["race","pass","race","replay"]]'
  }
  await assert.rejects(trial(args, deps))
  assert.deepEqual(await readdir(args.dir), [])
})

test('an in-flight timeout stays unconfirmed and never repeats the claim', async (t) => {
  const { args, deps } = await fixture(t)
  // The fixture clock stays fixed while the native turn timer expires.
  args.until = 25
  deps.run = async ({ signal }) => {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 2000)
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer)
          reject(Error('private text'))
        },
        { once: true },
      )
    })
  }
  const outcome = await trial(args, deps)
  assert.deepEqual(outcome, { at: 1, state: 'unconfirmed', reason: 'timeout', calls: 1, verified: 4 })
  assert.deepEqual((await readdir(args.dir)).sort(), [
    'assignment.json',
    'baseline.json',
    'claim-0.json',
    'outcome.json',
  ])
})
