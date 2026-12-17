import { createPrivateKey, generateKeyPairSync, randomBytes } from 'node:crypto'
import { lstat, mkdir } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { checkedDirectory, localPath, readSettings, replaceSettings } from '../observer/hook-file.mjs'
import { isOpaque } from '../observer/events.mjs'
import { validReleaseConfig } from '../public/release-info.js'
import { signBulletin, signingFingerprint, verifyBulletin } from './bulletin.mjs'
import { readRelease } from './release-reader.mjs'
import { resident } from './resident.mjs'

function check(ok) {
  if (!ok) throw RangeError('Check the private Iris worker state and output location.')
}

const outside = (dir, path) => {
  const rel = relative(dir, path)
  return isAbsolute(rel) || /^\.\.(?:[\\/]|$)/.test(rel)
}

function outputFile(state, output) {
  const path = localPath(output)
  const dir = dirname(path)
  check(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}\.json$/.test(basename(path)))
  // A user might sync the entire handoff folder. Keep it separate from keys.
  check(outside(state, dir) && outside(dir, state))
  return { dir, path }
}

async function privateDirectory(path, create) {
  if (create) {
    await checkedDirectory(dirname(path))
    await mkdir(path, { mode: 0o700 })
  }
  await checkedDirectory(path, false, true)
  if (process.platform !== 'win32') check(!((await lstat(path)).mode & 0o077))
}

function outcome(result) {
  check(result.status === 'ok' && result.watch && !result.watch.remote)
  return result.watch
}

function snapshot(w) {
  const { config, items, used, state } = w
  const watch = { config, items, used, state }
  for (const key of ['lastAttempt', 'lastSuccess', 'failed', 'next']) {
    if (w[key] !== undefined) watch[key] = w[key]
  }
  return watch
}

async function publish(file, raw, report, now) {
  const before = await readSettings(file, true)
  if (before.state !== 'absent') {
    if (before.source === raw) return
    const previous = verifyBulletin(before.source, now)
    check(
      previous.fingerprint === report.fingerprint && previous.sequence < report.sequence && !previous.stopped,
    )
  }
  await replaceSettings(file, before, raw)
}

function summary(report, expired = false) {
  const { fingerprint, sequence, expires, stopped, watch } = report
  return { fingerprint, sequence, expires, stopped, expired, source: watch.config.source }
}

// One heartbeat. The CLI runs this repeatedly, reloading the same signed
// assignment and durable scheduler state each time, including after a reboot.
export async function irisWorker(action, options, { now = Date.now, get = fetch } = {}) {
  const state = localPath(options.state)
  const init = action === 'init'
  check(init || action === 'start' || action === 'stop')
  if (init) {
    check(validReleaseConfig(options.config) && typeof options.config.topics === 'boolean')
    check(!Object.hasOwn(options.config, 'quietDesk'))
    check(Number.isInteger(options.hours) && options.hours >= 1 && options.hours <= 168)
    const file = outputFile(state, options.out)
    await checkedDirectory(file.dir, false, true)
    check((await readSettings(file, true)).state === 'absent')
  } else check(Object.keys(options).every((key) => key === 'state'))
  await privateDirectory(state, init)
  const secret = { dir: state, path: join(state, 'worker.json') }
  const before = await readSettings(secret, true)
  const saved = before.value
  check(init ? before.state === 'absent' : !before.state && isOpaque(saved?.project) && isOpaque(saved.id))
  const project = init ? randomBytes(12).toString('hex') : saved.project
  const file = outputFile(state, init ? options.out : saved.out)
  const prior = init ? undefined : verifyBulletin(saved.raw, now())
  const expires = prior?.expires ?? now() + options.hours * 3600000
  // Stop and expiry are terminal. Keep only the signed snapshot so a failed
  // handoff can be retried without retaining authority to sign another one.
  async function expire() {
    if (saved.privateKey) {
      const { privateKey, ...ended } = saved
      await replaceSettings(secret, before, JSON.stringify(ended))
    }
    return summary(prior, true)
  }
  if (prior?.stopped) {
    await publish(file, saved.raw, prior, now())
    return summary(prior)
  }
  if (prior && (!saved.privateKey || now() >= expires)) return expire()
  if (prior) check(now() >= prior.at)
  const key = init
    ? generateKeyPairSync('ed25519').privateKey
    : createPrivateKey({ key: Buffer.from(saved.privateKey, 'base64'), type: 'pkcs8', format: 'der' })
  if (prior) check(signingFingerprint(key) === prior.fingerprint)
  const config = prior?.watch.config ?? options.config
  let reading
  const desk = await resident(project, {
    home: state,
    now,
    read(source, signal, topics) {
      reading = (async () => {
        // Revalidate after reservation so a concurrent stop cannot start a new read.
        const current = await readSettings(secret, true)
        const remaining = expires - now()
        check(current.source === before.source && remaining > 0 && !signal.aborted)
        check(source === config.source && !!topics === config.topics)
        const limit = AbortSignal.any([signal, AbortSignal.timeout(Math.min(remaining, 10000))])
        const release = await readRelease(source, limit, get, config.topics)
        check(release.published <= now() + 120000 && now() < expires)
        return release
      })()
      return reading
    },
  })
  try {
    const result = await desk.request(init ? { action: 'start', config } : { action: 'status' })
    let watch = result.watch
    // A broken scheduler cannot authorize a read. Its loss must still allow
    // revoking the key, using only the last signed facts as the final report.
    if (action === 'stop' && (watch?.id !== saved.id || !isDeepStrictEqual(watch.config, config))) {
      watch = { ...prior.watch, id: saved.id, state: 'paused' }
      delete watch.next
    } else watch = outcome(result)
    if (prior) {
      check(watch.id === saved.id && isDeepStrictEqual(watch.config, config))
      if (action === 'stop' && watch.state !== 'paused') {
        watch = outcome(await desk.request({ action: 'pause', id: watch.id, version: watch.version }))
      } else if (action === 'start' && watch.state !== 'paused') {
        const tick = outcome(await desk.tick())
        // Another process owns this attempt. Let it publish the result, or
        // let the durable reservation lapse if that process disappeared.
        if (!reading && tick.state === 'checking') return summary(prior)
        if (reading) {
          await reading.catch(() => {})
          await setImmediate() // allow resident to queue its durable completion
        }
        watch = outcome(await desk.request({ action: 'status' }))
        check(watch.id === saved.id && isDeepStrictEqual(watch.config, config))
      }
    }
    const at = now()
    if (prior && at >= expires) return expire()
    const sequence = (prior?.sequence ?? 0) + 1
    const stopped = watch.state === 'paused'
    const raw = signBulletin(key, { sequence, at, expires, stopped, watch: snapshot(watch) })
    const report = verifyBulletin(raw, at)
    if (prior) check(report.fingerprint === prior.fingerprint && at >= prior.at)
    const record = { project, id: watch.id, out: file.path, raw }
    if (!stopped) record.privateKey = key.export({ type: 'pkcs8', format: 'der' }).toString('base64')
    // Reserve the sequence first. Losing a publish can skip a number, never reuse one.
    await replaceSettings(secret, before, JSON.stringify(record))
    await publish(file, raw, report, at)
    return summary(report)
  } finally {
    await desk.close()
  }
}
