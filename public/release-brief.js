import { esc } from './studio-ui.js'
import { releaseInfo, releaseSources } from './release-info.js'
import { findingHint } from './contracts-finding.js'
import { retainedSince, findingPeriods } from './release-draft.js'
export { retainedSince }

export function findingLabel(item) {
  if (item.decision === 'keep') return 'Keeping current approach · '
  if (item.decision === 'defer') return 'Deferred · '
  return item.follow ? 'Follow-up · ' : ''
}

export function showFindingHint(element, item) {
  const hint = item && findingHint(item)
  element.hidden = !hint
  if (!hint) {
    if (element.firstChild) element.replaceChildren()
    return
  }
  const multiple = item.topics.length > 1
  const title = multiple
    ? item.topics.map((id) => findingHint({ topics: [id] }).label).join(' · ')
    : 'Unverified suggestion · ' + hint.label
  if (element.firstChild?.textContent === title) return
  const heading = document.createElement('strong')
  heading.textContent = title
  element.replaceChildren(heading, multiple ? 'Possible topics in the source.' : hint.question)
}

const date = (at) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export function releaseBrief(panel, { watch, ask, plan, fit, example = false }) {
  const root = panel.querySelector('[data-brief]')
  if (!root || !watch) return
  // Already loaded for #iris. Local project briefs never import the rehearsal.
  const rehearsal = example && import('./release-example.js')
  const source = example ? 'Canopy' : releaseSources[watch.config.source]
  const scopes = { ...findingPeriods }
  let period = 'new',
    index = 0
  const reply = root.querySelector('[data-brief-answer]')
  const question = root.querySelector('[data-brief-question]')
  const periodButtons = root.querySelector('[data-brief-period]')
  const next = root.querySelector('[data-brief-next]')
  const draftQuestion = root.querySelector('[data-brief-ask]')
  const more = root.querySelector('[data-brief-more]')
  const propose = root.querySelector('[data-brief-plan]')
  const preview = root.querySelector('[data-brief-proposal]')
  const hint = root.querySelector('[data-brief-hint]')
  const why = root.querySelector('[data-brief-why]')
  const evidence = root.querySelector('[data-brief-source]')
  const findings = example ? watch.items : watch.items.filter((row) => releaseInfo(watch.config.source, row))
  if (findings.some((row) => row.follow === true)) scopes.follow = 'Follow-ups'
  // Keep the reply and its choices together below the pinned office on phones.
  const reveal = () => root.querySelector('[data-brief-turn]')?.scrollIntoView({ block: 'nearest' })
  let item
  if (why) {
    why.ontoggle = () => {
      if (why.open) why.scrollIntoView({ block: 'nearest' })
    }
  }
  const fitButton = !example && typeof fit === 'function' ? document.createElement('button') : null
  if (fitButton) {
    fitButton.type = 'button'
    fitButton.className = 'secondary'
    fitButton.dataset.briefFit = ''
    fitButton.setAttribute('aria-haspopup', 'dialog')
    fitButton.textContent = 'Why this project?'
    fitButton.onclick = () => {
      if (fitButton.isConnected && watch.config.topics === true && item && findingHint(item))
        fit({ ...item, source: watch.config.source })
    }
  }
  function answer() {
    const items = retainedSince(findings, period)
    item = items[index]
    root.dataset.finding = item?.tag ?? ''
    for (const b of periodButtons.children)
      b.setAttribute('aria-pressed', String(b.dataset.period === period))
    next.hidden = items.length < 2
    next.textContent = index + 1 < items.length ? 'Next finding' : 'First finding'
    evidence.hidden = !item
    evidence.open = false
    reply.hidden = false
    preview.hidden = true
    preview.replaceChildren()
    if (more) more.hidden = true
    propose.hidden = !item || example || !plan
    showFindingHint(hint, watch.config?.topics === true && item)
    if (fitButton) {
      if (!hint.hidden) hint.after(fitButton)
      else fitButton.remove()
    }
    if (why) {
      const context = item?.why
      why.hidden = !context
      why.open = false
      why.innerHTML = context
        ? `<summary>Why this project?</summary>
          <p>${esc(context.observation)}</p>
          <p>${esc(context.experiment)}</p>
          <p>${esc(context.keep)}</p>`
        : ''
    }
    draftQuestion.hidden = !item
    draftQuestion.textContent = example ? 'How could we use it?' : 'Draft a question'
    const count = items.length > 1 ? index + 1 + ' of ' + items.length + ' · ' : ''
    if (!item) {
      reply.textContent =
        period === 'new' ? 'No unread findings in my notebook.' : 'I have no saved findings for that period.'
      evidence.replaceChildren()
      return
    }
    const release = example ? item : releaseInfo(watch.config.source, item)
    if (!release) return
    reply.textContent =
      count +
      findingLabel(item) +
      'I spotted ' +
      source +
      ' ' +
      item.tag +
      ' on ' +
      date(item.at) +
      '.' +
      (example ? ' ' + item.summary : '')
    evidence.innerHTML =
      `<summary>${example ? 'Example source' : watch.config.source === 'papers' ? 'arXiv source' : 'GitHub source'} · ${esc(date(item.published))}</summary>` +
      (example
        ? `<p>${esc(item.note)}</p>`
        : `<textarea rows="3" readonly aria-label="Source URL">${esc(release.url)}</textarea>`)
  }
  question.onclick = () => {
    question.hidden = true
    root.querySelector('[data-brief-results]').hidden = false
    answer()
    if (!example) periodButtons.querySelector('[aria-pressed=true]').focus({ preventScroll: true })
  }
  periodButtons.onclick = (event) => {
    const key = event.target.closest('button')?.dataset.period
    if (!Object.hasOwn(scopes, key)) return
    period = key
    index = 0
    answer()
  }
  next.onclick = () => {
    const size = retainedSince(findings, period).length
    index = index + 1 < size ? index + 1 : 0
    answer()
    if (example) reveal()
  }
  draftQuestion.onclick = () => {
    if (!item) return
    if (!example) return ask({ ...item, source: watch.config.source })
    if (why) why.hidden = true
    reply.textContent = item.idea
    draftQuestion.hidden = true
    if (more && item.followUp) {
      more.textContent = item.followUp.question
      more.hidden = false
    }
    propose.hidden = false
    evidence.open = true
    evidence.querySelector('summary').focus({ preventScroll: true })
    reveal()
  }
  if (more)
    more.onclick = () => {
      if (!example || more.hidden || !item?.followUp) return
      more.hidden = true
      evidence.open = false
      const prompt = document.createElement('strong')
      prompt.textContent = item.followUp.question
      reply.replaceChildren(prompt, item.followUp.answer)
      propose.focus({ preventScroll: true })
      reveal()
    }
  propose.onclick = async () => {
    if (!item) return
    if (!example) return plan?.({ ...item, source: watch.config.source })
    const selected = item
    const { showSampleProposal } = await rehearsal
    if (!root.isConnected || item !== selected || propose.hidden) return
    if (more) more.hidden = true
    propose.hidden = true
    reply.hidden = true
    evidence.open = false
    showSampleProposal(preview, item, reveal)
  }
  periodButtons.innerHTML = Object.entries(scopes)
    .map(([k, label]) => `<button data-period="${k}">${label}</button>`)
    .join('')
  if (example) question.click()
}

export function briefMarkup(example) {
  return `<div data-brief>
    <button class="secondary" data-brief-question>What did I miss?</button>
    <div hidden data-brief-results>
      <div data-brief-period role="group" aria-label="Show findings"></div>
      ${example ? '<div data-brief-turn>' : ''}
      <p aria-live="polite" data-brief-answer></p>
      <p data-brief-hint hidden></p>
      ${example ? '<details data-brief-why name="canopy-release"></details>' : ''}
      <section data-brief-proposal hidden tabindex="-1" aria-label="Sample proposal"></section>
      <details data-brief-source${example ? ' name="canopy-release"' : ''}></details>
      <small>${example ? 'Fictional sample. Nothing is sent or saved.' : 'Saved sightings only. A check can miss findings between visits.'}</small>
      <div class="iris-drafts">
        <button class="${example ? 'primary' : 'secondary'}" data-brief-ask></button>
        ${example ? '<button class="primary" data-brief-more hidden></button>' : ''}
        <button class="secondary" data-brief-plan hidden>${example ? 'Preview a proposal' : 'Draft a proposal'}</button>
      </div>
      <button class="secondary" data-brief-next></button>
      ${example ? '</div>' : ''}
    </div>
  </div>`
}
