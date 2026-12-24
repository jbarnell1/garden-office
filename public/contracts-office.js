// A name a person gives one working context. It is a label for them and never
// an address, a path or permission to open anything.
export const officeLimits = Object.freeze({ name: 40, saved: 12 })

// What an added folder may show the office, each agreed separately.
export const folderGrants = Object.freeze(['git', 'activity'])

/** @param {unknown} value */
export function officeName(value) {
  if (typeof value !== 'string' || value.length > officeLimits.name * 4) return ''
  const text = value.replace(/\s+/gu, ' ').trim()
  return text.length <= officeLimits.name && !/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(text) ? text : ''
}

/** @param {string} value */
export const sameOfficeName = (value) => value.normalize('NFC').toLowerCase()
