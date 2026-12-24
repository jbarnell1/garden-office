import { conversationLimits, validName, validSeat, validTopic } from './contracts-conversation.js'

// Rules for giving desks to conversations someone already had. Choosing one
// saves a private link. It never opens a provider, sends text or grants access.

/** @typedef {{id?:string, seat?:unknown, name?:string, state?:string, at?:number, open?:string, elsewhere?:boolean, missing?:boolean, topic?:string, tree?:string|null, provider?:string}} Placed */
/** @typedef {{rows?:Placed[], recent?:Placed[], historyUnavailable?:boolean}} Catalog */
/** @typedef {{key:string, provider:string, tree:string|null, id:string, title?:string, branch?:string, at?:number, readOnly?:boolean}} Found */

/** @param {Catalog | undefined} catalog */
const seatsIn = (catalog) =>
  [...(catalog?.rows ?? []).filter((r) => r.state !== 'closed'), ...(catalog?.recent ?? [])]
    .map((r) => r.seat)
    .filter(validSeat)

// A title can be longer than a task label. Cut at a word and drop anything
// that could hide or reorder text. An untitled chat falls back to its branch.
/** @param {string} [title] @param {string} [branch] */
export function taskLabel(title = '', branch = '') {
  const text = (title || branch).replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, ' ').replace(/\s+/g, ' ').trim()
  if (text.length <= conversationLimits.topic) return validTopic(text) ? text : ''
  const cut = text.slice(0, conversationLimits.topic - 1)
  const space = cut.lastIndexOf(' ')
  const label = (space > conversationLimits.topic / 2 ? cut.slice(0, space) : cut).replace(
    /[\uD800-\uDBFF]$/,
    '',
  )
  return label.trimEnd() + '…'
}

// Saved links and desks are both limited. A full list needs a person to
// forget something first. Never push out a link they chose to keep.
/** @param {Catalog | undefined} catalog @param {Map<number, unknown>} [occupied] */
export function deskRoom(catalog, occupied = new Map()) {
  if (!catalog || catalog.historyUnavailable) return 0
  const taken = new Set([...occupied.keys(), ...seatsIn(catalog)])
  let free = 0
  for (let n = 1; n <= conversationLimits.seats; n++) if (!taken.has(n)) free++
  return Math.max(0, Math.min(free, conversationLimits.recent - (catalog.recent?.length ?? 0)))
}

/** @param {Placed} a @param {Placed} b */
const newest = (a, b) => (b.at ?? 0) - (a.at ?? 0)

// A saved link keeps its desk while its conversation is closed. Whoever is
// really there comes first, and one desk shows only its latest person.
/** @param {Catalog | undefined} catalog @param {Map<number, unknown>} [occupied] @returns {Map<number, Placed>} */
export function awayDesks(catalog, occupied = new Map()) {
  const away = new Map()
  const live = new Set((catalog?.rows ?? []).filter((r) => r.state !== 'closed').map((r) => r.seat))
  for (const card of [...(catalog?.recent ?? [])].sort(newest)) {
    const { seat } = card
    if (card.open || !validSeat(seat) || occupied.has(Number(seat)) || live.has(seat) || away.has(seat)) continue
    away.set(seat, card)
  }
  return away
}

// People with a saved conversation whose own desk is taken by someone else.
/** @param {Catalog | undefined} catalog @param {Map<number, Placed>} away */
export function withoutDesk(catalog, away) {
  const shown = new Set([...away.values()].map((card) => card.id))
  return (catalog?.recent ?? []).filter((card) => !card.open && !shown.has(card.id)).sort(newest)
}

// One person, one free desk and one task label per chosen conversation. A
// single chat can ask for the desk it was invited to.
/** @param {{picks:Found[], catalog:Catalog, occupied?:Map<number,{name?:string}>, names:readonly string[], at?:number}} input */
export function seatChosen({ picks, catalog, occupied = new Map(), names, at }) {
  const seats = new Set([...occupied.keys(), ...seatsIn(catalog)])
  const people = new Set(
    [...occupied.values(), ...(catalog?.rows ?? []), ...(catalog?.recent ?? [])].map((p) => p?.name),
  )
  const result = []
  let seat = validSeat(at) && !occupied.has(Number(at)) ? Number(at) : 1
  if (at === seat) seats.delete(seat)
  for (const pick of picks.slice(0, deskRoom(catalog, occupied))) {
    while (seats.has(seat)) seat++
    seats.add(seat)
    let name
    for (let round = 1; !name; round++)
      for (let i = 0; i < names.length && !name; i++) {
        const base = names[(seat - 1 + i) % names.length]
        const next = round === 1 ? base : base + ' ' + round
        if (validName(next) && !people.has(next)) name = next
      }
    people.add(name)
    result.push({ pick, seat, name, topic: taskLabel(pick.title, pick.branch) })
  }
  return result
}
