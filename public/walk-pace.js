// Smooth movement matters more than sharpness on foot. Watch the frames that
// were asked for at full rate and give up one level of detail at a time.
export const slowest = 1000 / 45
const sample = 40

export function walkPace(start = 0) {
  let level = start,
    frames = [],
    struggling = false
  return {
    get level() {
      return level
    },
    /** Already at the simplest drawing and still slow. */
    get struggling() {
      return struggling
    },
    rest() {
      frames = []
    },
    /** Milliseconds between two frames while moving. True when it changed. */
    feed(ms) {
      // A single stall is a loaded file or another program, not the scene.
      if (!(ms > 0) || ms > 140) return false
      frames.push(ms)
      if (frames.length < sample) return false
      const median = frames.sort((a, b) => a - b)[sample >> 1]
      frames = []
      if (median <= slowest + 0.6) {
        struggling = false
        return false
      }
      if (level === 3) {
        const news = !struggling
        struggling = true
        return news
      }
      level++
      return true
    },
  }
}
