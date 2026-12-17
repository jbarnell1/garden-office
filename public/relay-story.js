import { attempts, invalidates, expected, validTrialTrace } from './contracts-relay.js'

const maxSize = 16384
const actions = {
  send: 'Start a new turn at the original desk',
  finish: 'Try to finish the active turn',
  stage: 'Try to attach a file',
  replace: 'Change the provider application',
  race: 'Submit the same approval twice at once',
  suspend: 'Switch projects',
  pass: 'Submit the original approval',
  replay: 'Submit that approval again',
  close: 'Close the original conversation',
  fail: 'Simulate a startup failure',
  decline: 'Decline the handover',
  interrupt: 'Try to interrupt the active turn',
  ambiguous: 'Simulate a lost acknowledgement',
}
const reasons = {
  send: 'A new turn made the old note stale.',
  stage: 'A file was added after the preview.',
  replace: 'The application changed after review.',
  suspend: 'Switching projects cancelled the preview.',
  close: 'The original desk closed before the transfer.',
  decline: 'The handover was declined.',
}
function outcome(trace, counts) {
  const before = trace.slice(
    0,
    trace.findIndex((step) => attempts.includes(step)),
  )
  if (!counts.opens)
    return [
      reasons[before.find((step) => invalidates.includes(step))],
      'The new provider should receive nothing.',
    ]
  if (!counts.sends)
    return ['The new provider failed to start.', 'The original desk should remain available.']
  if (!counts.successes)
    return [
      'The acknowledgement went missing.',
      'One send may have reached the provider. Retrying could duplicate it.',
    ]
  return ['The desk changed providers.', 'Only the first approved send should reach the new provider.']
}
function fields(item, keys) {
  return (
    item &&
    typeof item === 'object' &&
    !Array.isArray(item) &&
    Object.keys(item).length === keys.length &&
    keys.every((key) => Object.hasOwn(item, key))
  )
}
const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max
const metrics = ['opens', 'sends', 'successes']

// Old trial reports did not record a reason. Never infer one from the
// attempt count, including whether a request was billed or a limit was hit.
const states = {
  complete: 'The planned rounds finished.',
  'no new cases': 'The last round added no new cases.',
  review: 'A measured case needs review.',
  stopped: 'The trial stopped early.',
  unconfirmed: 'The trial couldn’t confirm the next checkpoint.',
}
const interruptions = {
  cancelled: 'The runner received a stop request.',
  deadline: 'The approved time window ended.',
  timeout: 'The turn ran out of time.',
  clock: 'The clock moved backwards.',
}
const issues = {
  ...interruptions,
  startup: 'The runner couldn’t prepare the next turn.',
  response: 'No usable provider reply was confirmed.',
  format: 'The reply didn’t match the allowed test format.',
  evaluation: 'The local checks didn’t finish successfully.',
  record: 'The runner couldn’t save the next checkpoint.',
}

function trialSummary(data) {
  const { at, state, reason, calls, verified } = data
  const keys = ['at', 'state', 'calls', 'verified']
  if (reason !== undefined) {
    const allowed = state === 'stopped' ? interruptions : state === 'unconfirmed' ? issues : {}
    if (typeof reason !== 'string' || !Object.hasOwn(allowed, reason)) throw RangeError()
    keys.push('reason')
  }
  if (
    !fields(data, keys) ||
    typeof state !== 'string' ||
    !Object.hasOwn(states, state) ||
    !count(calls, 8) ||
    !count(verified, 4 + 8 * calls) ||
    (calls && verified < 4) ||
    (!calls && !['unconfirmed', 'stopped'].includes(state)) ||
    (state === 'complete' && verified < 4 + calls)
  )
    throw RangeError()
  const review = state === 'review' || state === 'unconfirmed' || state === 'stopped'
  return {
    at,
    summary: {
      title: states[state],
      rule: reason
        ? issues[reason]
        : state === 'unconfirmed'
          ? 'This report gives no reason.'
          : 'Open a result file to inspect individual cases.',
      finding: review
        ? 'Check the last saved result. Never retry a request with unknown delivery.'
        : 'These counts include the local baseline.',
      totals: `Attempts ${calls} · Cases reported as passed ${verified}`,
      review,
    },
  }
}

