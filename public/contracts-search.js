// Match only labels chosen by callers. Keep paths, opaque keys and provider
// content out of the search terms in both the desktop and the renderer.
/** @param {string} text */
export const normalize = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * @param {string} text
 * @param {string} query
 */
export function chatMatches(text, query) {
  // Direction belongs to the origin label. Matching these words separately
  // would also find the opposite handover on the same person's desk.
  const words =
    normalize(query).match(
      /(?:passed|sending note) from (?:claude(?: code)?|codex|copilot)\b|(?:worktree|desk|chat)\s+\d+\b|\S+/g,
    ) || []
  const row = normalize(text)
  return words.every((word) => {
    const address = /^(worktree|desk|chat)\s+(\d+)$/.exec(word)
    if (!address) return row.includes(word)
    const [, field, number] = address
    return new RegExp('\\b' + field + ' ' + Number(number) + '\\b').test(row)
  })
}
