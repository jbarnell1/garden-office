/**
 * One slow or failed answer isn't a lost office. Git can be busy, or the
 * computer may just have woken up. Say so only after a few misses in a row.
 */
export function contact(patience = 3) {
  let misses = 0
  return {
    heard() {
      misses = 0
    },
    /** Count a miss. True once it's time to tell somebody. */
    missed: () => ++misses >= patience,
  }
}
