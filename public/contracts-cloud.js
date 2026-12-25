// A Claude session that runs on Anthropic's computers. The office keeps its
// link and a name for it, and never its messages.
export const cloudLimits = Object.freeze({ saved: 12, name: 40, text: 16000 })
/** @typedef {{id:string, name:string, at:number}} CloudSession */

/** Accepts what Claude Code accepts: a session ID, or its claude.ai link. */
/** @param {unknown} raw @returns {string|undefined} */
export function cloudId(raw) {
  if (typeof raw !== 'string' || raw.length > 400) return
  const link = /^(?:https:\/\/)?claude\.ai\/code\/([^/?#]+)\/?(?:[?#].*)?$/.exec(raw.trim())
  const id = link ? link[1] : raw.trim()
  return /^(?:session|cse)_[A-Za-z0-9]{8,64}$/.test(id) ? id : undefined
}
/** @param {string} id */
export const cloudAddress = (id) => 'https://claude.ai/code/' + id
/** @param {string} id */
export const continueCommand = (id) => 'claude --teleport ' + id

/** @param {unknown} raw */
export function cloudName(raw) {
  if (typeof raw !== 'string') return ''
  const text = raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ')
  return Array.from(text.trim()).slice(0, cloudLimits.name).join('')
}
/** @param {any} input @returns {CloudSession[]} */
export function cloudList(input) {
  /** @type {CloudSession[]} */
  const rows = []
  for (const row of Array.isArray(input) ? input : []) {
    const id = cloudId(row?.id)
    if (id !== row?.id || !id || rows.some((r) => r.id === id) || !Number.isSafeInteger(row.at)) continue
    rows.push({ id, name: cloudName(row.name) || 'Cloud session', at: row.at })
  }
  return rows.slice(-cloudLimits.saved)
}
