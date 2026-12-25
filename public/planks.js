/** Rows of planks between two walls, staggered so no two joints line up. */
export function planks(length, across, width, seed = 1) {
  const rows = Math.max(1, Math.round(across / width)),
    size = across / rows,
    out = []
  let n = seed
  const random = () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296
  for (let row = 0; row < rows; row++) {
    let from = 0
    while (from < length - 1e-6) {
      const wanted = 1.5 + 1.7 * random() - (from ? 0 : random())
      // A short offcut at the wall joins the plank before it.
      const to = length - from - wanted < 0.5 ? length : from + wanted
      out.push({ from, to, at: (row + 0.5) * size, size, tone: Math.floor(random() * 97) })
      from = to
    }
  }
  return out
}
