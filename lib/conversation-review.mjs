import { isOpaque } from '../observer/events.mjs'
import { checkedDelivery, deliveryReview, verifyLocalCommit } from './delivery.mjs'
import { departure, reviewChanges } from './change-review.mjs'
import { localBases, checkedBranch, verifyLocalWorktree } from './worktree-requests.mjs'
import { beginFollowUp, followUpReport } from './conversation-state.mjs'

const inspections = {
  review: (connections, tree) => reviewChanges(connections, { tree }),
  departure,
  delivery: deliveryReview,
  bases: localBases,
}
export const isInspection = (action) => Object.hasOwn(inspections, action)
const changed = { status: 'changed' }

// Keep a reviewed text and its proof together even if an in-process caller
// edits its request while the office is waiting for the checkout.
export function reviewedMessage(body) {
  const proofs = ['delivery', 'expected', 'worktree'].filter((key) => key in body)
  if (!proofs.length) return
  if (
    body.action !== 'send' ||
    proofs.length !== 1 ||
    !Object.hasOwn(body, proofs[0]) ||
    'attachments' in body
  )
    throw RangeError()
  if ('worktree' in body) {
    const step = body.worktree
    if (
      !step ||
      Object.getPrototypeOf(step) !== Object.prototype ||
      !isOpaque(step.expected) ||
      typeof step.base !== 'string' ||
      typeof step.branch !== 'string' ||
      Object.keys(step).length !== 3
    )
      throw RangeError()
    return { ...body, worktree: { ...step } }
  }
  if (!isOpaque(body[proofs[0]])) throw RangeError()
  return { ...body }
}

// Resolve the physical checkout on both sides of Git reads. A suspension
// rotates the turn even when the same native thread survives the switch.
function binding(chat, signal) {
  const { id, project, tree, folder, provider, hostId, session, turn, handle } = chat
  const current = () =>
    !signal.aborted &&
    !chat.job.signal.aborted &&
    !!handle &&
    chat.handle === handle &&
    chat.id === id &&
    chat.project === project &&
    chat.tree === tree &&
    chat.folder === folder &&
    chat.provider === provider &&
    chat.hostId === hostId &&
    chat.session === session &&
    chat.turn === turn
  const matches = (target) =>
    target && target.folder === folder && target.tree === tree && target.project === project
  return { current, matches, turn, tree }
}

async function verified(connections, tree, body) {
  if (body.worktree) return checkedBranch(connections, tree, body)
  if (body.delivery) return checkedDelivery(connections, tree, body)
  const checked = await reviewChanges(connections, { tree, expected: body.expected })
  if (checked.digest !== body.expected || !['ok', 'empty'].includes(checked.status)) return false
  return {
    followUp: {
      head: checked.head,
      digest: checked.digest,
      scope: checked.status === 'ok' ? 'edits' : 'commit',
    },
  }
}

export function conversationReview(connections, resolveSource) {
  async function inspect(chat, action, signal) {
    const { current, matches, tree, turn } = binding(chat, signal)
    if (!isInspection(action) || !matches(await resolveSource(tree)) || !current()) return changed
    const review = await inspections[action](connections, tree)
    if (!current()) return changed
    if (action === 'review' && chat.commit) {
      // Never accept verification inputs from the browser.
      const proof = review.head && (await verifyLocalCommit(connections, tree, chat.commit))
      review.commit = proof && (!proof.head || proof.head === review.head) ? proof : { status: 'unavailable' }
    }
    if (action === 'review' && chat.newCheckout && current()) {
      const { pin, branch } = chat.newCheckout
      const proof = await verifyLocalWorktree(connections, tree, pin)
      review.worktree = { ...proof, branch }
    }
    if (!matches(await resolveSource(tree)) || !current()) return changed
    if (action === 'review' && chat.followUp) review.followUp = followUpReport(chat, review)
    return { status: 'ok', review, turn }
  }

  // The caller owns the desk lock and rechecks the turn synchronously after
  // this await. Attach the evidence only after the ordinary send is accepted.
  async function verify(chat, body, signal) {
    const { current, matches, tree } = binding(chat, signal)
    if (!current() || body.id !== chat.id || body.turn !== chat.turn) return
    const proof = await verified(connections, tree, body)
    if (!proof || !current() || !matches(await resolveSource(tree)) || !current()) return
    return proof
  }

  return { inspect, verify }
}

export function recordReview(chat, proof) {
  if (proof.commit) chat.commit = proof.commit
  if (proof.worktree) chat.newCheckout = { pin: proof.worktree, branch: proof.worktree.branch }
  if (proof.followUp) beginFollowUp(chat, proof.followUp)
}
