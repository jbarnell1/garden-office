import { experimentVerdict, validFigures } from '../public/contracts-experiment.js'
import { token } from './conversation-state.mjs'

// Only confirmed returns make a trial ready to check. An interrupted, failed
// or partly reviewed assignment stays unverified, whatever its replies say.
export function trialReady({ finished, budget, members, evidence }) {
  return (
    finished &&
    budget.state !== 'failed' &&
    evidence.leadReplied &&
    !evidence.incomplete &&
    evidence.review === 'returned' &&
    members.length > 1
  )
}

// The agreed terms, one reading of the checkouts and one set of figures. It
// belongs to a single assignment and disappears with it. A restart cannot
// recover a check, so an unfinished one is recorded as unverified.
export function teamExperiment({ terms, baseline, branch }, checkout, journal) {
  let check, result, verdict, issue, reviewed
  let busy = false
  const plan = { tree: terms.tree, baseline, branch }
  const read = () => checkout.inspect(plan).catch(() => ({ status: 'unavailable' }))
  // A review covers the commit that existed when the lead asked for it. The
  // lead's turn is over by then. A later commit, by the lead or the reviewer,
  // has not been independently reviewed.
  let review = 'none'
  function observe(next) {
    if (next === review) return
    review = next
    if (next === 'returned') return
    reviewed =
      next === 'requested'
        ? checkout.trial(plan).then(
            (now) => (now.status === 'ok' ? now.head : undefined),
            () => undefined,
          )
        : undefined
  }
  function drop(status) {
    check = undefined
    issue = status
  }
  async function exclusive(work) {
    if (busy || verdict) return
    busy = true
    try {
      await work()
    } finally {
      busy = false
    }
  }
  return {
    // Passed to the assignment in place of the journal it still writes to.
    journal: {
      record(evidence) {
        journal?.record(evidence)
        observe(evidence.review)
      },
      get failed() {
        return journal?.failed
      },
    },
    view(team) {
      const state = verdict
        ? 'verified'
        : !team.finished
          ? 'open'
          : !trialReady(team)
            ? 'unverified'
            : 'ready'
      return {
        ...terms,
        baseline,
        branch,
        state,
        ...(issue && !verdict && { issue }),
        ...(check && { check: { ...check } }),
        ...(verdict && { ...verdict, result: { ...result } }),
      }
    },
    inspect: (team) =>
      exclusive(async () => {
        drop()
        if (!trialReady(team)) return
        const { status, head, commits, files } = await read()
        if (status !== 'ok') return drop(status)
        if (head !== (await reviewed)) return drop('unreviewed')
        check = { id: token(), head, commits, files, at: Date.now() }
      }),
    // Figures count only for the exact revision they were measured on.
    measure: (team, id, values) =>
      exclusive(async () => {
        if (!validFigures(values, terms)) throw RangeError()
        if (!trialReady(team) || !check || check.id !== id) return drop('changed')
        const now = await read()
        if (now.status !== 'ok' || now.head !== check.head)
          return drop(now.status === 'ok' ? 'changed' : now.status)
        const decided = experimentVerdict(terms, values, check)
        result = { ...values }
        verdict = { ...decided, at: Date.now() }
        journal?.decide(decided.decision)
      }),
  }
}
