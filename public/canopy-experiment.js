// The two cases are deliberately finite. No external calendars, callbacks,
// instructions or settings enter the rehearsal. Times are minutes after midnight.
const nap = Object.freeze({ guest: 'Marmalade', start: 540, end: 600 })
const queue = ['Maya', 'Theo']

function calendar() {
  return { bookings: [{ ...nap }], offers: [] }
}

function book(day, start, trial) {
  const gap = trial ? 0 : 5
  const end = 630
  if (day.bookings.some((slot) => start < slot.end + gap && end + gap > slot.start)) return
  day.bookings.push({ guest: 'Maya', start, end })
}

function cancel(day, guest, trial) {
  const index = day.bookings.findIndex((slot) => slot.guest === guest)
  if (index >= 0) day.bookings.splice(index, 1)
  // The proposed automation reacts to each notice. The current manual
  // process checks whether the seat actually became vacant.
  if (trial || index >= 0) day.offers.push(queue[0])
}

function simulate(tag, trial) {
  const day = calendar()
  const snapshots = []
  function record() {
    snapshots.push(structuredClone(day))
  }
  if (tag === '1.4') {
    for (const start of [599, 600]) {
      book(day, start, trial)
      record()
    }
  } else {
    for (let notice = 0; notice < 2; notice++) {
      cancel(day, 'Marmalade', trial)
      record()
    }
  }
  return snapshots
}

/** @param {string} tag */
export function runSample(tag) {
  if (tag !== '1.4' && tag !== '1.3') throw new RangeError('Unknown Canopy sample')
  return { tag, baseline: simulate(tag, false), trial: simulate(tag, true) }
}

// Review the observed state after each input against the agreed conditions.
// This never calls the rule under test or trusts a verdict from the builder.
const stillNapping = ({ bookings, offers }) => {
  const slot = bookings[0]
  return slot?.guest === 'Marmalade' && slot.start === 540 && slot.end === 600 && !offers.length
}
const napOnly = (day) => stillNapping(day) && day.bookings.length === 1
const offeredOnce = ({ bookings, offers }) =>
  bookings.length === 0 && offers.length === 1 && offers[0] === 'Maya'

function reviewBookings(baseline, trial) {
  const [early, onTime] = trial
  const next = onTime.bookings[1]
  const accepted =
    baseline.every(napOnly) &&
    napOnly(early) &&
    stillNapping(onTime) &&
    onTime.bookings.length === 2 &&
    next?.guest === 'Maya' &&
    next.start === 600 &&
    next.end === 630
  const extra = onTime.bookings.length - baseline[1].bookings.length
  return {
    accepted,
    evidence: accepted
      ? `The sample gained ${extra} booking. At 9:59 the seat was still taken. At 10:00 Maya got it with no overlap.`
      : 'The two calendars failed the handoff check. Keep the five-minute gap.',
  }
}

function reviewOffers(baseline, trial) {
  const accepted = baseline.every(offeredOnce) && trial.every(offeredOnce)
  const counts = `After the repeat, I counted ${trial[1].offers.length} trial offers and ${baseline[1].offers.length} manual offer.`
  return {
    accepted,
    evidence: accepted
      ? 'Both rules made a single offer to Maya, even after the repeated cancellation.'
      : counts + ' Keep the manual check until each vacancy reaches the first person exactly once.',
  }
}

/** @param {string} tag @param {ReturnType<typeof runSample>} result */
export function reviewSample(tag, result) {
  const complete = (run) =>
    Array.isArray(run) &&
    run.length === 2 &&
    [run[0], run[1]].every((day) => Array.isArray(day?.bookings) && Array.isArray(day?.offers))
  if (result?.tag !== tag || !complete(result?.baseline) || !complete(result?.trial))
    return { accepted: false, evidence: 'I need two matching observations for each rule.' }
  if (tag === '1.4') return reviewBookings(result.baseline, result.trial)
  if (tag === '1.3') return reviewOffers(result.baseline, result.trial)
  return { accepted: false, evidence: 'Unknown sample. Keep the current rules.' }
}
