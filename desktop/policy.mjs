import { resolve } from 'node:path'

export function projectArgument(args) {
  const i = args.indexOf('--project')
  if (i < 0) return undefined
  const path = args[i + 1]
  if (!path?.trim() || path.startsWith('--')) throw new Error('Expected --project <folder>')
  return resolve(path)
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
