import { conversationLimits, validName, validSeat, validTopic } from './contracts-conversation.js'

// Rules for giving desks to conversations someone already had. Choosing one
// saves a private link. It never opens a provider, sends text or grants access.

/** @typedef {{seat?:unknown, name?:string, state?:string}} Placed */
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

// One person, one free desk and one task label per chosen conversation.
/** @param {{picks:Found[], catalog:Catalog, occupied?:Map<number,{name?:string}>, names:readonly string[]}} input */
export function seatChosen({ picks, catalog, occupied = new Map(), names }) {
  const seats = new Set([...occupied.keys(), ...seatsIn(catalog)])
  const people = new Set(
    [...occupied.values(), ...(catalog?.rows ?? []), ...(catalog?.recent ?? [])].map((p) => p?.name),
  )
  const result = []
  let seat = 1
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
