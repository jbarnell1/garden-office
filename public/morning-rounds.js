import { briefVoice } from './brief-voice.js'
import { officeLabel, officeReading, intakeReason } from './campus.js'
import { esc } from './studio-ui.js'

// Reuse the campus snapshot and its freshness rules. No remote message,
// filename or conversation identifier needs to leave its office.
export function roundOrder(local, rows, result, now = Date.now()) {
  const reading = officeReading(rows, result, now)
  const cards = [...local]
  for (const row of rows) {
    const info = reading.counts.get(row.key)
    if (row.active || !info?.waiting) continue
    cards.push({
      rank: info.approvals ? 0 : info.questions ? 1 : 3,
      office: officeLabel(row),
      key: row.key,
      title: intakeReason(info),
      text: info.waiting === 1 ? 'One desk is waiting.' : info.waiting + ' desks are waiting.',
      action: 'Visit office',
    })
  }
  return { cards: cards.sort((a, b) => a.rank - b.rank), partial: !!(reading.missing || reading.partial) }
}

async function survey(desktop, local) {
  if (!desktop) return { cards: local, partial: false }
  try {
    const rows = await desktop.campus()
    return roundOrder(local, rows, rows.length > 1 ? await desktop.checkOffices() : [])
  } catch {
    return { cards: local, partial: true }
  }
}

export async function morningRounds(ctx, local, visit) {
  const { page, active, story, present, desktop, project, beforeSwitch, open } = ctx
  page('<p>Checking the desks…</p>')
  const live = () => active() && marker.isConnected
  const marker = story.firstElementChild
  const { cards, partial } = await survey(desktop, local)
  if (!live()) return
  const coverage = partial
    ? 'Some offices could not be checked.'
    : desktop
      ? 'Visited offices'
      : 'This project'
  function show(i, reading = false) {
    const card = cards[i]
    if (!card)
      return page(
        `<h3>${i ? 'That’s the round.' : 'No updates here yet.'}</h3>
       <small>${coverage}</small><button class="primary" data-return>Back to Maya</button>`,
        { return: open },
      )
    page(
      `<small>${i + 1} of ${cards.length} · ${esc(card.office ?? project)}</small>
       <h3>${esc(card.title)}</h3><p>${esc(card.text)}</p>
       <small>${coverage}${card.key ? ' · Confirm the request in that office.' : ''}</small>
       <button data-visit class="primary">${esc(card.action)}</button>
       <button data-next class="secondary">${i + 1 < cards.length ? 'Next update' : 'Finish round'}</button>
       ${i ? '<button data-previous class="secondary">Previous update</button>' : ''}
       <small role="status"></small>`,
      {
        next: () => show(i + 1),
        previous: () => show(i - 1),
        visit: () => (card.key ? other(card) : visit(card)),
      },
    )
    const next =
      i + 1 < cards.length
        ? () => {
            if (active()) show(i + 1, true)
          }
        : undefined
    briefVoice(story, card.title + '. ' + card.text, next, reading)
    if (card.row) present(card.row, open)
  }
  async function other(card) {
    const button = story.querySelector('[data-visit]')
    if (button.disabled) return
    button.disabled = true
    const here = () => active() && button.isConnected
    try {
      await beforeSwitch()
      if (!here()) return
      const next = await survey(desktop, [])
      if (!here()) return
      if (next.cards.some((c) => c.key === card.key && c.office === card.office && c.rank === card.rank)) {
        if (await desktop.visitProject(card.key)) return
        if (here()) button.disabled = false
      } else if (here()) {
        story.querySelector('[role=status]').textContent = 'That request changed. Start a fresh round.'
      }
    } catch {
      if (here())
        story.querySelector('[role=status]').textContent = 'Couldn’t verify the office. Try a fresh round.'
    }
  }
  show(0)
}
