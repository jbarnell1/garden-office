export const releaseSources = Object.freeze({ claude: 'Claude Code', codex: 'Codex', copilot: 'Copilot CLI' })
export const releaseRepos = Object.freeze({
  claude: 'anthropics/claude-code',
  codex: 'openai/codex',
  copilot: 'github/copilot-cli',
})

export function validReleaseTag(tag) {
  return typeof tag === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,95}$/.test(tag)
}

export function releaseInfo(source, item) {
  if (typeof source !== 'string' || !Object.hasOwn(releaseRepos, source)) return
  const { tag, published } = item ?? {}
  if (!validReleaseTag(tag)) return
  if (!Number.isSafeInteger(published) || published <= 0 || published >= 8.64e15) return
  return {
    tag,
    published,
    url: `https://github.com/${releaseRepos[source]}/releases/tag/${encodeURIComponent(tag)}`,
  }
}

const required = ['budget', 'interval', 'keep', 'quiet', 'source']
const flags = ['topics', 'quietDesk']

export function validReleaseConfig(config) {
  if (!config || Object.getPrototypeOf(config) !== Object.prototype) return false
  if (!required.every((key) => Object.hasOwn(config, key))) return false
  for (const key of Object.keys(config)) {
    if (!required.includes(key) && !(flags.includes(key) && typeof config[key] === 'boolean')) return false
  }
  return (
    typeof config.source === 'string' &&
    Object.hasOwn(releaseSources, config.source) &&
    [1, 6, 12, 24].includes(config.interval) &&
    Number.isInteger(config.budget) &&
    config.budget >= 1 &&
    config.budget <= 12 &&
    typeof config.quiet === 'boolean' &&
    [1, 5, 10].includes(config.keep)
  )
}
