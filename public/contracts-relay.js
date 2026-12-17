export const events = Object.freeze([
  'send',
  'finish',
  'stage',
  'replace',
  'race',
  'suspend',
  'pass',
  'replay',
  'close',
  'fail',
  'decline',
  'interrupt',
  'ambiguous',
])

export const invalidates = Object.freeze(['send', 'stage', 'replace', 'suspend', 'close', 'decline'])
export const attempts = Object.freeze(['race', 'pass', 'replay'])

/** @param {unknown} trace @returns {trace is string[]} */
export function validTrialTrace(trace) {
  return (
    Array.isArray(trace) &&
    trace.length >= 4 &&
    trace.length <= 10 &&
    trace.every((step) => events.includes(step)) &&
    trace.some((step) => attempts.includes(step))
  )
}

// The only reviewed checkpoint belongs to the original completed turn.
// Even completing a later turn cannot bring that authority back. Compute
// expected effects from input alone, independent of all adapter responses.
/** @param {readonly string[]} trace */
export function expected(trace) {
  let eligible = true
  let failedStart = false
  let uncertain = false
  let opens = 0,
    sends = 0,
    successes = 0
  return trace.map((step) => {
    if (invalidates.includes(step)) eligible = false
    if (step === 'fail') failedStart = true
    if (step === 'ambiguous') uncertain = true
    if (eligible && attempts.includes(step)) {
      eligible = false
      opens++
      if (!failedStart) {
        sends++
        if (!uncertain) successes++
      }
    }
    return { opens, sends, successes }
  })
}
