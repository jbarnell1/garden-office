import { isDeepStrictEqual } from 'node:util'
import { isOpaque } from '../public/contracts-identity.js'
import { validReleaseConfig } from '../public/release-info.js'
import { verifyBulletin } from './bulletin.mjs'

const minute = 60000
const states = new Set(['paused', 'waiting', 'checking', 'limited', 'overdue', 'offline'])

// Remote state deliberately lacks a local due time. Corruption that removes
// the remote binding must not turn the file into permission to make requests.
export function validRemote(w, time) {
  const r = w.remote
  return (
    r &&
    Object.getPrototypeOf(r) === Object.prototype &&
    Object.keys(r).every((k) =>
      ['fingerprint', 'sequence', 'at', 'expires', 'stopped', 'state', 'used', 'next'].includes(k),
    ) &&
    isOpaque(r.fingerprint) &&
    Number.isSafeInteger(r.sequence) &&
    r.sequence > 0 &&
    time(r.at) &&
    time(r.expires) &&
    r.at < r.expires &&
    r.expires - r.at <= 7 * 86400000 &&
    typeof r.stopped === 'boolean' &&
    states.has(r.state) &&
    (r.next === undefined || time(r.next)) &&
    Number.isInteger(r.used) &&
    r.used >= 0 &&
    r.used <= w.config.budget &&
    w.paused === false &&
    w.pending === undefined &&
    w.due === undefined
  )
}

export function remoteStatus(remote, now) {
  const state = remote.stopped
    ? 'stopped'
    : now >= remote.expires
      ? 'expired'
      : now - remote.at > 5 * minute || now < remote.at - 2 * minute
        ? 'stale'
        : 'snapshot'
  return {
    remote,
    used: remote.used,
    state,
    ...(state === 'snapshot' && remote.next && { next: remote.next }),
  }
}

export function acceptBulletin(data, input, at, token) {
  const w = data.watch
  const pairing = input.action === 'pair'
  if (pairing ? !!w : !w?.remote || w.id !== input.id || w.version !== input.version) return 'changed'
  let report
  try {
    report = verifyBulletin(input.raw, at)
  } catch {
    return 'invalidReport'
  }
  const { fingerprint, sequence, at: observed, expires, stopped, watch } = report
  if (fingerprint !== (pairing ? input.fingerprint : w.remote.fingerprint)) return 'wrongWorker'
  if (expires <= at || (pairing && stopped)) return 'ended'
  const { config, items, used, state, next, lastAttempt, lastSuccess, failed } = watch
  if (!validReleaseConfig(config)) return 'invalidReport'
  if (pairing) {
    if (config.source !== input.source || !!config.topics !== input.topics || config.keep !== input.keep)
      return 'wrongScope'
  } else {
    const old = w.remote
    if (old.stopped || old.expires <= at) return 'ended'
    if (
      expires !== old.expires ||
      ['source', 'topics', 'interval', 'budget', 'keep', 'quiet'].some((k) => config[k] !== w.config[k])
    )
      return 'wrongScope'
    if (sequence < old.sequence || observed < old.at) return 'older'
    if (sequence === old.sequence) return 'unchanged'
    if ((lastAttempt ?? 0) < (w.lastAttempt ?? 0) || (lastSuccess ?? 0) < (w.lastSuccess ?? 0)) return 'older'
  }
  const previous = new Map(w?.items.map((i) => [i.tag, i]))
  // The worker never owns this project's read state or linked conversation.
  const entries = items.map(({ tag, published, at, topics }) => {
    const saved = previous.get(tag)
    const prior = saved?.published === published ? saved : undefined
    return {
      tag,
      published,
      at: prior?.at ?? at,
      unread: prior?.unread ?? true,
      ...(topics && { topics }),
      ...(prior?.decision && { decision: prior.decision }),
      ...(prior?.follow && { follow: true }),
    }
  })
  data.watch = {
    id: w?.id ?? token(),
    config: { ...config, ...((pairing ? input.quietDesk : w.config.quietDesk) && { quietDesk: true }) },
    remote: {
      fingerprint,
      sequence,
      at: observed,
      expires,
      stopped,
      used,
      state,
      ...(next !== undefined && { next }),
    },
    items: entries,
    paused: false,
    failed: !!failed,
    lastAttempt,
    lastSuccess,
    ...(w?.discussion && { discussion: w.discussion }),
  }
  // A heartbeat alone should never invalidate a finding under review.
  // The signed sequence still advances under the same storage lock.
  if (
    w &&
    isDeepStrictEqual(
      { ...w, version: undefined, remote: { ...w.remote, sequence, at: observed } },
      { ...data.watch, version: undefined },
    )
  ) {
    data.watch.version = w.version
  }
  return 'ok'
}
