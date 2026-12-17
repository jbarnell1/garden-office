import { esc } from './studio-ui.js'
import { releaseInfo, releaseSources } from './release-info.js'

// Always use the time Iris first saw a tag. The publication could be older
// than the assignment. A short retention window is not a full release log.
export function retainedSince(items, period, now = Date.now()) {
  if (period === 'new') return items.filter((item) => item.unread)
  const first = new Date(now)
  first.setHours(0, 0, 0, 0)
  first.setDate(first.getDate() - (period === 'week' ? 6 : (first.getDay() + 6) % 7))
  return items.filter((item) => item.at >= first.getTime() && item.at <= now)
}

const date = (at) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export function releaseBrief(panel, { watch, ask, example = false }) {
  const root = panel.querySelector('[data-brief]')
  if (!root || !watch) return
  const source = example ? 'Canopy' : releaseSources[watch.config.source]
  const scopes = { new: 'Unread', monday: 'Since Monday', week: 'Last 7 days' }
  let period = 'new',
    index = 0
  const reply = root.querySelector('[data-brief-answer]')
  const question = root.querySelector('[data-brief-question]')
  const periodButtons = root.querySelector('[data-brief-period]')
  const next = root.querySelector('[data-brief-next]')
  const follow = root.querySelector('[data-brief-ask]')
  const evidence = root.querySelector('[data-brief-source]')
  let item
  function answer() {
    const items = retainedSince(watch.items, period)
    item = items[index]
    for (const b of periodButtons.children)
      b.setAttribute('aria-pressed', String(b.dataset.period === period))
    next.hidden = items.length < 2
    next.textContent = index + 1 < items.length ? 'Next finding' : 'First finding'
    evidence.hidden = !item
    evidence.open = false
    follow.hidden = !item
    follow.textContent = example ? 'How could we use it?' : 'Draft a question'
    const count = items.length > 1 ? index + 1 + ' of ' + items.length + ' · ' : ''
    if (!item) {
      reply.textContent =
        period === 'new' ? 'No unread releases in my notebook.' : 'I have no saved findings for that period.'
      evidence.replaceChildren()
      return
    }
    const release = example ? item : releaseInfo(watch.config.source, item)
    if (!release) return
    reply.textContent =
      count +
      'I spotted ' +
      source +
      ' ' +
      item.tag +
      ' on ' +
      date(item.at) +
      '.' +
      (example ? ' ' + item.summary : '')
    evidence.innerHTML =
      `<summary>${example ? 'Example source' : 'GitHub source'} · ${esc(date(item.published))}</summary>` +
      (example
        ? `<p>${esc(item.note)}</p>`
        : `<textarea rows="3" readonly aria-label="Release URL">${esc(release.url)}</textarea>`)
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
    const size = retainedSince(watch.items, period).length
    index = index + 1 < size ? index + 1 : 0
    answer()
  }
  follow.onclick = () => {
    if (!item) return
    if (!example) return ask({ ...item, source: watch.config.source })
    reply.textContent = item.idea
    follow.hidden = true
    evidence.open = true
    evidence.querySelector('summary').focus({ preventScroll: true })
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
      <p aria-live="polite" data-brief-answer></p>
      <details data-brief-source></details>
      <small>${example ? 'Fictional releases and scripted replies. Nothing is sent or saved.' : 'Saved sightings only. A check can miss releases between visits.'}</small>
      <button class="${example ? 'primary' : 'secondary'}" data-brief-ask></button>
      <button class="secondary" data-brief-next></button>
    </div>
  </div>`
}
