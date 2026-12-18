import { intakeTopic } from './contracts-conversation.js'
import { isReception } from './contracts-intake.js'
import { returningDesks } from './intake-prompt.js'
import { esc, secondary, validPortrait } from './studio-ui.js'

export function receptionActions(portrait, practice, tools, expanded) {
  return `<div class="office-tools reception">
  <button class="secondary" data-act="askMaya">${validPortrait(portrait) ? '<img src="' + portrait + '" alt="">' : ''}Talk to Maya</button>
  ${secondary('conversations', 'Conversations', 'messages-square')}
  ${practice ? secondary('practiceChat', 'Practice chat', 'sprout') : ''}
  </div>
  <details data-office-tools ${expanded ? 'open' : ''}><summary>Office tools</summary>
  <div class="office-tools">${tools.join('')}</div></details>`
}

// Never identify a conversation by its character, or move a draft between
// providers on a label match. A live conversation takes priority over history.
export function receptionChoices(catalog, goal) {
  const primary = (row) => isReception(row) && row.tree === null && !row.workspace
  const live = catalog.rows.filter((r) => primary(r) && r.state !== 'closed')
  const saved = catalog.recent.filter((r) => primary(r) && !r.open && !r.missing)
  const desks = live.length ? live : saved
  const matches = goal
    ? returningDesks(goal, catalog, intakeTopic).filter((r) => r.topic !== intakeTopic)
    : []
  return { desks, matches }
}

export function receptionDesk({ modal, sheet, catalog, launch, describe, visit, available }) {
  let generation = 0
  return async function askMaya({ draft, goal, backToDraft, here = () => !modal.open } = {}) {
    const id = ++generation
    const active = () => id === generation && available() && here()
    if (!active()) return
    const data = await catalog().catch(() => null)
    if (!active()) return
    const fresh = { suggestedTopic: intakeTopic, suggestedName: 'Maya', draft, backToDraft }
    const { desks, matches } = data ? receptionChoices(data, goal) : { desks: [], matches: [] }
    const choices = [...desks, ...matches]
    async function choose(row) {
      if (!active()) return
      if (row?.elsewhere)
        return picker('That conversation is open in another project. Close it there before resuming.')
      if (!row?.state)
        return launch(row && !isReception(row) ? { card: row, draft, backToDraft } : { ...fresh, card: row })
      const ok = await visit(row, draft, active, isReception(row)).catch(() => false)
      if (!ok && active()) picker('That desk changed, is busy or already has a draft. Nothing was sent.')
    }
    function picker(problem) {
      sheet(
        'Choose a conversation',
        `<section class="chat-setup reception-options">
      ${problem ? '<p role="status">' + esc(problem) + '</p>' : ''}
      ${choices.map((r, i) => '<button class="secondary" data-reception="' + i + '">' + (r.state ? 'Visit ' : 'Resume ') + esc(describe(r)) + '</button>').join('')}
      <button class="primary" data-fresh>New conversation with Maya</button>
      ${backToDraft ? '<button class="secondary" data-return>Back to draft</button>' : ''}
      </section>`,
      )
      const root = modal.querySelector('.reception-options')
      here = () => root.isConnected && modal.open
      root
        .querySelectorAll('[data-reception]')
        .forEach((button, i) => (button.onclick = () => choose(choices[i])))
      root.querySelector('[data-fresh]').onclick = () => choose()
      if (backToDraft) root.querySelector('[data-return]').onclick = backToDraft
      root.querySelector('button').focus()
    }
    if (!data || (!desks.length && data.historyUnavailable))
      return picker('Conversation history is unavailable. You can still start a new chat.')
    if (desks.length > 1 || matches.length) return picker()
    return choose(desks[0])
  }
}
