import { lstat, mkdir, mkdtemp, realpath, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, isAbsolute, relative } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { findClaude } from '../../lib/drive-cli.mjs'
import { relayDesk } from './relay-desk.mjs'
import { brief, measure, parseCases, seeds, focus } from './relay-cases.mjs'

const hour = 3600000
const record = (dir, name, data) =>
  writeFile(join(dir, name + '.json'), JSON.stringify(data, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
    flush: true,
  })
async function stopped(dir) {
  return lstat(join(dir, 'STOP')).then(
    () => true,
    (err) => err.code !== 'ENOENT',
  )
}

// The directory is a single-use ledger. Never resume an interrupted claim.
// A second launch must use a deliberately new, separately authorized directory.
export async function trial(
  { dir, until, turns, binary, signal },
  { now = Date.now, wait = sleep, find = findClaude, run = relayDesk } = {},
) {
  const started = now()
  if (
    !isAbsolute(dir) ||
    !isAbsolute(binary) ||
    !Number.isSafeInteger(until) ||
    until <= started ||
    until - started > 8 * hour ||
    !Number.isInteger(turns) ||
    turns < 1 ||
    turns > focus.length
  )
    throw RangeError()
  const cli = await find([])
  if (!cli?.stamp || relative(cli.file, binary)) throw Error('Check the native Claude executable.')
  await mkdir(dir, { mode: 0o700 })
  const key = await lstat(dir, { bigint: true })
  const check = async () => {
    const file = await lstat(dir, { bigint: true })
    if (
      file.dev !== key.dev ||
      file.ino !== key.ino ||
      !file.isDirectory() ||
      relative(dir, await realpath(dir))
    )
      throw Error()
    return signal.aborted || now() >= until || now() < started || (await stopped(dir))
  }
  const history = []
  let state = 'stopped',
    calls = 0
  try {
    await record(dir, 'assignment', {
      started,
      until,
      turns,
      goal: 'Verify same-desk handoffs',
      provider: 'claude',
      source: 'prepared Codex checkpoint',
      pid: process.pid,
    })
    history.push(...(await measure(seeds)))
    await record(dir, 'baseline', history)
    if (history.some((row) => !row.passed)) throw Error()
    let next = started
    for (let index = 0; index < turns; index++) {
      while (now() < next && !(await check())) await wait(Math.min(next - now(), 5000))
      if (await check()) break
      const current = await find([])
      if (current?.stamp !== cli.stamp || current.file !== cli.file) throw Error()
      const text = brief(index, history)
      const cwd = await mkdtemp(join(await realpath(tmpdir()), 'iris-relay-'))
      let response
      const abort = new AbortController()
      let timer
      try {
        await record(dir, 'claim-' + index, { at: now(), focus: focus[index], text })
        if (await check()) break
        const deadline = AbortSignal.timeout(Math.max(1, Math.min(until - now(), 120000)))
        timer = setInterval(async () => {
          try {
            if (await check()) abort.abort()
          } catch {
            abort.abort()
          }
        }, 1000)
        calls++
        response = await run({ cwd, binary, text, signal: AbortSignal.any([signal, deadline, abort.signal]) })
        if (deadline.aborted || abort.signal.aborted || (await check())) break
      } finally {
        clearInterval(timer)
        await rmdir(cwd).catch(() => {})
      }
      const rows = await measure(parseCases(response), history)
      await record(dir, 'result-' + index, { at: now(), prior: history.length, rows })
      history.push(...rows)
      if (rows.some((row) => !row.passed)) {
        state = 'review'
        break
      }
      if (!rows.length) {
        state = 'no new cases'
        break
      }
      next = now() + hour
      if (index === turns - 1) state = 'complete'
    }
  } catch {
    state = 'unconfirmed'
  }
  const outcome = { at: now(), state, calls, verified: history.filter((row) => row.passed).length }
  await record(dir, 'outcome', outcome)
  return outcome
}
