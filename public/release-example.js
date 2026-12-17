// Only loaded by the public #iris route. No network or project access.
import { runSample, reviewSample } from './canopy-experiment.js'
import { esc } from './studio-ui.js'

export function exampleWatch(now = Date.now()) {
  const previous = new Date(now)
  previous.setDate(previous.getDate() - 2)
  const earlier = previous.getTime()
  return {
    items: [
      {
        tag: '1.4',
        published: now,
        at: now,
        unread: true,
        summary: 'Two people can now share the window seat at different times.',
        note: 'Canopy 1.4 · Bookings can touch but never overlap.',
        why: {
          observation: 'Our calendar leaves the window seat empty for five minutes between bookings.',
          experiment: 'Try a 10:00 handoff on a copy of today’s calendar.',
          keep: 'Keep the gap if people need time to pack up.',
        },
        idea: 'Marmalade naps until 10. Maya can book the seat at 10:00. A 9:59 start still overlaps.',
        followUp: {
          question: 'What if two people book at 10?',
          answer:
            'I’d try both at once. We should see one confirmation and one invitation to join the waiting list.',
        },
        proposal:
          'Compare the five-minute gap with no gap. Try Maya at 9:59 and 10:00. Only 10:00 should open up.',
        limit: 'Two starts per copy. Stop on any overlap.',
      },
      {
        tag: '1.3',
        published: earlier,
        at: earlier,
        unread: true,
        summary: 'Cancellations can now wake up a waiting list.',
        note: 'Canopy 1.3 · One cancellation opens one seat.',
        why: {
          observation: 'Maya checks the waiting list by hand when a seat opens up.',
          experiment: 'Cancel one sample booking twice and count the offers.',
          keep: 'Keep the manual check if anyone gets two offers or loses a turn.',
        },
        idea: 'Maya’s first in line. If a seat opens up, I’d send her a single offer, even if we hear about it twice.',
        followUp: {
          question: 'What if Maya passes?',
          answer:
            'I’d offer it to the next person in line. Even if Maya taps “Pass” twice, nobody should lose their turn.',
        },
        proposal:
          'Compare manual and automatic offers. Repeat the same cancellation. Only Maya should get a single offer.',
        limit: 'Two notices per copy. Stop on a duplicate.',
      },
    ],
  }
}

function measures({ tag, baseline, trial }) {
  const bookings = tag === '1.4'
  const labels = bookings ? ['9:59', '10:00'] : ['First', 'Repeat']
  const measure = (day) =>
    bookings
      ? day.bookings.some((slot) => slot.guest === 'Maya')
        ? 'Booked'
        : 'Blocked'
      : day.offers.length + (day.offers.length === 1 ? ' offer' : ' offers')
  return labels.map((label, i) => [label, measure(baseline[i]), measure(trial[i])])
}

function comparison(observations) {
  return `<table data-sample-measures aria-label="Observed calendar results">
    <thead><tr><th>${observations.tag === '1.4' ? 'Start' : 'Notice'}</th><th>Current</th><th>Trial</th></tr></thead>
    <tbody>${measures(observations)
      .map(
        ([label, before, after]) =>
          `<tr><th scope="row">${label}</th><td>${before}</td><td>${after}</td></tr>`,
      )
      .join('')}</tbody>
  </table>`
}

// Use only the fixed sample's measurements. The saved calendars stay in
// this page, just as the real checkout would stay at the original desk.
export function sampleNote(observations) {
  const rows = measures(observations).map(([label, before, after]) => `${label} · ${before} → ${after}`)
  const check = observations.tag === '1.4' ? 'Check for overlap.' : 'Check for duplicate offers.'
  return [
    `Canopy ${observations.tag} · Current → Trial`,
    ...rows,
    `${check} Read both copies once. No new bookings or offers.`,
  ].join('\n')
}

const clock = (minute) => Math.floor(minute / 60) + ':' + String(minute % 60).padStart(2, '0')

