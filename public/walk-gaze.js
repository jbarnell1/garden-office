// Keeping someone in view while their panel is open. A person who gets up or
// was already on their way is seen off, not followed: the view goes with them
// for a moment, comes to rest and stays there to be read.
const send = 0.9
const near = 2.4

export function walkGaze() {
  let walked = 0,
    parted = false
  return {
    /** Someone new to talk to. */
    start() {
      walked = 0
      parted = false
    },
    /**
     * How closely to follow this frame, from 1 to not at all.
     * @param {boolean} walking
     * @param {number} away metres to them
     * @param {number} dt
     * @param {boolean} motion
     */
    follow(walking, away, dt, motion) {
      if (!walking) {
        // They stopped close by, so face them again.
        if (parted && away > near) return 0
        walked = 0
        parted = false
        return 1
      }
      if (!motion) {
        // One look, then still.
        const first = !parted
        parted = true
        return first ? 1 : 0
      }
      walked += dt
      parted ||= walked >= send
      return parted ? 0 : 1 - walked / send
    },
  }
}
