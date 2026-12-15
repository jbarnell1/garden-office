import { isOpaque } from '../observer/events.mjs'
import { validDestination } from '../public/codex-link.js'

// Never expose an open-URL primitive to a renderer. The local reader is
// the only source of destinations and we recheck the window after each await.
export async function returnToChat({ session, current, resolveChat, confirm, open }) {
  if (!isOpaque(session) || !resolveChat || !current()) return 'unavailable'
  try {
    if (!(await confirm())) return 'cancelled'
    if (!current()) return 'unavailable'
    const url = await resolveChat(session)
    if (!current() || !validDestination(url)) return 'unavailable'
    try {
      await open(url)
      return 'requested'
    } catch {
      return 'no-handler'
    }
  } catch {
    return 'unavailable'
  }
}

// The random launch path is part of the boundary, even for other localhost pages.
export function launchPolicy(url) {
  const base = new URL(url)
  if (
    base.protocol !== 'http:' ||
    base.hostname !== '127.0.0.1' ||
    !base.port ||
    base.username ||
    base.password ||
    !/^\/[^/]+\/$/.test(base.pathname)
  ) {
    throw new Error('Expected a private loopback launch URL')
  }
  return (raw) => {
    if (!URL.canParse(raw)) return false
    const target = new URL(raw)
    return (
      target.origin === base.origin &&
      !target.username &&
      !target.password &&
      target.pathname.startsWith(base.pathname)
    )
  }
}

export function glassEnabled(platform, requested, reduced) {
  return platform === 'darwin' && requested === true && !reduced
}
