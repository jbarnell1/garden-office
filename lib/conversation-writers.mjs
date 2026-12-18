import { writerLease } from './writer-lease.mjs'

// One local provider thread can be visible from several related projects.
// A lease spans the entire lifetime of a native handle, including shutdown.
// External clients still require a separate provider-specific ownership check.
const writers = new Map()
const key = (provider, id) => JSON.stringify([provider, id])
export function claimedElsewhere(provider, id, owner) {
  const current = writers.get(key(provider, id))
  return current !== undefined && current !== owner?.id
}
export function claimWriter(chat) {
  const { provider, hostId } = chat
  if (!hostId) return true
  if (claimedElsewhere(provider, hostId, chat)) return false
  if (chat.localLease && !chat.unlock) {
    chat.unlock = writerLease(provider, hostId)
    if (!chat.unlock) return false
  }
  writers.set(key(provider, hostId), chat.id)
  return true
}
export function releaseWriter(chat) {
  const name = key(chat.provider, chat.hostId)
  if (writers.get(name) === chat.id) {
    chat.unlock?.()
    chat.unlock = undefined
    writers.delete(name)
  }
}
