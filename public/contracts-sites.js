// Site identity is a build decision. URL shapes alone can only suggest a service.
export const pageLimit = 4
export const serviceNames = Object.freeze({
  github: 'GitHub',
  jira: 'Jira',
  argo: 'Argo CD',
  grafana: 'Grafana',
})
export const environments = ['production', 'staging', 'development', 'test']
/** @param {string} e */
export const environmentName = (e) => (e ? e[0].toUpperCase() + e.slice(1) : '')
const project = /^[A-Z][A-Z0-9]{1,15}$/
const repository = /^[a-z0-9-]{1,39}\/[a-z0-9_.-]{1,100}$/i
const fields = ['origin', 'service', 'environment', 'mode', 'projects', 'repositories', 'assets']
const modes = ['browser', 'temporary', 'remember']
/** @typedef {{origin:string, service:string, environment:string, mode:string, projects:string[], repositories:string[], assets:string[]}} Site */
/** @param {unknown} value @param {(x:string)=>boolean} valid */
const list = (value, valid) =>
  Array.isArray(value) && value.length <= 32 && value.every((x) => typeof x === 'string' && valid(x))

/** @param {unknown} rows @param {(origin:string)=>boolean} validOrigin @returns {Site[]} */
export function validateSites(rows, validOrigin) {
  const origins = new Set()
  if (!Array.isArray(rows) || rows.length > 32) throw RangeError('Invalid site configuration')
  return rows.map((row) => {
    if (!row || typeof row !== 'object' || Object.keys(row).some((k) => !fields.includes(k)))
      throw RangeError('Unknown site option')
    const {
      origin,
      service,
      environment = '',
      mode = 'browser',
      projects = [],
      repositories = [],
      assets = [],
    } = row
    if (
      !validOrigin(origin) ||
      origins.has(origin) ||
      !Object.hasOwn(siteNames, service) ||
      typeof service !== 'string' ||
      !modes.includes(mode) ||
      (environment !== '' && !environments.includes(environment)) ||
      (origin === 'https://github.com' && service !== 'github') ||
      !list(projects, (x) => service === 'jira' && project.test(x)) ||
      !list(repositories, (x) => service === 'github' && repository.test(x) && !/\/\.+$/.test(x)) ||
      !list(assets, validOrigin)
    )
      throw RangeError('Invalid or duplicate site rule')
    origins.add(origin)
    return {
      origin,
      service,
      environment,
      mode,
      projects: [...projects],
      repositories: [...repositories],
      assets: [...assets],
    }
  })
}

export const githubSite = {
  service: 'github',
  mode: 'remember',
  origin: 'https://github.com',
  environment: '',
  assets: [],
}
// Pages people share from Claude and ChatGPT. Claude draws what somebody made
// on a domain of its own, so that one domain may sit inside the page. Seen on
// live public pages, December 2026.
const sharedSites = [
  {
    service: 'claude',
    mode: 'remember',
    origin: 'https://claude.ai',
    environment: '',
    assets: ['https://assets-proxy.anthropic.com', 'https://s-cdn.anthropic.com', 'https://cdnjs.cloudflare.com'],
    content: 'claudeusercontent.com',
  },
  { service: 'chatgpt', mode: 'remember', origin: 'https://chatgpt.com', environment: '', assets: [] },
]
/** Services the office knows by address, besides the ones a build configures. */
export const siteNames = Object.freeze({ ...serviceNames, claude: 'Claude', chatgpt: 'ChatGPT' })
/** @param {{origin:string,github:boolean}} target @param {Site[]} rules */
export function siteFor(target, rules) {
  return (
    rules.find((r) => r.origin === target.origin) ??
    (target.github ? githubSite : sharedSites.find((site) => site.origin === target.origin))
  )
}
// Older Claude links lead through another address. Go straight to the page.
/** @param {string} href */
export const sharedAddress = (href) =>
  href.replace(/^https:\/\/claude\.site\/(?:public\/)?artifacts\/([a-f0-9-]{36})\/?$/i, 'https://claude.ai/public/artifacts/$1')
/** @param {string} token @param {Site[]} rules */
export function resolveReference(token, rules) {
  const match = /^([A-Z][A-Z0-9]{1,15})-([1-9]\d{0,8})$/.exec(token)
  const pr = /^([a-z0-9-]{1,39}\/[a-z0-9_.-]{1,100})#([1-9]\d{0,8})$/i.exec(token)
  if (!match && !pr) return
  const repo = pr?.[1] ?? ''
  const found = rules.filter((r) =>
    match
      ? r.projects.includes(match[1])
      : r.repositories.some((x) => x.toLowerCase() === repo.toLowerCase()),
  )
  if (found.length !== 1) return
  return found[0].origin + (match ? '/browse/' + token : '/' + repo + '/pull/' + pr?.[2])
}
