import { conversationLocation } from './conversations.mjs'

// Retain provider processes and in-memory drafts while desktop changes offices.
// An inactive project cannot serve a stale window, even during revalidation.
export async function projectVisit(root, { chats, reader, drive }) {
  const identity = async () => (await conversationLocation({ path: root }))?.folder
  const original = await identity().catch(() => undefined)
  let visit = new AbortController()
  let generation = 0
  function suspend() {
    generation++
    visit.abort()
    reader?.reset()
    drive?.clearPreviews()
    chats?.suspend()
    return true
  }
  async function resume() {
    if (!visit.signal.aborted) return true
    const expected = ++generation
    if (!original || (await identity().catch(() => undefined)) !== original) return false
    await chats?.recheck()
    const current = await identity().catch(() => undefined)
    if (generation !== expected || current !== original) return false
    visit = new AbortController()
    return true
  }
  return {
    get signal() {
      return visit.signal
    },
    setResting: (on) => (on ? suspend() : resume()),
  }
}
