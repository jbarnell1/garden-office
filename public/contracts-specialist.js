import { validProvider } from './contracts-conversation.js'
import { practiceRoles } from './contracts-practice.js'
import { validTeamName } from './contracts-team.js'

// Explicitly portable, human-readable and editable. Prior counts are a note
// from the user, never attributed votes. Only export the current office's
// totals so that passing a card back and forth cannot multiply evidence.
/** @typedef {{useful:number,rework:number,duplicate:number}} Prior */
/** @param {Prior & {name:string, role:string, provider:string}} profile */
export function specialistCard({ name, role, provider, useful, rework, duplicate }) {
  return [name, role, provider, useful + ' useful', rework + ' rework', duplicate + ' repeated'].join(' · ')
}

/** @param {unknown} text */
export function readSpecialistCard(text) {
  if (typeof text !== 'string' || text.length > 200) return
  const parts = text.trim().split(' · ')
  if (parts.length < 6) return
  const [role, provider, ...counts] = parts.splice(-5)
  const name = parts.join(' · ')
  if (!validTeamName(name) || !practiceRoles.includes(role) || !validProvider(provider)) return
  const [useful, rework, duplicate] = counts.map((part) => Number(part.split(' ')[0]))
  if (!validPrior({ useful, rework, duplicate })) return
  if (specialistCard({ name, role, provider, useful, rework, duplicate }) !== text.trim()) return
  return { name, role, provider, prior: { useful, rework, duplicate } }
}

/** @param {unknown} prior @returns {prior is Prior} */
export function validPrior(prior) {
  if (!prior || Object.getPrototypeOf(prior) !== Object.prototype || Object.keys(prior).length !== 3)
    return false
  const { useful, rework, duplicate } = /** @type {Prior} */ (prior)
  return (
    [useful, rework, duplicate].every((n) => Number.isInteger(n) && n >= 0) &&
    useful + rework + duplicate <= 500
  )
}
