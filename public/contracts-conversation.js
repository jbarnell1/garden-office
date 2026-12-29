// Shared wire limits count UTF-16 code units, just like HTML maxlength.
// A valid form grants no access. The server still checks the checkout,
// executable, session identity, permissions and capacity at dispatch.
// Discovery hint only. This editable label conveys no provider authority.
export const intakeTopic = 'HQ · Intake'
export const hosts = Object.freeze({ claude: 'Claude Code', codex: 'Codex', copilot: 'Copilot' })
export const providers = Object.freeze(/** @type {const} */ (['claude', 'codex', 'copilot']))
/** @typedef {typeof providers[number]} Provider */
export const conversationLimits = Object.freeze({
  active: 24,
  seats: 50,
  name: 32,
  topic: 72,
  model: 80,
  message: 16000,
  handover: 8000,
  previewMs: 120000,
  // A reviewed list can only save a link, so choosing from it may take longer.
  listMs: 900000,
  recent: 48,
  files: 4,
  imageBytes: 3 * 1024 * 1024,
  textBytes: 128 * 1024,
  combinedTextBytes: 640 * 1024,
})
export const imageBase64Length = 4 * Math.ceil(conversationLimits.imageBytes / 3)

/** @param {unknown} value @returns {value is Provider} */
export function validProvider(value) {
  return providers.some((id) => id === value)
}

/** @param {unknown} seat @returns {seat is number} */
export function validSeat(seat) {
  return typeof seat === 'number' && Number.isInteger(seat) && seat >= 1 && seat <= conversationLimits.seats
}

/** @param {unknown} name @returns {name is string} */
export function validName(name) {
  return (
    typeof name === 'string' &&
    name.length <= conversationLimits.name &&
    /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name)
  )
}

/** @param {unknown} [topic] */
export function validTopic(topic = '') {
  return (
    typeof topic === 'string' &&
    topic.length <= conversationLimits.topic &&
    !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(topic)
  )
}

// The optional context suffix is separate from the model identifier.
const suffix = '[1m]'
export const modelInputLength = conversationLimits.model + suffix.length

/** @param {unknown} model @returns {model is string} */
export function validModel(model) {
  if (typeof model !== 'string' || model.length > modelInputLength) return false
  if (!model) return true
  const id = model.endsWith(suffix) ? model.slice(0, -suffix.length) : model
  return id.length <= conversationLimits.model && /^[a-z0-9][a-z0-9._-]*$/.test(id)
}

/** @param {unknown} model @returns {model is string} */
export function validClaudeModel(model) {
  return (
    typeof model === 'string' &&
    model.length <= 64 &&
    /^(?:(?:opus|sonnet|haiku|fable)|claude-(?:opus|sonnet|haiku|fable)(?:-\d+)*)(?:\[1m\])?$/.test(model)
  )
}

/**
 * @param {{provider:unknown, seat:unknown, name:unknown, topic?:unknown, model?:unknown, remember:unknown}} input
 */
export function conversationProblem({ provider, seat, name, topic, model = '', remember }) {
  if (!validProvider(provider)) return 'provider'
  if (!validSeat(seat)) return 'seat'
  if (!validName(name)) return 'name'
  if (!validTopic(topic)) return 'topic'
  if (!validModel(model) || (provider === 'claude' && model && !validClaudeModel(model))) return 'model'
  if (typeof remember !== 'boolean') return 'remember'
}

/** @param {unknown} value @param {number} [maximum] @returns {value is string} */
export function validMessage(value, maximum = conversationLimits.message) {
  return (
    typeof value === 'string' && !!value.trim() && value.length <= maximum && !/[\u0000\p{Cs}]/u.test(value)
  )
}
