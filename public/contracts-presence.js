import { isOpaque } from './contracts-identity.js'
import { validProvider } from './contracts-conversation.js'

// The display key survives movement. A recent character can survive a new
// visit too. Neither grants permission to send, resume or decide a turn.
/**
 * @typedef {{kind:'resident', person:string, assignment:string} |
 *           {kind:'conversation', person:string, visit:string, character?:string} |
 *           {kind:'observed', person:string}} Presence
 * @typedef {'starting'|'idle'|'working'|'waiting'|'error'|'closed'} DeskState
 * @typedef {{id:string, session:string, provider:string, state:DeskState,
 *   tree:string|null, workspace?:string, at:number, character?:string, model?:string, attention?:'approval'|'question'}} Desk
 * @typedef {{id:string, current?:boolean, missing?:boolean, label:string, ticket?:string}} Checkout
 * @typedef {{session:string, at:number, type:string, agent?:string}} Signal
 * @typedef {{id:string, parent?:string, host?:string, worktree?:string, linked?:boolean, resident?:unknown, presence?:Presence}} Person
 */

/** @param {Person} person */
export function projectWorker(person) {
  return !person.resident && person.presence?.kind !== 'resident'
}

/** @param {string} assignment @returns {Presence} */
export function residentPresence(assignment) {
  return { kind: 'resident', person: 'iris', assignment }
}

/** @param {Person} p @param {Desk | undefined} row @returns {Presence} */
export function presenceFor(p, row) {
  if (!projectWorker(p)) throw new TypeError('Expected a project worker')
  if (
    !row ||
    !row.id ||
    !row.session ||
    !validProvider(row.provider) ||
    p.parent ||
    !Object.hasOwn(signals, row.state) ||
    row.state === 'closed' ||
    row.session !== p.id ||
    row.provider !== p.host ||
    (row.tree === null ? p.linked : !p.linked || row.tree !== p.worktree)
  )
    return { kind: 'observed', person: p.id }
  return {
    kind: 'conversation',
    person: p.id,
    visit: row.id,
    ...(row.character && isOpaque(row.character) && { character: row.character }),
  }
}

/** @type {Readonly<Record<DeskState, string>>} */
const signals = Object.freeze({
  starting: 'start',
  working: 'working',
  error: 'error',
  idle: 'idle',
  waiting: 'waiting',
  closed: 'end',
})

// The rendering stream intentionally omits provider thread IDs, approval
// keys, turns, message contents, attachments and team instructions.
/** @param {Signal[]} history @param {Desk[]} rows @param {Checkout[]} trees */
export function applyPresence(history, rows, trees) {
  const latest = new Map()
  for (const e of history) if (!e.agent) latest.set(e.session, e)
  const checkouts = new Map()
  for (const tree of trees) {
    if (tree.missing) continue
    checkouts.set(tree.id, tree)
    if (tree.current) checkouts.set(null, tree)
  }
  const events = [...history]
  for (const r of rows) {
    // A linked conversation supplies its own display label only. Adding it
    // to the Git registry would hide the implicit root on a plain project.
    /** @type {Checkout | undefined} */
    const tree =
      isOpaque(r.tree) && typeof r.workspace === 'string' && r.workspace
        ? { id: r.tree, label: r.workspace }
        : checkouts.get(r.tree)
    if (!tree && (r.tree !== null || trees.length)) continue
    const prior = latest.get(r.session)
    if (r.state === 'closed' && !prior) continue
    if (!Object.hasOwn(signals, r.state)) continue
    if (prior && r.state === 'working' && prior.at > r.at && !['waiting', 'end', 'idle'].includes(prior.type))
      continue
    const event = {
      id: r.id,
      session: r.session,
      at: Math.max(r.at, prior?.at ?? 0),
      host: r.provider,
      type: signals[r.state],
      ...(r.model && { model: r.model }),
      ...(r.attention && { request: r.attention === 'approval' ? 'permission' : 'question' }),
      ...(tree && {
        worktree: tree.id,
        worktreeLabel: tree.label,
        linked: !tree.current,
        ...(tree.ticket && { ticket: tree.ticket }),
      }),
    }
    events.push(event)
  }
  return events.sort((a, b) => a.at - b.at)
}
