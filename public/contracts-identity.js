// Layout, session and watch references share this wire format.
// Shape alone never verifies ownership or grants access.
/** @param {unknown} value @returns {value is string} */
export const isOpaque = (value) => typeof value === 'string' && /^[0-9a-f]{24}$/.test(value)


// An inherited look supplies a display name until this thread gets its own.
// Never use this reference to select, resume or authorize a conversation.
/**
 * @param {string|undefined} current
 * @param {unknown} previous
 * @param {Record<string,unknown>|undefined} cast
 */
export function conversationLook(current, previous, cast) {
  if (!current || cast?.[current]) return current
  if (isOpaque(previous)) return 'chat:' + previous
}
