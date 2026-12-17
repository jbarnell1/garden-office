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

// An explicit choice always wins over a hint. A request for rework alone
// cannot tell us whether the person should sit out the next assignment.
/** @param {Profile[]} profiles */
export function practiceSuggestion(profiles) {
  for (const p of [...profiles].sort((a, b) => Number(a.role === 'Lead') - Number(b.role === 'Lead'))) {
    const total = p.useful + p.rework + p.duplicate
    if (!p.name || p.preference !== 'normal' || total < 3) continue
    if (4 * p.useful >= 3 * total) return { id: p.id, preference: 'preferred' }
    if (3 * p.duplicate >= 2 * total) return { id: p.id, preference: 'on-call' }
  }
}
