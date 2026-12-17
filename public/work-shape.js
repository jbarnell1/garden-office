// Local, conservative English hints. Only fixed role titles leave this module.
// Each clause can justify at most one lane. Mentions alone never add seats.
const skills = [
  [/\b(doc|docs|documentation|readme|guide|tutorial|writing)\b/i, 'Technical writer'],
  [/\b(accessibility|keyboard|a11y|contrast)\b/i, 'Accessibility reviewer'],
  [/\b(ui|interface|component|front.?end|mobile|screen|layout|button)s?\b/i, 'UI builder'],
  [/\b(api|endpoint|service|back.?end|server)s?\b/i, 'API builder'],
  [/\b(schema|database|sql|migration|data)s?\b/i, 'Data steward'],
  [/\b(architecture|boundaries|dependencies)\b/i, 'Architect'],
  [/\b(test|tests|testing|regression|qa|coverage)\b/i, 'Test engineer'],
  [/\b(deploy|deployment|release|packaging|ci)\b/i, 'Release engineer'],
  [/\b(asset|illustration|artwork|animation|visual)s?\b/i, 'Visual designer'],
  [/\b(research|investigate|compare|sources)\b/i, 'Researcher'],
]
const sequence =
  /\b(then|after (?:that|this|it|the|you|we|complet\w*)|before (?:you|we|it|the|merg\w*|releas\w*)|depends? on|same (file|button|module)|once it|sequentially|in order|one at a time)\b/i
const solo = /\b(solo|single (agent|worker)|one (person|worker|agent) only)\b/i
const negative = /\b(no|not|without|avoid|skip|never|don['’]t|do not|omit)\b/i
// Resolve a double negative only when it modifies this request, so that
// "don't skip tests but skip the review" still declines the review.
function requested(part, pattern) {
  const match = pattern.exec(part)
  if (!match) return false
  const prefix = part.slice(0, match.index)
  return (
    !negative.test(prefix) ||
    /\b(?:do not|don['’]t|never) (?:skip|omit|avoid) (?:(?:the|an|a) )?$/i.test(prefix)
  )
}
const parallel = /\b(in parallel|independent (tasks|lanes|audits|workstreams)|separate workstreams)\b/i
const review =
  /\b(independent (review(er)?|check)|second (opinion|pair of eyes)|peer review|independently review)\b/i
const action =
  /\b(audit|check|review|inspect|investigate|assess|build|write|fix|update|implement|add|test|analyze|research)\b/i
const unique = (values) => [...new Set(values.filter(Boolean))]

export function workShape(goal) {
  const parts = goal.split(/[,;.!?\n]|\b(?:and|but|then)\b/i)
  const matches = parts.map((part) =>
    skills.filter(([pattern]) => pattern.test(part)).map(([, title]) => title),
  )
  const roles = unique(matches.flat())
  const lanes = unique(matches.map(([first], i) => action.test(parts[i]) && first))
  const wantsReview = parts.some((part) => requested(part, review))
  const coupled = sequence.test(goal)
  if (
    !coupled &&
    !solo.test(goal) &&
    parts.some((part) => requested(part, parallel)) &&
    !parts.some((part) => action.test(part) && negative.test(part)) &&
    lanes.length >= 2 &&
    lanes.length <= 3
  ) {
    return {
      count: lanes.length + 1,
      roles: lanes,
      reason: 'One owner per parallel task. The lead combines the evidence for a separate reviewer.',
    }
  }
  if (wantsReview && !solo.test(goal))
    return {
      count: 2,
      roles,
      reason: 'One owner does the work. A second person checks the result independently.',
    }
  return {
    count: 1,
    roles,
    reason: coupled
      ? 'These steps build on each other. One owner keeps the thread.'
      : 'One owner can finish and check this without a handoff.',
  }
}

export function suggestedTurns(count) {
  // A solo assignment has no handoffs. Teams need room for returns and review.
  return count === 1 ? 1 : 2 * count + 2
}
