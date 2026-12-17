// Layout, session and watch references share this wire format.
// Shape alone never verifies ownership or grants access.
/** @param {unknown} value @returns {value is string} */
export const isOpaque = (value) => typeof value === 'string' && /^[0-9a-f]{24}$/.test(value)
