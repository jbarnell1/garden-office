import { ownSignal } from './crew.js'
import { projectWorker } from './contracts-presence.js'
import { sameReply } from './contracts-turn.js'
import { stageLabel } from './review-stages.js'

// What is new at each desk since someone last looked. Only a verified change
// makes a mark: a completed reply, a turn that ended or an explicit report of
// checks. The first reading is the starting point and never news. Nothing is
// inferred from a tool name, a note's words or the time a turn took.
const freshFor = 15_000

/** @typedef {{ lamp?: 'reply'|'stopped', flower?: 'pass'|'fail' }} Mark */

/** @param {Mark | undefined} mark */
export function markLabel(mark) {
  return [
    mark?.lamp && { reply: 'New reply', stopped: 'Turn ended' }[mark.lamp],
    mark?.flower && stageLabel({ kind: 'checks', result: mark.flower }),
  ]
    .filter(Boolean)
    .join(' · ')
}

// A few words for a whole floor. A result is still only what a desk reported.
/** @param {Array<Mark | undefined>} list */
export function floorNews(list) {
  const marks = list.filter((mark) => mark?.lamp || mark?.flower)
  if (marks.length > 1) return marks.length + ' new'
  const [mark] = marks
  if (!mark) return ''
  return mark.lamp ? markLabel({ lamp: mark.lamp }) : 'Reported ' + mark.flower
}

export function deskMarks() {
  /** @type {Map<string, Mark>} */
  const marks = new Map()
  const known = new Map()
  let read

  function change(id, part) {
    const mark = { ...marks.get(id), ...part }
    if (mark.lamp || mark.flower) marks.set(id, mark)
    else marks.delete(id)
  }
  return {
    get: (id) => marks.get(id),
    reset() {
      marks.clear()
      known.clear()
      read = undefined
    },
    /** Someone is standing at this desk. */
    seen: (id) => marks.delete(id),
    /**
     * @returns {Array<{ id: string, lamp?: string, flower?: string }>} what just happened, for a brief flourish
     */
    update({ people, rowOf, notes, owner, now = Date.now() }) {
      const news = []
      const here = new Set()
      for (const p of people) {
        if (!projectWorker(p)) continue
        here.add(p.id)
        // A helper's request is not the lead's own turn.
        const { type, at } = ownSignal(p)
        const before = known.get(p.id)
        const row = rowOf(p.id)
        const reply = row && sameReply(row, row) ? row.id + '/' + row.turn : before?.reply
        known.set(p.id, { type, at, reply })
        if (!before) continue
        // They have moved on, so whatever ended before is no longer the news.
        if (!['idle', 'stale'].includes(type) || (row && row.state !== 'idle')) {
          change(p.id, { lamp: undefined })
          continue
        }
        const stopped =
          !row &&
          p.presence?.kind !== 'conversation' &&
          !p.parent &&
          type === 'idle' &&
          at >= before.at &&
          !['idle', 'stale', 'end'].includes(before.type) &&
          !p.history?.at(-1)?.interrupted
        const lamp = reply !== before.reply ? 'reply' : stopped ? 'stopped' : undefined
        if (!lamp) continue
        change(p.id, { lamp })
        if (now - at <= freshFor) news.push({ id: p.id, lamp })
      }
      for (const id of known.keys())
        if (!here.has(id)) {
          known.delete(id)
          marks.delete(id)
        }
      const reports = notes.filter((note) => note.kind === 'checks' && stageLabel(note))
      if (read)
        for (const note of reports.filter((n) => !read.has(n.id)).sort((a, b) => a.at - b.at)) {
          const { person, superseded } = owner(note)
          if (!person || superseded || !here.has(person.id)) continue
          change(person.id, { flower: note.result })
          if (now - note.at <= freshFor) news.push({ id: person.id, flower: note.result })
        }
      read = new Set(reports.map((note) => note.id))
      return news
    },
  }
}
