/**
 * @typedef {{id:string,session:string,turn:string}} Turn
 * @typedef {Turn & {at:number,attention?:string,attentionId?:string,state:string,missing?:boolean}} Decision
 * @typedef {Turn & {hasReply?:boolean,state:string,missing?:boolean}} Reply
 */

/** @param {Decision} row */
export function decisionLabel(row) {
  if (row.missing || row.state !== 'waiting') return
  if (row.attention === 'approval') return 'Permission request'
  if (row.attention === 'question') return 'Question'
}

/** @param {Turn} a @param {Turn} b */
function sameTurn(a, b) {
  return !!a?.id && !!a.session && !!a.turn && a.id === b.id && a.session === b.session && a.turn === b.turn
}

// The public rotation marker distinguishes two same-millisecond requests.
// It does not grant permission to answer either native request.
/** @param {Decision} row @param {Decision|undefined} current */
export function sameDecision(row, current) {
  return (
    !!current &&
    sameTurn(row, current) &&
    !!decisionLabel(row) &&
    row.at === current.at &&
    !!row.attentionId &&
    row.attentionId === current.attentionId &&
    decisionLabel(row) === decisionLabel(current)
  )
}

/** @param {Turn} row @param {Reply|undefined} current */
export function sameReply(row, current) {
  return (
    !!current &&
    sameTurn(row, current) &&
    current.hasReply === true &&
    !current.missing &&
    current.state === 'idle'
  )
}
