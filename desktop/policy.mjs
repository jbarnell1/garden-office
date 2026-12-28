import { isOpaque } from '../observer/events.mjs'
import { validDestination } from '../public/codex-link.js'

// This must be synchronous for both the native window close and before-quit
// events. Keep the current server and all pending decisions intact on cancel.
export function confirmLeaving(source, dialog, switching = false, additional = 0) {
  const count = (source?.activeConversations() ?? 0) + additional
  if (!count) return true
  return (
    dialog.showMessageBoxSync(source.win, {
      type: 'question',
      message:
        count === 1
          ? 'Close the open office conversation?'
          : 'Close all ' + count + ' open office conversations?',
      detail:
        (additional ? 'This includes conversations in other open projects. ' : '') +
        'This can interrupt work. Unsent messages and pending decisions will disappear. Saved desks reopen next time you visit this project, and file changes remain.',
      buttons: ['Keep open', switching ? 'Close and switch' : 'Close and quit'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    }) === 1
  )
}

export function switchChoice(source, dialog, canKeep) {
  const count = source?.activeConversations()
  if (!count) return 'close'
  if (!canKeep) return confirmLeaving(source, dialog, true) ? 'close' : 'stay'
  const choice = dialog.showMessageBoxSync(source.win, {
    type: 'question',
    message: count === 1 ? 'Keep this conversation open?' : 'Keep all ' + count + ' conversations open?',
    detail:
      'Work can continue in this project and use your account. Drafts stay in memory. Return to answer requests. Closing ends the connections and clears unsent messages.',
    buttons: ['Stay here', 'Keep open and switch', 'Close and switch'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  })
  return ['stay', 'keep', 'close'][choice] ?? 'stay'
}

export function confirmForget(source, dialog, folder) {
  return (
    dialog.showMessageBoxSync(source.win, {
      type: 'question',
      message: 'End this office and forget its shortcut?',
      detail:
        folder.root +
        '\n\nOpen conversations will end. Pending decisions and unsent drafts will disappear. File changes will remain.',
      buttons: ['Keep open', 'End and forget'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    }) === 1
  )
}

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

// The office loads its own files, and nothing in a frame, except a page from
// the project that the office is holding open at its own address.
export function officeRequest(url, holdsPage) {
  const allows = launchPolicy(url)
  const { origin } = new URL(url)
  return (raw, type) => {
    if (type !== 'subFrame' && allows(raw)) return true
    if (!['subFrame', 'image', 'stylesheet', 'script'].includes(type) || !URL.canParse(raw)) return false
    const target = new URL(raw)
    return target.origin === origin && !target.username && !target.password && holdsPage?.(target.pathname) === true
  }
}

export function glassEnabled(platform, requested, reduced) {
  return platform === 'darwin' && requested === true && !reduced
}

// Copying, and the mouse for someone looking round the office on foot. The
// window has to be the one in use, showing an office at its full size.
export function mayUse(permission, { page, mainFrame, trusted, office, companion }) {
  if (!page || !mainFrame || !trusted) return false
  if (permission === 'clipboard-sanitized-write') return true
  return permission === 'pointerLock' && page === office && !companion
}
