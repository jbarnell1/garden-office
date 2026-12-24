// Answering someone two floors up should not cost you your place. The first
// jump remembers where you stood, more jumps on the way keep it, and one key
// takes you back. Nothing here is saved, and stepping out forgets it.

/** @typedef {{ building: string, floor: string, level: number, x: number, z: number, yaw: number, pitch: number }} Spot */

/** @param {Spot} a @param {Spot} b */
const beside = (a, b, far) => a.building === b.building && a.level === b.level && Math.hypot(a.x - b.x, a.z - b.z) < far

export function walkTrail() {
  /** @type {Spot | undefined} */ let mark
  /** @type {Spot | undefined} */ let landing
  return {
    /** About to jump. A chain of jumps is one errand, a walk in between starts another. */
    leaving(/** @type {Spot} */ here) {
      if (mark && (!landing || beside(here, landing, 2.5))) return
      mark = here
      landing = undefined
    },
    landed(/** @type {Spot} */ here) {
      if (mark) landing = here
    },
    /** Where to go back to, unless you are standing there already. */
    from(/** @type {Spot} */ here) {
      return mark && !beside(here, mark, 1.2) ? mark : undefined
    },
    clear() {
      mark = landing = undefined
    },
  }
}

/** Floors open and close while someone is away. Follow the name, not the number. */
export function floorOf(/** @type {Spot} */ mark, /** @type {string[]} */ floors) {
  return floors[mark.level] === mark.floor ? mark.level : floors.indexOf(mark.floor)
}
