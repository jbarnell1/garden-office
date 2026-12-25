import { isOpaque } from './contracts-identity.js'

// An experiment is an ordinary approved assignment with terms agreed first.
// These rules compare figures a person measured. They never read a reply,
// run a command, start another assignment or merge a branch.
export const experimentLimits = Object.freeze({
  measure: 80,
  stop: 240,
  cases: 1000,
  gain: 1000000,
  value: 1000000000,
})

/** @typedef {{tree:string, measure:string, better:'higher'|'lower', gain:number, cases:number, stop:string}} Terms */
/** @typedef {{before:number, after:number, beforeValue:number, afterValue:number}} Figures */

export const figures = /** @type {const} */ ([
  ['before', 'Baseline passes'],
  ['after', 'Trial passes'],
  ['beforeValue', 'Baseline'],
  ['afterValue', 'Trial'],
])
const keys = ['tree', 'measure', 'better', 'gain', 'cases', 'stop']
/** @param {unknown} value */
const plain = (value) =>
  !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
/** @param {unknown} value @param {number} max @param {number} [min] */
const within = (value, max, min = 0) =>
  Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max
/** @param {unknown} value @param {number} max */
const line = (value, max) =>
  typeof value === 'string' &&
  value.trim() === value &&
  value.length > 0 &&
  value.length <= max &&
  !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value)

// Everyone works in the trial checkout. The baseline stays untouched, and
// the last person reviews the actual change instead of a description of it.
/** @param {any} terms @param {{tree:unknown, workspace?:unknown, autoTree?:unknown}[]} members */
export function experimentProblem(terms, members) {
  if (
    !plain(terms) ||
    Object.keys(terms).length !== keys.length ||
    !keys.every((k) => Object.hasOwn(terms, k))
  )
    return 'terms'
  if (!isOpaque(terms.tree)) return 'tree'
  if (!Array.isArray(members) || members.length < 2) return 'reviewer'
  if (members.some((m) => m.tree !== terms.tree || m.workspace || m.autoTree)) return 'tree'
  if (!line(terms.measure, experimentLimits.measure)) return 'measure'
  if (terms.better !== 'higher' && terms.better !== 'lower') return 'measure'
  if (!within(terms.gain, experimentLimits.gain, 1)) return 'gain'
  if (!within(terms.cases, experimentLimits.cases, 1)) return 'cases'
  if (!line(terms.stop, experimentLimits.stop)) return 'stop'
}

/** @param {Terms} terms */
export const passRule = ({ measure, better, gain, cases }) =>
  `Adopt only if the trial passes at least as many of the same ${cases} ${cases === 1 ? 'case' : 'cases'} and “${measure}” is ${better} by ${gain.toLocaleString('en-US')} or more. Otherwise keep the current design.`

/** @param {Terms} terms @param {{baseline:string, branch:string}} checkout */
export function experimentBrief(terms, { baseline, branch }) {
  return [
    'Agreed experiment',
    `Work only in this trial checkout, on branch ${branch}, starting from ${baseline.slice(0, 12)}. Leave the baseline checkout alone.`,
    passRule(terms),
    `Stop early if: ${terms.stop}`,
    'Commit the trial on this branch before asking for the final review. The reviewer checks that commit. A later commit or uncommitted edit leaves the result unverified. Do not merge or publish it. A person measures both versions afterwards, so report what you checked and what you could not.',
  ].join('\n')
}

/** @param {unknown} value @param {Terms} terms @returns {value is Figures} */
export function validFigures(value, terms) {
  const result = /** @type {Figures} */ (value)
  return (
    plain(result) &&
    Object.keys(result).length === figures.length &&
    within(result.before, terms.cases) &&
    within(result.after, terms.cases) &&
    within(result.beforeValue, experimentLimits.value) &&
    within(result.afterValue, experimentLimits.value)
  )
}

// The rule was fixed before any work began. Keeping the current design is a
// complete result, not a failure.
/** @param {Terms} terms @param {Figures} result @param {{commits:number}} change @returns {{decision:'adopt'|'keep', reason:string}} */
export function experimentVerdict(terms, result, change) {
  const keep = (/** @type {string} */ reason) => ({ decision: /** @type {const} */ ('keep'), reason })
  if (!change.commits) return keep('The trial made no committed change.')
  if (result.after < result.before)
    return keep(
      `The trial passed ${result.after} of ${terms.cases} cases. The baseline passed ${result.before}.`,
    )
  const gain =
    terms.better === 'lower' ? result.beforeValue - result.afterValue : result.afterValue - result.beforeValue
  if (gain < terms.gain)
    return keep(
      gain <= 0
        ? `“${terms.measure}” did not improve.`
        : `“${terms.measure}” improved by ${gain.toLocaleString('en-US')}. The agreement asked for ${terms.gain.toLocaleString('en-US')}.`,
    )
  return {
    decision: 'adopt',
    reason: `“${terms.measure}” improved by ${gain.toLocaleString('en-US')} with no fewer passes.`,
  }
}
