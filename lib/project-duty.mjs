import { randomBytes } from 'node:crypto'
import { isOpaque } from '../observer/events.mjs'
import { residentFields as only, residentRecord, residentTime } from './resident-store.mjs'
import { dutyReader, relevant, revision } from './project-duty-git.mjs'

const hour = 3600000
const day = 24 * hour
const budget = 8
const token = () => randomBytes(12).toString('hex')
const settings = (value) =>
  ['docs', 'tests', 'architecture'].includes(value.focus) && [1, 4, 24].includes(value.hours)

function valid(body) {
  if (body?.action === 'start') return only(body, ['action', 'focus', 'hours']) && settings(body)
  if (['status', 'tick'].includes(body?.action)) return only(body, ['action'])
  return (
    ['check', 'verify', 'dismiss', 'pause', 'resume', 'retire'].includes(body?.action) &&
    only(body, ['action', 'version']) &&
    isOpaque(body.version)
  )
}

function stored(value, project) {
  if (
    !only(value, ['project', 'day', 'used', 'duty']) ||
    value.project !== project ||
    !residentTime(value.day) ||
    !Number.isInteger(value.used) ||
    value.used < 0 ||
    value.used > budget
  )
    return false
  const d = value.duty
  if (d === null) return true
  if (
    !only(d, [
      'version',
      'identity',
      'checkout',
      'focus',
      'hours',
      'baseline',
      'paused',
      'nextCheck',
      'lastCheck',
      'issue',
      'finding',
    ]) ||
    !isOpaque(d.version) ||
    !isOpaque(d.checkout) ||
    !isOpaque(d.identity) ||
    !settings(d) ||
    !revision(d.baseline) ||
    typeof d.paused !== 'boolean' ||
    !residentTime(d.nextCheck) ||
    !(d.lastCheck === null || (residentTime(d.lastCheck) && d.lastCheck < d.nextCheck)) ||
    (d.issue !== undefined && (!['unavailable', 'changed'].includes(d.issue) || d.lastCheck === null))
  )
    return false
  const f = d.finding
  if (f === undefined) return true
  return (
    !d.issue &&
    d.lastCheck !== null &&
    only(f, ['from', 'to', 'files', 'code', 'docs', 'tests']) &&
    f.from === d.baseline &&
    revision(f.to) &&
    f.to !== f.from &&
    f.from.length === f.to.length &&
    [f.files, f.code, f.docs, f.tests].every((n) => Number.isInteger(n) && n >= 0 && n <= 4194304) &&
    f.code + f.docs + f.tests <= f.files &&
    relevant(d.focus, f)
  )
}

function view(state, issue) {
  const status = 'ok'
  if (!state.duty) return { status, duty: null }
  const { checkout, identity, finding, ...duty } = state.duty
  duty.remaining = budget - state.used
  if (!duty.remaining) duty.nextCheck = Math.max(duty.nextCheck, state.day + day)
  if (issue) duty.issue = issue
  if (finding && !issue && !duty.paused) duty.finding = finding
  return { status, duty }
}

export function projectDuty(root, project, { home, now = Date.now, createReader = dutyReader } = {}) {
  const { transaction } = residentRecord(project, home, 'project-duty.json', stored)

  async function request(body, signal) {
    if (!valid(body)) return { status: 'invalid' }
    const { action } = body
    const reader = createReader(root, signal)
    try {
      const result = await transaction(async (previous, save) => {
        signal?.throwIfAborted()
        const at = now()
        if (!residentTime(at)) throw RangeError()
        const state = previous ?? { project, day: at, used: 0, duty: null }
        if (at >= state.day + day) {
          state.day += Math.floor((at - state.day) / day) * day
          state.used = 0
        }
        const d = state.duty
        async function change(next) {
          signal?.throwIfAborted()
          state.duty = next && { ...next, version: token() }
          await save(state)
          return view(state)
        }
        if (action === 'start') {
          if (d) return { status: 'changed' }
          const { checkout, identity, head } = await reader.snapshot()
          return change({
            checkout,
            identity,
            focus: body.focus,
            hours: body.hours,
            paused: false,
            baseline: head,
            nextCheck: at + body.hours * hour,
            lastCheck: null,
          })
        }
        const read = action === 'status' || action === 'tick'
        if (!read && (!d || d.version !== body.version)) return { status: 'changed' }
        if (!d) return view(state)
        if (action === 'retire') return change(null)
        if (action === 'pause' && !d.paused) return change({ ...d, paused: true })
        if (d.paused && read) return view(state)
        if (d.paused !== (action === 'resume') || action === 'pause') return { status: 'changed' }

        const due = action === 'check' || (action === 'tick' && at >= d.nextCheck)
        if (due && state.used < budget) {
          // Debit before inspecting the trees. A crash or suspended visit
          // leaves no old evidence or immediate automatic retry behind.
          state.used++
          delete d.finding
          await change({ ...d, issue: 'unavailable', lastCheck: at, nextCheck: at + d.hours * hour })
          return { reserved: state.duty }
        }
        if (action === 'check') return { status: 'limited' }
        // No Git subprocess for an idle clock pulse, even when a question
        // is open. Only an on-demand status read can surface old evidence.
        if (action === 'tick') return d.finding ? { status: 'idle' } : view(state)
        if (!read && !d.finding && action !== 'resume') return { status: 'changed' }
        let head
        try {
          head = (await reader.snapshot(d)).head
        } catch {
          return read ? view(state, 'unavailable') : { status: 'unavailable' }
        }
        if (d.finding && head !== d.finding.to) {
          if (read) return view(state, 'changed')
          if (action !== 'resume') return { status: 'changed' }
          delete d.finding
          d.issue = 'changed'
        }
        if (action === 'resume') return change({ ...d, paused: false, nextCheck: at + d.hours * hour })
        if (action === 'dismiss') {
          delete d.finding
          return change({ ...d, baseline: head })
        }
        return view(state)
      })
      signal?.throwIfAborted()
      if (!result.reserved) return result
      const reservation = result.reserved
      let outcome = await reader.compare(reservation).catch(() => ({ issue: 'unavailable' }))
      return await transaction(async (state, save) => {
        signal?.throwIfAborted()
        if (state?.duty?.version !== reservation.version) return { status: 'changed' }
        // The checkout can move while comparing trees or waiting for the
        // writer. Verify folder, branch and HEAD at publication as well.
        if (!outcome.issue) {
          const current = await reader.snapshot(reservation).catch(() => null)
          const expected = outcome.finding?.to ?? outcome.baseline
          if (current?.head !== expected) outcome = { issue: current ? 'changed' : 'unavailable' }
        }
        signal?.throwIfAborted()
        delete reservation.issue
        state.duty = { ...reservation, ...outcome, version: token() }
        await save(state)
        signal?.throwIfAborted()
        return view(state)
      })
    } catch {
      return { status: 'unavailable' }
    }
  }
  return { request }
}
