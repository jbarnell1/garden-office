// A measurement is a local observation entered by the user. It has no
// authority to start a run, declare correctness or accept a recommendation.
export const fields = /** @type {const} */ ([
  ['cases', 'Matched cases per approach', 1000],
  ['before', 'Baseline passes', 1000],
  ['after', 'Trial passes', 1000],
  ['beforeCalls', 'Baseline tool calls', 100000],
  ['afterCalls', 'Trial tool calls', 100000],
])

/** @typedef {Record<typeof fields[number][0],number>} Trial */
/** @param {unknown} value @returns {value is Trial} */
export function validTrial(value) {
  const trial = /** @type {Trial} */ (value)
  return (
    !!trial &&
    Object.getPrototypeOf(trial) === Object.prototype &&
    Object.keys(trial).length === fields.length &&
    fields.every(
      ([key, , max]) => Number.isSafeInteger(trial[key]) && trial[key] >= 0 && trial[key] <= max,
    ) &&
    trial.cases > 0 &&
    trial.before <= trial.cases &&
    trial.after <= trial.cases
  )
}

/** @param {unknown} trial */
export function trialNote(trial) {
  if (!validTrial(trial)) return
  const { cases, before, after, beforeCalls, afterCalls } = trial
  const caution =
    after < before
      ? 'Fewer passes. Keep the baseline.'
      : after === before && afterCalls >= beforeCalls
        ? 'No measured gain.'
        : 'Review the differences and permission checks before deciding.'
  return `Passes ${before}/${cases} → ${after}/${cases}. Tool calls ${beforeCalls} → ${afterCalls}. ${caution}`
}
