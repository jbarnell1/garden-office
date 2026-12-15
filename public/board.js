// A board address belongs to a checkout, independently of the desk used to
// draw a worker. A match is evidence for an illustration, never authentication.
export const seatKey = (row, seat = row.seat) => (row.worktree || '') + '/' + seat

export function boardSeats(sessions, events = []) {
  const people = new Map(sessions.map((p) => [p.id, p]))
  const claims = new Map()
  const current = new Map()
  function record(row, id, at) {
    const previous = current.get(id)
    if (row.seat) {
      const key = seatKey(row)
      if (previous?.key !== key || previous.until !== undefined) {
        if (previous) previous.until ??= at
        const claim = { key, since: at }
        if (!claims.has(key)) claims.set(key, new Map())
        claims.get(key).set(id, claim)
        current.set(id, claim)
      }
    }
    if (row.type === 'end' && current.has(id)) current.get(id).until ??= at
  }
  // A profile trail contains only twelve events. Prefer the full ordered
  // history to catch changes in seat even when the profile trail rolled over.
  for (const event of events) {
    if (!event.agent) record(event, event.session, event.at)
  }
  for (const p of sessions) {
    if (p.parent || current.has(p.id)) continue
    record(p, p.id, p.history?.[0]?.at ?? p.at)
    if (p.type === 'end' && current.has(p.id)) current.get(p.id).until = p.at
  }

  function resolve(note, seat = note.seat) {
    if (note.branchChanged) return { superseded: true }
    const holders = claims.get(seatKey(note, seat))
    if (!holders) return {}
    const matches = []
    for (const [id, { since, until }] of holders) {
      if (since > note.at) return { superseded: true }
      if (until < note.at) continue
      // Include former occupants in the ambiguity check if they shared
      // this seat at the time of the note.
      matches.push(people.get(id))
    }
    if (matches.length !== 1) return {}
    const [person] = matches
    if (
      !person ||
      person.parent ||
      person.seat !== seat ||
      person.type === 'end' ||
      person.worktree !== note.worktree
    )
      return {}
    const last = person.history?.at(-1)
    if (last?.branchChanged || (last?.ticket && note.ticket && last.ticket !== note.ticket))
      return { superseded: true }
    return { person }
  }

  function address(p, desk) {
    // Keep unnumbered desk notes as a board convenience only. They cannot
    // identify a speaker or displace an explicit seat on this checkout.
    if (!p.seat) return claims.has(seatKey(p, desk)) ? undefined : desk
    const match = resolve({ worktree: p.worktree, seat: p.seat, at: Infinity })
    return match.person?.id === p.id ? p.seat : undefined
  }
  return { resolve, address }
}

export function seatNotes(updates, { worktree, seat }) {
  return updates.filter(
    (note) => note.worktree === worktree && !note.branchChanged && (note.seat === seat || note.to === seat),
  )
}

export function officeSeats(office) {
  return boardSeats(office.floors.flatMap((floor) => floor.people.filter(Boolean)))
}
