#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { setTimeout as wait } from 'node:timers/promises'
import { irisWorker } from '../lib/iris-worker.mjs'

const usage = `node scripts/iris-worker.mjs init --state DIR --out FILE.json --source codex --interval 6 --budget 4 --quiet true --keep 5 --topics false --hours 72
node scripts/iris-worker.mjs start|run|stop --state DIR
Use absolute paths and separate private and handoff directories. See docs/IRIS-WORKER.md.`

function parse(action, args) {
  if (!['init', 'start', 'run', 'stop'].includes(action)) throw RangeError()
  const names = ['state']
  if (action === 'init') names.push('out', 'source', 'interval', 'budget', 'quiet', 'keep', 'topics', 'hours')
  const options = Object.fromEntries(names.map((name) => [name, { type: 'string' }]))
  const { values, tokens } = parseArgs({ args, options, tokens: true })
  if (tokens.length !== names.length || names.some((key) => !values[key])) throw RangeError()
  const { state, out, source, interval, budget, quiet, keep, topics, hours } = values
  if (action !== 'init') return { state }
  if (![quiet, topics].every((flag) => ['true', 'false'].includes(flag))) throw RangeError()
  if (![interval, budget, keep, hours].every((n) => /^[1-9]\d{0,2}$/.test(n))) throw RangeError()
  return {
    state,
    out,
    hours: Number(hours),
    config: {
      source,
      interval: Number(interval),
      budget: Number(budget),
      keep: Number(keep),
      quiet: quiet === 'true',
      topics: topics === 'true',
    },
  }
}

async function main([action, ...args]) {
  if (action === '--help') return console.log(usage)
  const options = parse(action, args)
  let first = true
  for (;;) {
    const result = await irisWorker(action === 'run' ? 'start' : action, options)
    const { fingerprint, sequence, source, stopped, expired, expires } = result
    if (first) {
      console.log('Iris worker fingerprint ' + fingerprint)
      console.log(source + ' · expires ' + new Date(expires).toISOString())
    }
    if (stopped || expired) return console.log(stopped ? 'Worker stopped.' : 'Assignment expired.')
    if (action !== 'run') return console.log('Published status ' + sequence)
    first = false
    await wait(Math.max(1, Math.min(60000, expires - Date.now())))
  }
}

// Never echo argv, filesystem errors or upstream data to service logs.
main(process.argv.slice(2)).catch(() => {
  console.error('Could not complete the Iris worker command. Check settings and private state.\n' + usage)
  process.exitCode = 1
})
