import { faceOf } from './wardrobe.js'

// Each simultaneously visible copy has its own skeleton and mutable yarn.
// Reuse by face and occurrence, bounded by capacity rather than session count.
// The incoming lift room borrows a separate pool from the current room.
export function castRigs(create, initial = []) {
  const rigs = initial.map((actor) => [actor])
  return (looks) => {
    const counts = []
    return looks.map((look) => {
      const face = faceOf(look)
      const index = counts[face] ?? 0
      counts[face] = index + 1
      const copies = (rigs[face] ??= [])
      const actor = (copies[index] ??= create(face))
      actor.wear(look)
      return actor
    })
  }
}
