import { siteFor } from '../public/contracts-sites.js'
import { webAddress } from '../public/web-address.js'

// A company build can review additional exact GitHub and identity origins
// here. Do not make these lists configurable by repositories or chat text.
const assets = ['githubassets.com', 'githubusercontent.com']
export const profileNames = ['personal', 'work']
const within = (host, domain) => host === domain || host.endsWith('.' + domain)
export function allowedRequest(target, raw, type) {
  if (typeof raw !== 'string') return false
  // One reviewed domain can hold what a site shows from other people. Nothing
  // else may put a page inside a page.
  const content = target.site?.content
  if (type === 'subFrame') {
    if (!content) return false
    if (raw === 'about:blank' || raw === 'about:srcdoc') return true
    const frame = webAddress(raw)
    return !!frame?.secure && within(new URL(frame.href).hostname, content) && !new URL(frame.href).port
  }
  if (raw.startsWith('blob:' + target.origin + '/') && type !== 'mainFrame') return true
  const link = webAddress(type === 'webSocket' ? raw.replace(/^wss:/, 'https:') : raw)
  if (!link) return false
  if (link.origin === target.origin) return true
  if (type === 'mainFrame' || !link.secure) return false
  if (target.site?.assets.includes(link.origin)) return true
  if (content && within(link.host, content)) return true
  if (!target.github) return false
  return (
    link.host === 'api.github.com' ||
    link.host === 'alive.github.com' ||
    assets.some((host) => within(link.host, host))
  )
}

export function boundsForView(rect, width, height, zoom = 1) {
  if (!Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isFinite)) return
  const [x, y, w, h] = rect.map((n) => Math.round(n * zoom))
  if (x < 0 || y < 44 * zoom || w < 160 || h < 100 || x + w > width + 1 || y + h > height + 1) return
  return { x, y, width: w, height: h }
}

export function workspaceTarget(raw, profile, rules = []) {
  const link = webAddress(raw)
  if (!link) return
  const site = siteFor(link, rules)
  if (profile !== 'temporary' && (site?.mode !== 'remember' || !profileNames.includes(profile))) return
  return { ...link, site }
}
