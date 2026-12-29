import { siteNames, siteFor, environmentName, resolveReference } from './contracts-sites.js'
import { icon } from './studio-ui.js'

import { siteRules } from './site-policy.js'
let rules = []
export function setSites(rows) {
  rules = siteRules(rows)
}
export const siteDetails = (target) => describeSite(target, rules)
export const referenceUrl = (token) => resolveReference(token, rules)
const symbols = {
  github: 'git-pull-request',
  jira: 'layers',
  argo: 'git-branch',
  grafana: 'panels-top-left',
  claude: 'file-text',
  chatgpt: 'file-text',
}
// What somebody shared, from the shape of the address alone.
const shared = {
  claude: [
    [/^\/(?:public\/artifacts|artifacts?|code\/artifact)\/[\w-]{8,64}(?:\/|$)/, 'Shared page'],
    [/^\/share\/[\w-]{8,64}\/?$/, 'Shared chat'],
  ],
  chatgpt: [
    [/^\/canvas\/shared\/[\w-]{8,64}\/?$/, 'Shared canvas'],
    [/^\/(?:share|s)\/[\w-]{8,64}\/?$/, 'Shared chat'],
  ],
}
export const siteIcon = (service, size = 15) => icon(symbols[service] ?? 'sprout', size)

export function decorateLink(button, target) {
  const info = siteDetails(target)
  if (!info.service) return
  button.dataset.platform = info.service
  button.insertAdjacentHTML('afterbegin', siteIcon(info.service, 14))
  const environment = environmentName(info.environment)
  if (environment) {
    const badge = document.createElement('span')
    badge.className = 'ws-environment'
    badge.dataset.env = info.environment
    badge.textContent = environment
    button.append(badge)
  }
  button.setAttribute(
    'aria-label',
    [info.name, button.getAttribute('aria-label'), environment].filter(Boolean).join(' · '),
  )
}

export function describeSite(target, rules = []) {
  const rule = siteFor(target, rules)
  const { pathname, hostname, searchParams } = new URL(target.href)
  const issue = /\/browse\/([A-Z][A-Z0-9]{1,15}-[1-9]\d{0,8})\/?$/.exec(pathname)
  const pull = /^\/([\w.-]+\/[\w.-]+)\/pull\/([1-9]\d{0,8})(?:\/|$)/.exec(pathname)
  const app = /\/applications\/((?:[\w.-]{1,64}\/)?[\w.-]{1,80})\/?$/.exec(pathname)
  const graph = /\/d(?:-solo)?\/([\w-]{1,64})(?:\/([\w-]{1,96}))?\/?$/.exec(pathname)
  const service =
    rule?.service ??
    (issue
      ? 'jira'
      : app
        ? 'argo'
        : graph
          ? 'grafana'
          : pull
            ? 'github'
            : undefined)
  // Confluence shares its Jira site's address and sign-in.
  const wiki = hostname.endsWith('.atlassian.net') && /^\/wiki(?:\/|$)/.test(pathname)
  const name = wiki ? 'Confluence' : siteNames[service]
  let subject
  if (service === 'jira') subject = issue?.[1]
  if (service === 'github' && pull) subject = pull[1] + ' #' + pull[2]
  if (service === 'argo') subject = app?.[1]
  if (Object.hasOwn(shared, service)) subject = shared[service].find(([shape]) => shape.test(pathname))?.[1]
  if (service === 'grafana' && graph) {
    subject = (graph[2] || graph[1]).replaceAll('-', ' ')
    const from = searchParams.get('from')
    if (/^now-[1-9]\d{0,3}[smhdw]$/.test(from) && searchParams.get('to') === 'now')
      subject += ' · Last ' + from.slice(4)
  }
  return {
    service,
    name,
    subject,
    environment: rule?.environment || '',
    mode: rule?.mode ?? 'temporary',
    configured: !!rule,
  }
}
