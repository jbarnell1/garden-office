// Model identifiers carry a family and a version. Compare those, never a
// provider's marketing text, and never guess across families.
/** @param {string} id */
export const bareModel = (id) => id.replace(/\[1m\]$/, '')

/** @param {string} id */
function split(id) {
  const plain = bareModel(id).replace(/-(?:20\d{6}|20\d\d-\d\d-\d\d)$/, '')
  const match = /^(.*?)(\d+(?:[.-]\d+)*)(.*)$/.exec(plain)
  if (!match) return { family: plain, version: [] }
  return { family: match[1] + '#' + match[3], version: match[2].split(/[.-]/).map(Number) }
}

/** @param {string} a @param {string} b */
export const sameFamily = (a, b) => split(a).family === split(b).family

/** Whether a is a later version of the same model as b.
 * @param {string} a @param {string} b */
export function newerModel(a, b) {
  const x = split(a),
    y = split(b)
  if (x.family !== y.family) return false
  for (let i = 0; i < Math.max(x.version.length, y.version.length); i++) {
    const step = (x.version[i] ?? 0) - (y.version[i] ?? 0)
    if (step) return step > 0
  }
  return false
}

/** A readable name for a known shape of identifier. Others stay as they are.
 * @param {string} id @returns {string} */
export function modelName(id) {
  if (id.endsWith('[1m]')) return modelName(bareModel(id)) + ' · 1M context'
  const claude = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-20\d{6})?$/.exec(bareModel(id))
  if (claude) return claude[1][0].toUpperCase() + claude[1].slice(1) + ' ' + claude[2] + (claude[3] ? '.' + claude[3] : '')
  const gpt = /^gpt-(\d+(?:\.\d+)*)((?:-[a-z]+)*)$/.exec(id)
  if (gpt) return 'GPT-' + gpt[1] + gpt[2].replace(/-([a-z])/g, (_, c) => ' ' + c.toUpperCase())
  return /^(?:opus|sonnet|haiku|fable)$/.test(id) ? id[0].toUpperCase() + id.slice(1) : id
}
