// Command basenames only. Extensions on Windows are supplied by the office.
export const toolLimits = Object.freeze({ count: 8, length: 40 })

/** @param {unknown} input @returns {input is string[]} */
export function validTools(input) {
  if (!Array.isArray(input) || !input.length || input.length > toolLimits.count) return false
  const seen = new Set()
  for (const name of input) {
    if (
      typeof name !== 'string' ||
      name.length > toolLimits.length ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(name) ||
      /^(?:aux|con|nul|prn|com\d|lpt\d)$/i.test(name) ||
      seen.has(name)
    )
      return false
    seen.add(name)
  }
  return true
}
