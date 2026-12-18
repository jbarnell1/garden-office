import { createTour, nextMoment, standupMarkup } from './standup.js'
import { staleDecisions } from './decisions.js'
import { tableExpired } from './return-table.js'

/**
 * The standup is a disposable illustration of a snapshot. Only the studio
 * knows how to restore a room, find a live desk or review an actual turn.
 * @param {{
 *   motion: () => boolean, level: () => number,
 *   locate: (id:string) => { level:number, index:number } | undefined,
 *   present: (level:number, speaker:number) => void,
 *   finish: () => void, refresh: () => void
 * }} ports
 */
export function standupController({ motion, level, locate, present, finish, refresh }) {
  let current = null,
    saved = null,
    frame = 0,
    visiting = null
  const presented = new Set()
  const row = () => current?.rows[current.index]

  function advance(manual = false) {
    if (!current) return
    frame++
    if (!nextMoment(current, locate, level(), motion())) return finish()
    if (manual) current.paused = true
    present(current.level, current.speaker)
  }
  function start(rows, { story, inside, restore }) {
    if (current) return
    const prior = story && saved
    if (!prior && !rows.length) return
    current = createTour(prior ? prior.rows : rows, { story, inside, restore, motion: motion() })
    if (prior) {
      current.index = prior.index - 1
      saved = null
    }
    advance()
  }
  function end() {
    const restore = current?.restore
    if (current?.story && !saved) {
      for (const moment of current.rows.slice(0, current.index + 1)) presented.add(moment.id)
    }
    current = null
    return restore
  }
  function seek(index, manual = false) {
    if (!current) return
    current.index = index - 1
    advance(manual)
  }
  function reconcile(history, notes, board, local) {
    if (!current && !saved) return
    const retained = new Set([...history, ...notes].filter((e) => !e.branchChanged).map((e) => e.id))
    const expired = (tour) =>
      staleDecisions(tour, notes, board) ||
      (tour && tableExpired(tour.rows, notes, board)) ||
      tour?.rows.some((row) => row.ids?.some((id) => !retained.has(id)))
    if (expired(saved)) saved = null
    if (local && current && (current.story ? expired(current) : staleDecisions(current, notes, board)))
      finish()
  }
  function reviewChanged(watch) {
    // Discard a withdrawn PR update even if a live request interrupted
    // playback. A temporary pause or an in-flight check is not a withdrawal.
    if (!watch || watch.mode === 'stopped' || watch.mode === 'following') {
      for (const tour of new Set([saved, current])) {
        if (!tour?.story) continue
        const last = tour.rows.at(-1)
        if (!last?.reviewBeat || last.id === watch?.beat?.id) continue
        tour.rows.pop()
        if (tour.index < tour.rows.length) continue
        for (const row of tour.rows) presented.add(row.id)
        if (saved === tour) saved = null
        if (current === tour) finish()
      }
    }
  }

  // A pending lookup must never redirect a later frame, including a rewind
  // to the exact same message. The desk still verifies the live visit/turn.
  async function visit(kind, visitMoment, available) {
    const moment = row()
    const target = moment?.[kind]
    if (!target || moment.withdrawn || visiting === frame || !available()) return
    current.paused = true
    const original = frame
    // Keep pending lookups out of saved moments. Resuming a story while
    // a lookup finishes must leave its new frame free to retry.
    visiting = original
    const stillHere = () => frame === original && row() === moment && !moment.withdrawn && available()
    let opened
    try {
      opened = await visitMoment(target, stillHere)
    } catch {
      opened = false
    } finally {
      if (visiting === original) visiting = null
    }
    if (!opened && stillHere()) {
      moment.withdrawn = true
      refresh()
    }
  }

  return {
    get current() {
      return current
    },
    get row() {
      return row()
    },
    get saved() {
      return saved
    },
    presented,
    start,
    advance,
    seek,
    end,
    reconcile,
    reviewChanged,
    visit,
    discard() {
      current = null
    },
    remember() {
      if (current?.story) saved = current
    },
    forget() {
      saved = null
    },
    pause() {
      if (current) current.paused = true
    },
    toggle() {
      if (!current) return
      current.paused = !current.paused
      refresh()
    },
    tick(dt) {
      if (!current || current.paused || !motion()) return
      current.age += dt
      if ((current.delay -= dt) <= 0) advance()
    },
    chapter(rows) {
      if (!current?.inside) return
      current.rows = rows
      seek(0)
    },
    offer(story, simulation) {
      return !!(
        saved ||
        (story?.moments.length &&
          (story.invited || (simulation && story.moments.some((r) => !presented.has(r.id)))))
      )
    },
  }
}

// Re-render just the card. A withdrawn action falls back to the final
// enabled control so the user's focus stays in the standup.
export function renderStandup(box, tour, details) {
  const previousFocus = box.contains(document.activeElement) && document.activeElement.dataset.act
  box.innerHTML = standupMarkup(tour, details)
  if (previousFocus) {
    const buttons = [...box.querySelectorAll('button:enabled')]
    const focus = buttons.find((b) => b.dataset.act === previousFocus) ?? buttons.at(-1)
    focus?.focus({ preventScroll: true })
  }
}
