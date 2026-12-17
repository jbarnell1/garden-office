import { createHash, createPublicKey, sign, verify } from 'node:crypto'
import { releaseInfo, validReleaseConfig } from '../public/release-info.js'
import { validTopics } from '../public/contracts-finding.js'

const format = 'garden-office/iris-release/v1'
const minute = 60000
const day = 1440 * minute
const states = ['waiting', 'checking', 'offline', 'overdue', 'limited', 'paused']
const timestamp = (value) => Number.isSafeInteger(value) && value > 0 && value < 8.64e15

function check(ok) {
  if (!ok) throw RangeError('Invalid Iris bulletin')
}
function fields(value, names) {
  check(
    value &&
      Object.getPrototypeOf(value) === Object.prototype &&
      Object.keys(value).every((key) => names.includes(key)),
  )
}

// No general purpose messages or navigation. Even a paired worker may only
// report the same bounded facts as the local release reader.
function validate(body, now) {
  fields(body, ['sequence', 'at', 'expires', 'stopped', 'watch'])
  const { sequence, at, expires, stopped, watch } = body
  check(Number.isSafeInteger(sequence) && sequence > 0)
  check(timestamp(now) && timestamp(at) && at <= now + 2 * minute)
  check(timestamp(expires) && expires > at && expires <= at + 7 * day)
  fields(watch, ['config', 'items', 'used', 'state', 'lastAttempt', 'lastSuccess', 'failed', 'next'])
  const { config, items, used, state, lastAttempt, lastSuccess, failed, next } = watch
  check(validReleaseConfig(config) && !Object.hasOwn(config, 'quietDesk'))
  check(states.includes(state) && stopped === (state === 'paused'))
  check(Number.isInteger(used) && used >= 0 && used <= config.budget)
  if (state === 'limited') check(used === config.budget)
  if (failed !== undefined || state === 'offline') check(failed === true)
  if (lastAttempt !== undefined || used || failed || state === 'checking' || lastSuccess !== undefined)
    check(timestamp(lastAttempt) && lastAttempt <= at)
  // Attempts record dispatch, successes record completion. A failed or
  // in-flight retry can also make the latest attempt newer than the success.
  if (lastSuccess !== undefined) check(timestamp(lastSuccess) && lastSuccess <= at)
  if (next !== undefined) check(!stopped && timestamp(next) && next <= at + 2 * day)
  check(Array.isArray(items) && items.length <= config.keep)
  const tags = new Set()
  for (const [i, item] of items.entries()) {
    fields(item, ['tag', 'published', 'at', 'unread', 'topics'])
    check(releaseInfo(config.source, item) && item.unread === true && !tags.has(item.tag))
    check(timestamp(item.at) && item.at <= lastSuccess && item.published <= item.at + 2 * minute)
    if (i) check(item.at <= items[i - 1].at && item.published <= items[i - 1].published)
    if (item.topics !== undefined) check(config.topics === true && validTopics(item.topics))
    tags.add(item.tag)
  }
}

function publicBytes(publicKey) {
  check(publicKey.asymmetricKeyType === 'ed25519')
  return publicKey.export({ format: 'der', type: 'spki' })
}
const fingerprint = (der) => createHash('sha256').update(der).digest('hex').slice(0, 24)

export function signingFingerprint(privateKey) {
  return fingerprint(publicBytes(createPublicKey(privateKey)))
}
function decode(text, length) {
  check(typeof text === 'string')
  const bytes = Buffer.from(text, 'base64url')
  check(bytes.length === length && bytes.toString('base64url') === text)
  return bytes
}
const message = (key, body) => Buffer.from(JSON.stringify({ format, key, body }))

export function signBulletin(privateKey, body) {
  validate(body, body.at)
  const key = publicBytes(createPublicKey(privateKey)).toString('base64url')
  const signature = sign(null, message(key, body), privateKey).toString('base64url')
  return JSON.stringify({ format, key, body, signature })
}

// This authenticates a snapshot, including an old one kept for display.
// The importing office must separately pin the fingerprint, enforce expiry
// and advance the high-water mark before accepting it as a new update.
export function verifyBulletin(raw, now = Date.now()) {
  check(typeof raw === 'string' && Buffer.byteLength(raw) <= 32768)
  const packet = JSON.parse(raw)
  fields(packet, ['format', 'key', 'body', 'signature'])
  const { key, body, signature } = packet
  check(packet.format === format)
  validate(body, now)
  check(raw.trim() === JSON.stringify({ format, key, body, signature }))
  const der = decode(key, 44)
  const publicKey = createPublicKey({ key: der, format: 'der', type: 'spki' })
  check(publicBytes(publicKey).equals(der))
  check(verify(null, message(key, body), publicKey, decode(signature, 64)))
  return { fingerprint: fingerprint(der), ...body }
}
