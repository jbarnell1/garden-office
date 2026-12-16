// The owner is a board address. It never resolves to a worker or a host.
export const ownerSeat = 'owner'
export const ownerNote = (note) => note.to === ownerSeat || note.seat === ownerSeat
const numbered = (seat) => Number.isInteger(seat) && seat >= 1 && seat <= 50

export function isDecision(note) {
  return note.kind === 'request' && note.to === ownerSeat && numbered(note.seat) && !!note.id
}

// A reply is evidence for exactly one question. Equal timestamps are possible
// across two atomic writes, so don't rely on sort order to place the answer last.
export function openDecisions(notes) {
  const answers = new Map()
  const key = (row, seat, id) => [row.worktree || '', seat, id].join('/')
  for (const row of notes) {
    if (
      row.branchChanged ||
      row.kind !== 'reply' ||
      row.seat !== ownerSeat ||
      !numbered(row.to) ||
      !row.replyTo
    )
      continue
    const target = key(row, row.to, row.replyTo)
    answers.set(target, Math.max(answers.get(target) ?? 0, row.at))
  }
  return notes.filter(
    (row) => isDecision(row) && !row.branchChanged && !(answers.get(key(row, row.seat, row.id)) >= row.at),
  )
}

export function decisionCaption(note, person) {
  return {
    id: note.id,
    kind: 'decision',
    at: note.at,
    worktree: note.worktree,
    worktreeLabel: note.worktreeLabel,
    linked: !!note.linked,
    ticket: note.ticket,
    personId: person?.id,
    name: person?.name || 'Seat ' + note.seat,
    source: 'Desk note',
    label: note.linked ? 'Question for you · Open this checkout to reply' : 'Question for you',
    text: note.text,
  }
}

export function staleDecisions(tour, notes, board) {
  if (!tour?.rows.some((row) => row.kind === 'decision')) return false
  const open = openDecisions(notes)
  return tour.rows.some((row) => {
    if (row.kind !== 'decision') return false
    const note = open.find((item) => item.id === row.id && item.worktree === row.worktree)
    if (!note || note.text !== row.text || !!note.linked !== row.linked) return true
    const match = board.resolve(note)
    return !!match.superseded || (row.personId && row.personId !== match.person?.id)
  })
}

export function boardAddress(note, unit = 'Seat') {
  const name = (n) => (n === ownerSeat ? 'Owner' : unit + ' ' + n)
  return name(note.seat) + (note.to ? ' → ' + name(note.to) : '')
}
