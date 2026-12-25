// Someone joining or leaving changes who is in a room, not where its walls and
// desks stand. A survey reads every triangle, so use the last one again while
// exactly the same triangles are drawn in exactly the same places.
export function groundMemory(keep = 3) {
  const ids = new WeakMap()
  let count = 0
  const id = (thing) => {
    if (!thing) return 0
    if (!ids.has(thing)) ids.set(thing, ++count)
    return ids.get(thing)
  }
  const saved = []
  return (area, parts, garden, survey) => {
    const print = new Float64Array(parts.length * 19 + 5)
    let n = 0
    for (const value of [area.x0, area.z0, area.x1, area.z1, id(garden)]) print[n++] = value
    for (const { position, index, water, matrix } of parts) {
      print[n++] = id(position)
      print[n++] = id(index)
      print[n++] = water ? 1 : 0
      for (let i = 0; i < 16; i++) print[n++] = matrix[i]
    }
    const at = saved.findIndex((s) => s.print.length === print.length && s.print.every((v, i) => v === print[i]))
    const [found = { print, field: survey(area, parts, garden) }] = at < 0 ? [] : saved.splice(at, 1)
    saved.unshift(found)
    saved.length = Math.min(saved.length, keep)
    return found.field
  }
}
