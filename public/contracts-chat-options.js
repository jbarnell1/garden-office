import { validClaudeModel, validModel, validProvider } from './contracts-conversation.js'

/** @param {string} value @param {string} label */
const choice = (value, label) => Object.freeze({ value, label })
const configured = choice('', 'Provider settings')
const automatic = choice('', 'Provider default')
const modes = {
  // Claude Code's auto mode reviews routine actions itself and still asks
  // about the rest. An unset mode, including one on an older link, means auto.
  claude: Object.freeze([
    choice('', 'Auto'),
    choice('manual', 'Ask first'),
    choice('plan', 'Plan first'),
    choice('settings', 'Claude Code settings'),
  ]),
  codex: Object.freeze([configured, choice('read-only', 'Read-only sandbox')]),
  copilot: Object.freeze([configured]),
}

// Suggestions, never an account entitlement. The provider validates the
// chosen model on connection. Manual IDs use the ordinary model validators.
const models = {
  claude: Object.freeze([
    automatic,
    choice('sonnet', 'Sonnet'),
    choice('opus', 'Opus'),
    choice('fable', 'Fable'),
    choice('haiku', 'Haiku'),
  ]),
  codex: Object.freeze([automatic, choice('gpt-5.4', 'GPT-5.4'), choice('gpt-5.3-codex', 'GPT-5.3 Codex')]),
  copilot: Object.freeze([
    automatic,
    choice('gpt-5.2', 'GPT-5.2'),
    choice('claude-sonnet-4.5', 'Claude Sonnet 4.5'),
  ]),
}
/** @param {unknown} provider */
export const chatModes = (provider) => (validProvider(provider) ? modes[provider] : [])
/** @param {unknown} provider */
export const chatModels = (provider) => (validProvider(provider) ? models[provider] : [])
/** @param {unknown} provider @param {unknown} mode */
export const validChatMode = (provider, mode) => chatModes(provider).some((entry) => entry.value === mode)

// Provider labels and descriptions can carry arbitrary text. Limit the
// picker to distinct identifiers the same adapter can actually accept.
/** @param {unknown} provider @param {unknown} values @returns {string[]} */
export function reportedModels(provider, values) {
  if (!validProvider(provider) || !Array.isArray(values)) return []
  const ids = new Set()
  for (const id of values.slice(0, 256)) {
    if (!id || id === 'custom' || id === 'default' || !validModel(id)) continue
    if (provider === 'claude' && !validClaudeModel(id)) continue
    ids.add(id)
    if (ids.size === 64) break
  }
  return [...ids]
}
