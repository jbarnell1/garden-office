import { sameDecision, sameRecovery, sameReply } from './contracts-turn.js'

// Borrow a conversation's appearance only while its owner is presenting
// an update. Revalidate the turn when the person is selected.
export function receptionGuest({ modal, chats, appearance, available, refresh }) {
  let selection
  function current() {
    if (!selection?.root.isConnected || !modal.open) return
    const { row } = selection
    if (!row)
      return available()
        ? undefined
        : { id: 'theo', floor: 0, name: 'Theo', look: 1, reason: 'Retry investigation' }
    if (!available()) return
    const worker = appearance(row.session)
    const active = chats.person(row.session)
    if (!worker || active?.id !== row.id || active.turn !== row.turn || active.missing) return
    if (row.state === 'waiting' && !sameDecision(row, active)) return
    if (row.checkpoint && !sameRecovery(row, active)) return
    if (row.hasReply && !sameReply(row, active)) return
    return {
      ...worker,
      id: row.id,
      floor: 0,
      reason: row.state === 'waiting' ? 'Waiting at reception' : 'Visit project desk',
    }
  }
  function invite(root, row, follow) {
    selection = root ? { root, row, follow } : undefined
    refresh()
  }
  async function followVisitor(id) {
    if (current()?.id !== id) return
    const owner = selection
    if (!owner.row) return owner.follow()
    const here = () => selection === owner && current()?.id === id
    const ok = await chats.visitMoment(owner.row, here).catch(() => false)
    if (ok && selection === owner && owner.root.isConnected) modal.close()
    if (!ok && selection === owner && owner.root.isConnected) owner.follow()
  }
  return { invite, visitor: current, followVisitor }
}
