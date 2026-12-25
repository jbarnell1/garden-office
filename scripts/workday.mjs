// The script of a fictional day: who comes in, what they do, when they need
// an answer and when they leave. It knows the rules a reader of the guide
// would, and nothing about how the office applies them.
export const MINUTE = 60_000

/**
 * @typedef {{ session: string, state: 'working' | 'waiting' | 'idle' | 'gone', since: number, sign: number, until: number, turn: number, helpers: string[], leaves: number }} Worker
 */
export function fictionalDay({ hours = 8, seed = 1 } = {}) {
  let n = (seed * 2654435761) >>> 0 || 1
  const random = () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296
  const between = (a, b) => a + (b - a) * random()
  /** @type {Worker[]} */
  const workers = []
  const length = hours * 60
  let minute = 0,
    came = 0
  // Quiet first thing, busy late morning, a lull at lunch, busy again.
  const wanted = (m) => {
    const t = m / length
    if (m >= length - 12) return 0
    return Math.round(t < 0.1 ? 3 : t < 0.42 ? 9 : t < 0.54 ? 4 : t < 0.85 ? 11 : 4)
  }
  const tools = ['Read', 'Edit', 'Grep', 'Bash', 'Write', 'Read']

  function step(out, m) {
    const say = (w, event, extra, helper) => {
      out.push({ at: (m - first) * MINUTE + out.filter((e) => e.minute === m).length * 7, minute: m, session: w.session, event, extra: { ...extra, ...(helper && { agent_id: helper }) } })
      if (!helper) w.sign = m
    }
    const present = workers.filter((w) => w.state !== 'gone')
    if (present.length < wanted(m) && random() < 0.75) {
      const w = { session: 'worker-' + ++came, state: 'working', since: m, sign: m, until: m + between(4, 25), turn: 1, helpers: [], leaves: m + between(35, 210) }
      workers.push(w)
      say(w, 'SessionStart')
      say(w, 'UserPromptSubmit')
    }
    for (const w of present) {
      const closing = m >= length - 10
      if ((closing || m > w.leaves) && w.state !== 'waiting' || (closing && m >= length - 4)) {
        for (const h of w.helpers.splice(0)) say(w, 'SubagentStop', {}, h)
        w.state = 'gone'
        say(w, 'SessionEnd')
        continue
      }
      if (w.state === 'working') {
        const busy = 1 + Math.floor(random() * 4)
        for (let i = 0; i < busy; i++) {
          const tool_name = tools[Math.floor(random() * tools.length)]
          say(w, 'PreToolUse', { tool_name })
          say(w, 'PostToolUse', { tool_name })
        }
        // A lead sometimes sends out a crowd, and they are all busy at once.
        if (!w.helpers.length && random() < 0.018) {
          w.helpers = Array.from({ length: 3 + Math.floor(random() * 12) }, (_, i) => `helper-${w.session}-${m}-${i}`)
          for (const h of w.helpers) say(w, 'SubagentStart', {}, h)
          w.until = Math.max(w.until, m + 9)
        } else if (w.helpers.length && m > w.since && random() < 0.12) {
          for (const h of w.helpers.splice(0)) say(w, 'SubagentStop', {}, h)
        }
        for (const h of w.helpers)
          for (let i = 0; i < 6; i++) {
            say(w, 'PreToolUse', { tool_name: 'Read' }, h)
            say(w, 'PostToolUse', { tool_name: 'Read' }, h)
          }
        if (m >= w.until && !w.helpers.length) {
          w.since = m
          if (random() < 0.4) {
            w.state = 'waiting'
            // Most answers come quickly. Some wait through a meeting.
            w.until = m + (random() < 0.7 ? between(1, 4) : between(8, 45))
            say(w, 'PermissionRequest', { tool_name: 'Bash' })
            // Claude Code repeats itself a few seconds later.
            say(w, 'Notification', { notification_type: 'permission_prompt' })
          } else {
            w.state = 'idle'
            w.until = m + between(1, 30)
            say(w, 'Stop')
          }
        }
      } else if (m >= w.until) {
        if (w.state === 'idle') say(w, 'UserPromptSubmit')
        else say(w, 'PostToolUse', { tool_name: 'Bash' })
        w.state = 'working'
        w.since = m
        w.turn++
        w.until = m + between(4, 25)
      }
    }
  }
  let first = 0
  return {
    get over() {
      return minute >= length
    },
    get came() {
      return came
    },
    /** Everything that happens in the next stretch, in order. */
    next(minutes) {
      first = minute
      const out = []
      for (let i = 0; i < minutes; i++) step(out, minute++)
      return out
    },
    /** Who should be where, by the rules in the guide. */
    people: () =>
      workers.map((w) => {
        const quiet = minute - w.sign
        // A request keeps its desk until it is answered, however long that takes.
        const limit = w.state === 'waiting' ? Infinity : w.state === 'idle' ? 2 : 5
        const expected =
          w.state === 'gone' ? 'gone' : w.helpers.length ? 'here' : quiet > limit + 1 ? 'quiet' : quiet >= limit - 1 ? 'unsure' : 'here'
        return { session: w.session, state: w.state, turn: w.turn, quiet, expected, helpers: w.helpers.length, names: w.helpers }
      }),
  }
}
