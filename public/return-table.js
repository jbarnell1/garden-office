// Desk notes can describe a meeting only when both participants held
// their board addresses for the entire exchange. Keep the order stable
// so the speaker and listener exchange glances, never chairs.
export function reviewPair(first, last, owner) {
  if (
    first?.kind !== 'review' ||
    !['reply', 'deliver'].includes(last.kind) ||
    first.to !== last.seat ||
    last.to !== first.seat ||
    first.ticket !== last.ticket ||
    first.worktree !== last.worktree
  )
    return
  const members = [first.seat, last.seat].map((seat) => owner(first, seat).person?.id)
  if (
    members[0] === members[1] ||
    members.some((id, i) => !id || id !== owner(last, i ? last.seat : first.seat).person?.id)
  )
    return
  return { place: 'Review table', members, evidence: [first.id, last.id] }
}

export function resultTable(row) {
  if (row.personId) return { place: 'Planning table', members: [row.personId], evidence: [row.id] }
}

// Recheck the board on every feed change, including a seat reuse without
// a branch change. A retained note by itself cannot identify a new owner.
export function tableExpired(rows, notes, board) {
  return rows.some(({ table }) =>
    table?.evidence.some((id, index) => {
      const note = notes.find((item) => item.id === id)
      return !note || board.resolve(note).person?.id !== table.members[index]
    }),
  )
}

export function tableVisit(tour, locate) {
  const row = tour.rows[tour.index]
  if (!row.table || row.withdrawn || tour.speaker < 0) return
  const members = row.table.members.map(locate)
  if (members.some((spot) => !spot || spot.level !== tour.level || spot.p?.type === 'waiting')) return
  const indices = members.map((spot) => spot.index)
  if (new Set(indices).size !== indices.length || !indices.includes(tour.speaker)) return
  const speaker = members.find((spot) => spot.index === tour.speaker)
  return { place: row.table.place, indices, speaker: tour.speaker, name: speaker.p?.name }
}
