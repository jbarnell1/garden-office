import { minimumAbsence } from './arrival.js'

function outcome(result) {
  const { checks, partial } = result
  if (checks.failed || checks.attention) return 'attention'
  if (
    partial ||
    !checks.passed ||
    Object.entries(checks).some(([name, count]) => name !== 'passed' && count > 0)
  )
    return 'other'
  return 'passed'
}

const verdict = {
  APPROVED: 'GitHub reported an approval.',
  CHANGES_REQUESTED: 'GitHub reported changes requested.',
  REVIEW_REQUIRED: 'GitHub reported that a review was required.',
}
function checkChange(last, next) {
  if (next.outcome === last.outcome) return
  if (next.outcome === 'attention')
    return last.outcome === 'passed'
      ? 'After a clean run, a check needed attention.'
      : 'A check needed attention.'
  if (next.outcome !== 'passed') return
  if (last.passed > 0 && last.passed < next.passed)
    return `Passing checks rose from ${last.passed} to ${next.passed}. All reported checks passed.`
  return 'All reported checks passed.'
}

// One active watch already verifies the checkout and PR head. Keep a
// comparison in memory, with no author, repo, check names or free text.
export function reviewChanges() {
  let last, beat
  return (watch) => {
    if (!watch || watch.mode === 'stopped') {
      last = beat = undefined
      return
    }
    if (watch.mode !== 'following' || watch.result?.status !== 'matched') return
    const { result, target } = watch
    const next = {
      passed: result.checks.passed,
      review: result.review,
      outcome: outcome(result),
      at: result.at,
      target,
    }
    if (last?.target !== target) beat = undefined
    else if (last.review !== next.review || last.outcome !== next.outcome) {
      const review = last.review !== next.review && verdict[next.review]
      const checks = checkChange(last, next)
      const text = [review, checks].filter(Boolean).join(' ')
      beat =
        text && next.at >= last.at
          ? {
              at: next.at,
              since: last.at,
              text,
              tree: target.tree,
              number: target.number,
              id: 'pull-' + target.number + '-' + next.at + '-' + next.review + '-' + next.outcome,
            }
          : undefined
    }
    last = next
    return beat
  }
}

// A new verified result after a genuine absence can use an empty slot.
// Never split a pair of speakers, displace a host update or imply that a
// person at a desk was the author, reviewer or cause of the change.
export function addReviewBeat(story, watch, { awaySince, returnedAt }, presented, trees) {
  const beat = watch?.beat
  if (!beat || presented.has(beat.id) || story.moments.length >= 3) return
  const tree = trees.find((t) => t.id === beat.tree && !t.missing)
  if (beat.tree && !tree) return
  const returned =
    returnedAt - awaySince >= minimumAbsence &&
    beat.since <= awaySince &&
    beat.at >= returnedAt &&
    beat.at - returnedAt <= 120000
  if (!watch.target.demo && !returned) return
  story.moments.push({
    id: beat.id,
    at: beat.at,
    text: beat.text,
    name: 'PR #' + beat.number,
    source: watch.target.demo ? 'Example review' : 'GitHub review',
    worktreeLabel: tree?.label ?? 'Current',
    reviewBeat: true,
  })
  story.invited = true
}
