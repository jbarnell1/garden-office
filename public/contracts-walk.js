// How someone likes to move on foot, and whether they ever have. Presentation only, so it is kept with
// the other display choices. Nothing about where they walked is.
export const angle = { least: 50, most: 84, usual: 64 }
const switches = /** @type {const} */ (['steps', 'hop', 'keep', 'stick', 'been'])
const { atan, max, min, PI, tan } = Math

/** @typedef {{ view: number, steps: boolean, hop: boolean, keep: boolean, stick: boolean, been: boolean, hands: number }} WalkPrefs */

/**
 * Only the choices that make sense, from storage or a form.
 * @param {any} value
 */
export function walkPrefs(value) {
  /** @type {Partial<WalkPrefs>} */
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  if (Number.isInteger(value.view) && value.view >= angle.least && value.view <= angle.most) out.view = value.view
  for (const name of switches) if (typeof value[name] === 'boolean') out[name] = value[name]
  // A colour. Whoever draws the hands falls back when it isn’t one they know.
  if (Number.isInteger(value.hands) && value.hands > 0 && value.hands <= 0xffffff) out.hands = value.hands
  return out
}

/**
 * With less motion, spots and turns arrive instead of gliding, until told otherwise.
 * @param {unknown} prefs
 * @param {boolean} motion
 */
export function comfort(prefs, motion) {
  const usual = { view: angle.usual, steps: !motion, hop: !motion, keep: false, stick: false, been: false }
  return { ...usual, ...walkPrefs(prefs) }
}

/**
 * Vertical angle in degrees. A tall phone still sees the width of a desk.
 * @param {number} view
 * @param {number} aspect
 */
export const lens = (view, aspect) =>
  aspect >= 1 ? view : max(view, min(86, (atan(tan((24 * PI) / 180) / aspect) * 360) / PI))
