import { conversationLimits } from '../public/contracts-conversation.js'
import { checkedText, recoveryKey } from './conversation-state.mjs'
import { conversationKey } from './conversation-history.mjs'

// A pass authorizes exactly one new provider, note, checkout and completed turn.
// It is never a resume grant. The provider does not receive Office identity keys.
export function eligible(source, turn, recover) {
  return !!(
    source?.confirmed &&
    source.handle &&
    !source.member &&
    source.turn === turn &&
    (recover === undefined ? source.state === 'idle' && source.hasReply : recover === recoveryKey(source)) &&
    !source.interrupting &&
    !source.lock &&
    !source.prompts.size &&
    !source.files.size
  )
}

export function deskPass({ chats, previews, preview, launch }) {
  async function prepare({ id, turn, provider, text, remember, recover, useCurrentLook = false }, signal) {
    if (typeof useCurrentLook !== 'boolean') throw RangeError()
    const source = chats.get(id)
    if (!eligible(source, turn, recover) || provider === source.provider) return { status: 'changed' }
    checkedText(text, conversationLimits.handover)
    const { name, topic, seat, tree } = source
    const result = await preview({ provider, remember, name, topic, seat, tree }, signal)
    if (result.status !== 'preview') return result
    const plan = previews.get(result.confirm)
    if (!plan || !eligible(source, turn, recover) || plan.folder !== source.folder) {
      previews.delete(result.confirm)
      return { status: 'changed' }
    }
    plan.pass = { id, turn, text, recover, useCurrentLook }
    const key = result.confirm
    // Drop abandoned notes even when the office has been left open and idle.
    const validForMs = Math.min(conversationLimits.previewMs, plan.expires - Date.now())
    if (validForMs <= 0) {
      previews.delete(key)
      return { status: 'expired' }
    }
    setTimeout(() => previews.delete(key), validForMs).unref()
    return { ...result, validForMs }
  }
  // Only the exact, still-unused handover is revocable. A pass consumes
  // the key synchronously before any asynchronous provider work begins.
  function withdraw({ id, turn, confirm }) {
    if (!id || !turn || !confirm) throw RangeError()
    const pass = previews.get(confirm)?.pass
    if (!pass || pass.id !== id || pass.turn !== turn) return { status: 'expired' }
    previews.delete(confirm)
    return { status: 'ok' }
  }
  async function accept(plan, signal) {
    const { id, turn, text, recover } = plan.pass
    const source = chats.get(id)
    if (!eligible(source, turn, recover)) return { status: 'changed' }
    const { pass, ...next } = plan
    next.previousProvider = source.provider
    // Only the renderer knows whether this thread has an edited outfit.
    // Both permitted references come from the verified source desk.
    next.previousCharacter = pass.useCurrentLook
      ? conversationKey(source)
      : (source.previousCharacter ?? conversationKey(source))
    source.leaving = true
    try {
      const result = await launch(next, signal, undefined, { source, turn, text, recover })
      // launch closes the source before it can dispatch any note. Only a
      // surviving, unchanged source proves a startup failure is safe to edit.
      // Only expiry inside this claimed launch is definitive. The same
      // status from a missing preview could be a concurrent second request.
      if (!signal.aborted && eligible(source, turn, recover)) {
        if (result.status === 'expired') return { status: 'notStarted', reason: 'reviewExpired' }
        if (result.status === 'unavailable') return { status: 'notStarted' }
      }
      return result
    } finally {
      delete source.leaving
    }
  }
  // These notices describe closed attempts. No content, resume keys, native
  // session IDs or grants. A later occupant of the seat cannot inherit one.
  const warnings = []
  function lost(chat) {
    if (!chat.passPending) return
    delete chat.passPending
    const { id, provider, previousProvider, seat } = chat
    warnings.unshift({ id, provider, previousProvider, seat, at: Date.now() })
    if (warnings.length > 8) warnings.pop()
  }
  return {
    prepare,
    withdraw,
    accept,
    lost,
    notices: () => (warnings.length ? { passWarnings: [...warnings] } : {}),
  }
}
