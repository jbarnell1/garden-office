// A value that carries its speed, so a change of mind mid-way turns around
// smoothly. Duration is roughly how long it takes to settle. Bounce runs from
// none at 0 to a lively 0.5.
export function spring({ duration = 0.5, bounce = 0.2, value = 0 } = {}) {
  const pace = (2 * Math.PI) / duration
  const stiffness = pace * pace
  const damping = 2 * (1 - bounce) * pace
  return {
    value,
    speed: 0,
    // Give it a push without moving where it rests.
    kick(speed) {
      this.speed += speed
    },
    /** @returns {boolean} whether it is still moving */
    step(goal, dt, motion = true) {
      if (!motion) {
        this.value = goal
        this.speed = 0
        return false
      }
      // Short steps keep a stiff spring steady after a slow frame.
      let left = Math.min(0.1, Math.max(0, dt))
      while (left > 1e-6) {
        const h = Math.min(left, 1 / 120)
        this.speed += (stiffness * (goal - this.value) - damping * this.speed) * h
        this.value += this.speed * h
        left -= h
      }
      if (Math.abs(goal - this.value) < 0.0008 && Math.abs(this.speed) < 0.008) {
        this.value = goal
        this.speed = 0
        return false
      }
      return true
    },
  }
}