// A local file supplies data only. Independently compare the reported totals
// to the policy. This view has no route to a provider or the local server.
export function readTrial(text) {
  if (typeof text !== 'string' || text.length > maxSize) throw RangeError()
  const data = JSON.parse(text)
  if (!count(data?.at, 8640000000000000) || data.at === 0) throw RangeError()
  if (Object.hasOwn(data, 'state')) return trialSummary(data)
  if (
    !fields(data, ['at', 'prior', 'rows']) ||
    !count(data.prior, 60) ||
    data.prior < 4 ||
    !Array.isArray(data.rows) ||
    data.rows.length > 8
  )
    throw RangeError()
  const seen = new Set()
  const cases = data.rows.map((row) => {
    if (
      !fields(row, ['trace', 'passed', ...metrics]) ||
      !validTrialTrace(row.trace) ||
      typeof row.passed !== 'boolean' ||
      !metrics.every((key) => count(row[key], 20))
    )
      throw RangeError()
    const key = row.trace.join(',')
    if (seen.has(key)) throw RangeError()
    seen.add(key)
    const counts = expected(row.trace).at(-1)
    const matches = metrics.every((k) => counts[k] === row[k])
    const [title, rule] = outcome(row.trace, counts)
    return {
      title: matches && row.passed ? title : 'Review the reported handover',
      rule: matches && row.passed ? rule : 'Expected outcome · ' + rule,
      steps: row.trace.map((step) => actions[step]),
      review: !row.passed || !matches,
      finding: !matches
        ? 'Reported totals disagree with the handover rules.'
        : !row.passed
          ? 'The trial reported a failure. Check the original run.'
          : 'Reported totals match the handover rules.',
      totals: `Startup attempts ${row.opens} · Sends ${row.sends} · Confirmed ${row.successes}`,
    }
  })
  return { at: data.at, cases }
}

export const trialMarkup = `<details id="iris-trial">
  <summary>Handover rehearsal</summary>
  <small>Open a trial outcome or a single result file. Nothing is uploaded or run.</small>
  <input type="file" accept=".json,application/json" hidden>
  <button type="button" class="secondary" data-trial-open>Open result file</button>
  <small role="status" data-trial-note></small>
  <section hidden data-trial-story>
    <div aria-live="polite" aria-atomic="true">
      <small data-trial-page></small>
      <strong data-trial-title></strong>
      <p data-trial-rule></p>
      <p data-trial-finding></p>
    </div>
    <details data-trial-detail><summary>Inspect steps and totals</summary>
      <ol></ol>
      <small data-trial-counts></small>
    </details>
    <div class="trial-actions">
      <button type="button" class="secondary" data-trial-clear>Clear</button>
      <button type="button" class="primary" data-trial-next>Next case</button>
    </div>
  </section>
</details>`

export function trialStory(modal, available) {
  const root = modal.querySelector('#iris-trial')
  const el = (key) => root.querySelector('[data-trial-' + key + ']')
  const pick = root.querySelector('input')
  let cases = [],
    index = 0,
    revision = 0
  const active = () => root.isConnected && modal.open && available() && root.open
  function clear() {
    revision++
    cases = []
    index = 0
    pick.value = ''
    el('story').hidden = true
    el('detail').open = false
    root.querySelector('ol').replaceChildren()
    for (const key of ['note', 'page', 'title', 'rule', 'finding', 'counts']) el(key).textContent = ''
  }
  function show(item = cases[index]) {
    el('story').hidden = false
    el('page').textContent = item.steps
      ? 'Case ' + (index + 1) + ' of ' + cases.length + (item.review ? ' · Review needed' : '')
      : item.totals
    el('detail').hidden = !item.steps
    for (const key of ['title', 'rule', 'finding']) el(key).textContent = item[key]
    el('story').classList.toggle('trial-review', item.review)
    el('counts').textContent = item.totals
    el('detail').open = false
    root.querySelector('ol').replaceChildren(
      ...(item.steps ?? []).map((step) => {
        const node = document.createElement('li')
        node.textContent = step
        return node
      }),
    )
    el('next').hidden = cases.length < 2
    el('next').textContent = index === cases.length - 1 ? 'First case' : 'Next case'
    el('story').scrollIntoView({ block: 'nearest' })
  }
  el('open').onclick = () => {
    if (active()) pick.click()
  }
  pick.onchange = async () => {
    const file = pick.files[0]
    if (!active() || !file) return
    clear()
    const job = revision
    const current = () => active() && revision === job
    try {
      if (!file.size || file.size > maxSize) throw RangeError()
      const raw = await file.text()
      if (!current()) return
      const result = readTrial(raw)
      const stamp = 'Unverified report · ' + new Date(result.at).toLocaleDateString()
      if (result.summary) {
        el('note').textContent = stamp
        show(result.summary)
        return
      }
      cases = result.cases
      const count = cases.filter((item) => item.review).length
      el('note').textContent = stamp + ' · ' + (cases.length ? count + ' to review' : 'No new cases')
      if (!cases.length) return
      index = Math.max(
        0,
        cases.findIndex((item) => item.review),
      )
      show()
    } catch {
      if (current()) el('note').textContent = 'Choose one outcome.json or result-N.json from an Iris trial.'
    }
  }
  el('next').onclick = () => {
    if (!active() || !cases.length) return
    index = (index + 1) % cases.length
    show()
  }
  el('clear').onclick = () => {
    clear()
    el('open').focus()
  }
  el('detail').ontoggle = () => {
    if (active() && el('detail').open) el('story').scrollIntoView({ block: 'nearest' })
  }
  root.ontoggle = () => {
    if (!root.open) clear()
    else if (active()) root.scrollIntoView({ block: 'nearest' })
  }
  modal.addEventListener('close', clear, { once: true })
}
