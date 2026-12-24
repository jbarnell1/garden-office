import { isOpaque } from '../observer/events.mjs'
import { inspectTracked } from './change-review.mjs'
import { writerSnapshot } from './writer-checkout.mjs'

const branchRef = /^refs\/heads\/([a-zA-Z0-9_][a-zA-Z0-9_.\/-]{0,159})\r?\n$/
const oid = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const whole = (text) => (/^\d{1,7}\r?\n$/.test(text) ? Number(text) : undefined)
const clean = (counts) => Object.values(counts).every((n) => n === 0)

// Fixed, read-only Git commands. Nothing here creates, switches, merges or
// removes a checkout, and nothing from either checkout is executed.
export function experimentCheckout(connections) {
  const current = async (baseline) => {
    const base = await inspectTracked(connections, null, async ({ head, counts }) => ({
      status: 'ok',
      ready: clean(counts) && (baseline === undefined || head === baseline),
      head,
    }))
    return base.status === 'ok' && base.ready ? base.head : undefined
  }
  // The trial is a clean continuation of the baseline on the same
  // branch. A rewritten or unrelated history exits with an error.
  const trial = ({ tree, baseline, branch }) =>
    inspectTracked(connections, tree, async ({ head, ref, counts, run }) => {
      if (branchRef.exec(ref)?.[1] !== branch) return { status: 'moved' }
      if (!clean(counts)) return { status: 'dirty' }
      await run('merge-base', '--is-ancestor', baseline, head)
      const commits = whole(await run('rev-list', '--count', baseline + '..' + head, '--'))
      const names = await run(
        'diff',
        '--name-only',
        '--no-ext-diff',
        '--no-renames',
        '-z',
        baseline,
        head,
        '--',
      )
      if (commits === undefined) return { status: 'unavailable' }
      return { status: 'ok', head, commits, files: names.split('\0').length - 1 }
    })
  return {
    // Before approval both checkouts are clean at one commit, and no known
    // worker is using the trial.
    async prepare(tree) {
      if (!isOpaque(tree)) return
      const [baseline, linked] = await Promise.all([current(), writerSnapshot(connections, tree)]).catch(
        () => [],
      )
      if (!baseline || !linked?.branch || linked.head !== baseline) return
      return { baseline, branch: linked.branch }
    },
    trial,
    // Afterwards the baseline has not moved either.
    async inspect(plan) {
      if (!isOpaque(plan.tree) || !oid.test(plan.baseline)) return { status: 'unavailable' }
      const [base, result] = await Promise.all([current(plan.baseline), trial(plan)]).catch(() => [])
      return base ? result : { status: 'baseline' }
    },
  }
}
