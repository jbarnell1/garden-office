import { siteFor } from '../public/contracts-sites.js'
import { webAddress } from '../public/web-address.js'

// A company build can review additional exact GitHub and identity origins
// here. Do not make these lists configurable by repositories or chat text.
const assets = ['githubassets.com', 'githubusercontent.com']
export const profileNames = ['personal', 'work']
const within = (host, domain) => host === domain || host.endsWith('.' + domain)
// Signed sign-in requests travel in the address and outgrow an ordinary link.
export const pageAddress = (raw) => webAddress(raw, 32768)

// Where a page may go to sign in: the service's own account pages, then either
// the build's reviewed list or, without one, the pages a person agreed to.
export function signInPage(target, origin, approved) {
  const { login, signIn } = target.site ?? {}
  if (login?.includes(origin)) return true
  return signIn ? signIn.includes(origin) : !!approved?.has(origin)
}

// SAML, OpenID Connect and WS-Federation all name themselves in the address.
function asksToSignIn(href) {
  const query = new URL(href).searchParams
  return (
    query.has('SAMLRequest') ||
    (query.has('client_id') && ['response_type', 'redirect_uri', 'request', 'request_uri'].some((k) => query.has(k))) ||
    (query.has('wa') && query.has('wtrealm'))
  )
}

// One decision for the page itself. An ordinary link to somewhere else is
// blocked. Only a step in signing in is worth a question.
export function navigation(target, raw, { from, redirected = false, posted = false, approved } = {}) {
  const link = pageAddress(raw)
  if (!link) return 'block'
  if (link.origin === target.origin) return 'allow'
  if (!link.secure) return 'block'
  if (signInPage(target, link.origin, approved)) return 'allow'
  if (target.site?.signIn) return 'block'
  const left = pageAddress(from)?.origin
  const signing = !!left && left !== target.origin && signInPage(target, left, approved)
  // A download or picture host is part of the site, never a place to sign in.
  if (!signing && !asksToSignIn(link.href) && allowedRequest(target, link.href, 'other')) return 'block'
  return signing || redirected || posted || asksToSignIn(link.href) ? 'ask' : 'block'
}

// Okta Verify answers a sign-in page from this computer on these ports:
// https://support.okta.com/help/s/article/okta-verify-loopback-ports-for-probing
export const verifierPorts = [8769, 65111, 65121, 65131, 65141, 65151]
const local = /^(?:localhost|.+\.localhost|\[.*\]|\d+(?:\.\d+){3})$/
function whileSigningIn(page, raw, type) {
  if (type === 'subFrame' && (raw === 'about:blank' || raw === 'about:srcdoc')) return true
  if (raw.startsWith('blob:' + page + '/')) return true
  const link = pageAddress(type === 'webSocket' ? raw.replace(/^wss:/, 'https:') : raw)
  if (!link) return false
  const { hostname, port } = new URL(link.href)
  if (link.secure) return !local.test(hostname)
  return type === 'xhr' && ['127.0.0.1', 'localhost'].includes(hostname) && verifierPorts.includes(Number(port))
}

export function allowedRequest(target, raw, type, { page, approved } = {}) {
  if (typeof raw !== 'string') return false
  if (type !== 'mainFrame') {
    const at = pageAddress(page)?.origin
    // A sign-in page brings its own scripts, checks and frames.
    if (at && at !== target.origin && signInPage(target, at, approved)) return whileSigningIn(at, raw, type)
  }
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
  const link = pageAddress(type === 'webSocket' ? raw.replace(/^wss:/, 'https:') : raw)
  if (!link) return false
  if (link.origin === target.origin) return true
  if (!link.secure) return false
  if (signInPage(target, link.origin, approved)) return true
  if (type === 'mainFrame') return false
  if (target.site?.assets.includes(link.origin)) return true
  if (content && within(link.host, content)) return true
  if (target.site?.domains?.some((domain) => within(link.host, domain))) return true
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