function inspection({ tag, trial, baseline }) {
  const day = trial[1]
  const bookings = tag === '1.4'
  const entries = bookings
    ? day.bookings.map(({ guest, start, end }) => [guest, clock(start) + '–' + clock(end)])
    : day.offers.map((guest, i) => [guest, i ? 'Repeat' : 'First notice'])
  const cards = entries.map(([guest, label]) => `<span>${esc(guest)}<small>${esc(label)}</small></span>`)
  const [nap, next] = day.bookings
  const message = bookings
    ? next && nap && next.start === nap.end && baseline[1].bookings.length === 1
      ? 'Maya can take the seat the minute Marmalade leaves. The old rule blocked her.'
      : 'The two calendars need a closer look.'
    : `I counted ${day.offers.length} trial offers for one seat. The current calendar sent ${baseline[1].offers.length}.`
  return `<div data-sample-copies>${cards.join('')}</div><p>${esc(message)}</p>`
}

// Each card replaces its controls. Changing findings discards the entire
// rehearsal, including any observations used by the replay.
export function showSampleProposal(preview, item, reveal) {
  function card(markup, actions) {
    preview.innerHTML = markup + '<div class="iris-drafts"></div>'
    preview.setAttribute('aria-label', preview.querySelector('strong').textContent)
    const controls = preview.querySelector('.iris-drafts')
    for (const [id, caption, action] of actions) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = controls.childElementCount ? 'secondary' : 'primary'
      button.setAttribute('data-sample-' + id, '')
      button.textContent = caption
      button.onclick = () => {
        if (preview.isConnected && !preview.hidden && preview.contains(button)) action()
      }
      controls.append(button)
    }
    preview.hidden = false
    preview.focus({ preventScroll: true })
    reveal()
  }

  function proposal() {
    card(
      `<strong>Sample proposal · Canopy ${esc(item.tag)}</strong>
        <p>${esc(item.proposal)}</p><small>${esc(item.limit)}</small>`,
      [
        ['run', 'Run sample', run],
        ['defer', 'Defer', defer],
      ],
    )
  }
  function defer() {
    card('<strong>Deferred</strong><p>No sample ran. You can revisit the plan here.</p>', [
      ['resume', 'Reopen proposal', proposal],
    ])
  }

  function run() {
    const observations = runSample(item.tag)
    const review = (passed) => verdict(observations, reviewSample(item.tag, observations), passed)
    const builder = () =>
      card(`<strong>Iris · Codex</strong><small>Two calendar copies</small>${comparison(observations)}`, [
        ['review', 'Review results', () => review(false)],
        ['pass', 'Pass the desk', pass],
      ])
    const pass = () =>
      card(
        `<strong>Iris · Codex → Claude Code</strong>
        <small>Imagine Codex has reached its limit. Only this note travels with Iris.</small>
        <p data-sample-note>${esc(sampleNote(observations))}</p>`,
        [
          ['confirm', 'Try handover', () => arrival(observations, () => review(true))],
          ['back', 'Back', builder],
        ],
      )
    builder()
  }

  function arrival(observations, next, replay = false) {
    card(
      `<strong data-sample-arrived>${replay ? '3 of 4 · ' : ''}Iris · Claude Code</strong>
        <small>Same desk · Fresh thread</small>${inspection(observations)}`,
      [[replay ? 'next' : 'review', replay ? 'See the verdict' : 'Review results', next]],
    )
  }

  function verdict(observations, review, passed, replaying = false) {
    const result = review.accepted ? 'accepted' : 'declined'
    const count = passed ? 4 : 3
    const heading =
      (replaying ? `${count} of ${count} · ` : '') +
      'Reviewer · ' +
      (review.accepted ? 'Accepted' : 'Declined')
    card(`<strong data-sample-verdict="${result}">${heading}</strong><p>${esc(review.evidence)}</p>`, [
      ['replay', 'Replay story', () => story(observations, review, passed, count)],
    ])
  }

  // No rerun or new decision. Replay only the path the visitor took.
  function story(observations, review, passed, count) {
    const finish = () => verdict(observations, review, passed, true)
    const experiment = () =>
      card(`<strong>2 of ${count} · Iris · Codex</strong>${comparison(observations)}`, [
        [
          'next',
          passed ? 'See the handover' : 'See the verdict',
          passed ? () => arrival(observations, finish, true) : finish,
        ],
      ])
    card(`<strong>1 of ${count} · Iris</strong><p>${esc(item.why.observation)}</p>`, [
      ['next', 'See the experiment', experiment],
    ])
  }
  proposal()
}
