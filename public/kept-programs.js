// Three deletes a shader program along with the last material that used it.
// Rooms, gardens and Headquarters come and go all day, so the same handful of
// programs were compiled again on every trip, and the picture stood still for
// it. There are only so many different ones, and each is small, so keep them.
// A hand-written shader gets a new number every time it comes back, so a kept
// copy of one would never be found again.
export function keepPrograms(renderer) {
  const kept = new WeakSet()
  const render = renderer.render
  let last
  renderer.render = function (...args) {
    render.apply(this, args)
    const { programs } = renderer.info
    const newest = programs?.[programs.length - 1]
    if (!newest || newest === last) return
    last = newest
    for (const program of programs)
      if (!kept.has(program) && program.type !== 'ShaderMaterial') {
        kept.add(program)
        program.usedTimes++
      }
  }
}
