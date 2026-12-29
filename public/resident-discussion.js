import { catchUpDraft, findingPeriods } from './release-draft.js'
import { isOpaque } from './contracts-identity.js'
import { esc } from './studio-ui.js'
import { releaseSources } from './release-info.js'

// A saved name, seat, task or model is never enough to navigate. A live
// conversation additionally has to identify itself as the saved thread.
export function discussionTarget(id, catalog) {
  if (!isOpaque(id) || catalog.historyUnavailable) return
  const matches = catalog.recent.filter((row) => row.id === id)
  if (matches.length !== 1 || matches[0].missing) return
  const [card] = matches
  if (!card.open) return { card }
  const live = catalog.rows.find((row) => row.id === card.open)
  if (
    !live ||
    live.state === 'closed' ||
    live.character !== id ||
    live.provider !== card.provider ||
    live.tree !== card.tree
  )
    return
  return { card, live }
}

function catchUpChoices(watch, target) {
  if (!target || (target.live && target.live.state !== 'idle')) return ''
  const options = [...Object.keys(findingPeriods), 'follow'].flatMap((period) => {
    const draft = catchUpDraft(watch, period)
    return draft ? [`<option value="${period}">${esc(draft.coverage)}</option>`] : []
  })
  return options.length
    ? `<label>Bring a catch-up draft
    <select data-discuss-period><option value="">No draft</option>${options.join('')}</select></label>
    <small data-discuss-hint hidden>Review the sources in the composer. Nothing is sent until you send it.</small>`
    : ''
}

export function discussionSheet({ modal, sheet, available, read, updated, chats, watchId }) {
  sheet(
    'Iris · Conversation',
    '<div class="chat-setup" id="iris-discussion"><small role="status">Checking Recent…</small></div>',
  )
  const root = modal.querySelector('#iris-discussion')
  const here = () => root.isConnected && modal.open && available()
  const failed = () => {
    if (here()) root.removeAttribute('aria-busy')
    if (here())
      root.innerHTML =
        '<p role="alert">Could not verify this conversation. Reopen Iris’s desk to check again.</p>'
  }
  async function current() {
    const [result, catalog] = await Promise.all([read({ action: 'status' }), chats.catalog()])
    if (result.status !== 'ok' || result.watch?.id !== watchId) throw Error()
    return { watch: result.watch, catalog }
  }
  async function show(message = '') {
    const { watch, catalog } = await current()
    if (!here()) return
    const link = watch.discussion
    const target = discussionTarget(link, catalog)
    const details = target && chats.details(target.live ?? target.card)
    const choices = catalog.recent.filter((r) => discussionTarget(r.id, catalog))
    const source = releaseSources[watch.config.source]
    const note = catalog.historyUnavailable
      ? 'Recent is unavailable.'
      : 'This shortcut stays with the watch. It never sends findings or starts a model on its own.'
    root.innerHTML =
      `<small role="status">${esc(message)}</small>` +
      (link
        ? (target
            ? `<div class="chat-location"><div><b>${esc(details.title)}</b><br><small>${esc(details.subtitle)}</small></div></div>
          ${catchUpChoices(watch, target)}
          <button class="primary" data-discuss-open>${target.live ? 'Visit conversation' : 'Review and resume'}</button>`
            : '<p>The saved conversation or its folder is unavailable. Restore it or remove this shortcut.</p>') +
          '<button class="secondary" data-discuss-clear>Unlink conversation</button><small>Unlinking keeps Recent and provider history intact.</small>'
        : `<p>Keep a conversation here for your ${esc(source)} watch.</p>
          ${
            choices.length
              ? `<label>Saved conversation<select data-discuss-choice>
            <option value="">Choose from Recent</option>
            ${choices.map((r, i) => `<option value="${i}">${esc(chats.describe(r))}</option>`).join('')}
          </select></label>
          <small data-discuss-detail></small>
          <button class="primary" data-discuss-link disabled>Link to Iris</button>`
              : ''
          }
          <button class="${choices.length ? 'secondary' : 'primary'}" data-discuss-new>New conversation</button>
          <small>To link a new conversation, leave “Keep this desk after a restart” checked, send your first message and return here.</small>`) +
      `<small>${esc(note)}</small>`
    const field = (name) => root.querySelector(`[data-discuss-${name}]`)
    const select = field('choice')
    const period = field('period')
    if (period)
      period.onchange = () => {
        field('hint').hidden = !period.value
      }
    function run(task) {
      if (!here() || root.hasAttribute('aria-busy')) return
      root.setAttribute('aria-busy', 'true')
      for (const control of root.querySelectorAll('button,select')) control.disabled = true
      task().catch(failed)
    }
    async function change(discussion) {
      const result = await read({ action: 'discussion', id: watch.id, version: watch.version, discussion })
      if (!here()) return
      if (result.status !== 'ok') return show('The watch changed. Review your selection again.')
      updated(result.watch)
      return show(discussion ? 'Linked to Iris.' : 'Conversation unlinked.')
    }
    if (select) {
      select.onchange = () => {
        const row = choices[select.value]
        field('detail').textContent = row ? chats.describe(row) : ''
        field('link').disabled = !row
      }
      field('link').onclick = () => {
        const row = choices[select.value]
        if (row) run(() => change(row.id))
      }
    }
    if (link) field('clear').onclick = () => run(() => change(null))
    else
      field('new').onclick = () =>
        run(async () => {
          await current()
          if (here()) return chats.launch({ suggestedTopic: 'Iris · ' + source })
        })
    if (target)
      field('open').onclick = () =>
        run(async () => {
          const latest = await current()
          if (!here()) return
          const match = discussionTarget(latest.watch.discussion, latest.catalog)
          if (latest.watch.discussion !== link || !match || match.live?.id !== target.live?.id)
            return show('The conversation changed. Check the current desk before continuing.')
          const draft = period?.value && catchUpDraft(latest.watch, period.value)
          if (
            period?.value &&
            (!draft ||
              latest.watch.version !== watch.version ||
              draft.coverage !== period.selectedOptions[0]?.textContent)
          )
            return show('The findings changed. Choose the catch-up period again.')
          if (match.live) {
            const opened = await chats.visit(match.live, draft?.text, here)
            if (!opened && here())
              return show(
                'Your draft or current work needs attention. Visit without a catch-up to keep it intact.',
              )
            return
          }
          return chats.launch({ card: match.card, draft: draft?.text })
        })
    root.removeAttribute('aria-busy')
    root.querySelector('button:enabled, select')?.focus()
  }
  return show().catch(failed)
}
