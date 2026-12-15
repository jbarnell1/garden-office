// Only existing local threads. No other actions, prompts or query parameters.
export const threadId = (value) =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
const prefix = 'codex://threads/'
export const validDestination = (url) =>
  typeof url === 'string' && url.startsWith(prefix) && threadId(url.slice(prefix.length))
export const destination = (id) => (threadId(id) ? prefix + id : undefined)
