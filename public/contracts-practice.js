// A custom assignment title is never a saved profile label.
export const practiceRoles = Object.freeze([
  'Lead',
  'Independent reviewer',
  'Specialist',
  'Technical writer',
  'Accessibility reviewer',
  'UI builder',
  'API builder',
  'Data steward',
  'Architect',
  'Test engineer',
  'Release engineer',
  'Visual designer',
  'Researcher',
  'Core developer',
  'Planner',
  'Liaison',
  'Intake editor',
  'Change investigator',
  'Archivist',
  'Editor',
])

// Local feedback is deliberately categorical. Never store a ticket, a diff or
// the text of a handoff to explain why someone found a contribution useful.
export const practiceReasons = Object.freeze({
  useful: { accepted: 'Finding accepted', defect: 'Defect caught', clear: 'Clear handoff' },
  rework: {
    corrected: 'Correction needed',
    unclear: 'Unclear handoff',
    overhead: 'Coordination took too long',
  },
  duplicate: { overlap: 'Same work twice', relay: 'Unnecessary handoff' },
})

/** @param {string} rating @param {unknown} reason */
export function validPracticeReason(rating, reason) {
  return (
    reason === undefined ||
    (typeof reason === 'string' &&
      Object.entries(practiceReasons).some(
        ([key, reasons]) => key === rating && Object.hasOwn(reasons, reason),
      ))
  )
}

/** @typedef {{role:string, name:string, provider:string}} Member */
/** @typedef {{role:string, name?:string, provider:string}} Identity */
/** @typedef {Identity & {id:string, preference:string, useful:number, rework:number, duplicate:number}} Profile */
/** @param {Pick<Member,'role'>} member @param {number} index @param {number} size */
export function practiceRole(member, index, size) {
  if (index === 0) return 'Lead'
  if (index === size - 1) return 'Independent reviewer'
  const family = member.role.split(' · ', 1)[0].trim()
  return practiceRoles.slice(3).find((role) => role === family) ?? 'Specialist'
}

/** @template {Identity} T
 * @param {T[]} profiles @param {Member} member @param {number} index @param {number} size
 */
export function practiceMatch(profiles, member, index, size) {
  const role = practiceRole(member, index, size)
  return profiles.find(
    (p) =>
      p.name?.toLowerCase() === member.name.toLowerCase() &&
      p.provider === member.provider &&
      p.role === role,
  )
}

// A recommendation is evidence for the next human decision. Only a saved
// preference is eligible to affect future staffing.
/** @param {Profile} p */
export function practiceSignal(p) {
  if (!p?.name || p.preference === 'retired') return
  const { useful, rework, duplicate } = p
  if (![useful, rework, duplicate].every((n) => Number.isSafeInteger(n) && n >= 0)) return
  const total = useful + rework + duplicate
  if (total < 3) return
  if (duplicate >= 5 && duplicate * 5 >= 4 * total && p.preference === 'on-call') return 'retired'
  if (3 * duplicate >= 2 * total && p.preference !== 'on-call') return 'on-call'
  if (rework * 2 >= total) return 'clarify'
  if (4 * useful >= 3 * total && p.preference === 'normal') return 'preferred'
}

// An explicit choice always wins over a hint. A request for rework alone
// cannot tell us whether the person should sit out the next assignment.
/** @param {Profile[]} profiles */
export function practiceSuggestion(profiles) {
  for (const p of [...profiles].sort((a, b) => Number(a.role === 'Lead') - Number(b.role === 'Lead'))) {
    if (p.preference !== 'normal') continue
    const preference = practiceSignal(p)
    if (preference === 'preferred' || preference === 'on-call') return { id: p.id, preference }
  }
}
