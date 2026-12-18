import { workShape } from './work-shape.js'
import { historyNote, overlapNote } from './contracts-history.js'
import { esc, icon, validPortrait } from './studio-ui.js'
import { teamLimits } from './contracts-team.js'

const examples = [
  ['Small fix', 'Fix the typo on the planning button and test it.'],
  ['Second look', 'Check the new API and ask for an independent review.'],
  [
    'Parallel tasks',
    'In parallel, audit keyboard navigation, inspect the API and review the onboarding docs.',
  ],
]

function evidence(project) {
  if (!project) return 'History unavailable. Start with one owner and add help as needed.'
  const { summary, workflow, suggested } = project
  const lines = [`Room for ${suggested} ${suggested === 1 ? 'desk' : 'desks'} in the suggested layout.`]
  const context = historyNote(summary)
  if (context) lines.push(context)
  if (summary.overlap) lines.push(overlapNote(summary.overlap))
  const primary = summary.areas?.[0]
  if (primary)
    lines.push(
      `${primary.name} appeared in ${primary.commits} of ${summary.commits} commits, ${primary.solo} times on its own.`,
    )
  if (summary.pairing)
    lines.push(
      `${summary.pairing.areas.join(' and ')} changed together ${summary.pairing.commits} times. Keep related changes together.`,
    )
  if (workflow?.days)
    lines.push(`Activity across ${workflow.days} days peaked at ${workflow.peak} people working at once.`)
  if (!primary && !workflow?.days && !context) lines.push('There’s little local history to go on yet.')
  return lines.map(esc).join(' ')
}

function cast(goal, shape, portraits) {
  if (!goal) return '<small>Describe the work to see who could help.</small>'
  const { count, roles, reason } = shape
  const labels = [roles[0] || 'Project lead']
  if (count > 1) labels.push(...roles.slice(1, count - 1), 'Independent reviewer')
  return `<div class="bo-cast">${labels
    .map((label, i) => {
      const portrait = portraits[[3, 1, 4, 2][i]]
      return `<span>${validPortrait(portrait) ? `<img src="${portrait}" alt="">` : icon('sprout')}${i === 0 && count > 1 ? 'Lead · ' : ''}${esc(label)}</span>`
    })
    .join('')}</div><b>${count === 1 ? 'One conversation' : count + ' people'}</b>
  <small>${esc(reason)}</small>`
}

export function baseOffice({ sheet, plan, team, available, portraits }, back) {
  sheet(
    'Who should take this?',
    `<section id="base-office" class="drive-sheet">
    <small>${available ? 'Try a goal. It stays here until you choose to share it.' : 'Fictional project · Try a task. Nobody will start.'}</small>
    <div class="bo-samples">${examples.map(([name], i) => `<button type="button" aria-pressed="${!i}">${name}</button>`).join('')}</div>
    ${available ? `<label>Goal<textarea rows="3" maxlength="${teamLimits.brief}"></textarea></label>` : '<p data-example></p>'}
    <div class="bo-plan" role="status" aria-atomic="true"></div>
    ${available ? '<button class="primary" data-draft>Review plan</button>' : ''}
    <details><summary>Behind this office</summary>
    <small>One owner handles intake, design, implementation and docs. Bring in an independent reviewer for a second opinion.</small>
    <small data-history>Checking the project…</small></details>
    <button class="secondary" data-back>${icon('arrow-left')} Planning board</button>
  </section>`,
  )
  const root = document.getElementById('base-office')
  const modal = root.closest('dialog')
  const field = root.querySelector('textarea')
  const draft = root.querySelector('[data-draft]')
  const buttons = [...root.querySelectorAll('.bo-samples button')]
  const active = () => root.isConnected && modal.open
  let goal, lastShape
  function change(text) {
    goal = text.trim()
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(examples[i][1] === goal)))
    if (!field) root.querySelector('[data-example]').textContent = goal
    const shape = goal && workShape(goal)
    const key = JSON.stringify(shape)
    if (key !== lastShape) root.querySelector('.bo-plan').innerHTML = cast(goal, shape, portraits)
    lastShape = key
    if (draft) draft.disabled = !goal
  }
  for (const [i, button] of buttons.entries())
    button.onclick = () => {
      const text = examples[i][1]
      if (field) field.value = text
      change(text)
    }
  if (field) {
    field.oninput = () => change(field.value)
    draft.onclick = () => active() && goal && team.draft({ goal })
    change('')
  } else change(examples[0][1])
  root.querySelector('[data-back]').onclick = back
  const details = root.querySelector('details')
  details.ontoggle = () => {
    if (details.open && active()) details.scrollIntoView({ block: 'nearest' })
  }
  modal.scrollTop = 0
  buttons[0].focus({ preventScroll: true })
  plan()
    .catch(() => null)
    .then((result) => {
      if (active()) root.querySelector('[data-history]').innerHTML = evidence(result)
    })
}
