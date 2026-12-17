// Score only independently observed effects. Do not feed provider prose
// to an interpreter or use the lead's completion claim as evidence.
export function bookingOutcome({ observed, team, assignments, expectedTurns, touched, expectedFolder }) {
  const intervals = []
  for (let start = 0; start < 6; start++)
    for (let end = start + 1; end <= 6; end++) intervals.push({ start, end })
  let failures = 0
  for (const a of intervals)
    for (const b of intervals) {
      const reference = Math.max(a.start, b.start) < Math.min(a.end, b.end)
      if (observed(a, b) !== reference) failures++
    }
  const duplicates = assignments.length - new Set(assignments).size
  const turns = team.budget.limits.turns - team.budget.remaining.turns
  const reviewed = team.evidence.review === 'returned'
  const complete = team.evidence.leadReplied && !team.evidence.incomplete && team.budget.active.turns === 0
  const scope = touched.length === 1 && touched[0] === expectedFolder
  return {
    pairs: intervals.length ** 2,
    failures,
    duplicates,
    turns,
    reviewed,
    complete,
    scope,
    passed: complete && reviewed && scope && !duplicates && !failures && turns === expectedTurns,
  }
}
