import { baseOffice } from './base-office.js'
import { dutyHint, projectDutyDesk } from './project-duty.js'
import { remoteMovement } from './worktree-overview.js'
import { boardPrompt } from './drive-client.js'
import { esc, secondary } from './studio-ui.js'

// Prefer an occupied planning desk, then the earliest invited worker.
// A floor title or seat alone never confers permission to send.
export function checkInChoices(office, owned) {
  const targets = []
  for (const [number, p] of office.occupied) {
    const session = owned(p.id)
    if (!session || p.parent || !['idle', 'working'].includes(session.type)) continue
    const floor = office.floors.find((f) => number > f.base && number <= f.base + f.people.length)
    targets.push({
      id: p.id,
      number,
      name: p.name,
      lead: floor?.plan.zones[number - floor.base - 1] === 'planning',
    })
  }
  return targets.sort((a, b) => Number(b.lead) - Number(a.lead) || a.number - b.number)
}

export function planningBoard(options, preview = false) {
  const { sheet, office, local, hosted, git, trees, controls, available, layout, team } = options
  const back = () => planningBoard(options)
  const suggest = () => baseOffice(options, back)
  if (preview) return suggest()
  const targets = available ? checkInChoices(office, controls.client.get) : []
  sheet(
    'Planning board',
    `<section id="planning-board" class="drive-sheet">
  ${available && team ? '<button class="primary" data-team>Team planner</button>' : ''}
  <button class="secondary" data-base>Who should take this?</button>
  ${options.atHQ ? '' : '<button class="secondary" data-command="hq">Headquarters · Maya</button>'}
  ${available && git ? '<button class="secondary" data-duty>Project review · Rowan</button>' : ''}
  ${git ? `<b>${hosted ? 'Example · ' : ''}Remote movement</b><div data-tracking role="status">Checking local tracking refs…</div><small>Counts reflect local Git data. A fetch timestamp applies to the checkout, not necessarily this branch.</small>` : ''}
  ${
    targets.length
      ? `<form><label>Ask for a check-in<select name="worker">${targets.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · Desk ${p.number}${p.lead ? ' · Planning' : ''}</option>`).join('')}</select></label>
  <small>${esc(boardPrompt)}</small><button class="primary">Review check-in</button></form>`
      : available
        ? '<small>Invite someone at an empty desk to request a check-in. Waiting agents need a response in their host first.</small>'
        : ''
  }
  ${local ? secondary('updates', 'Desk notes', 'messages-square') : ''}
  <button class="secondary" data-layout>${options.atHQ ? 'Project office layout' : local ? 'Plan the layout' : 'Explore the layout'}</button>
 </section>`,
  )
  const root = document.getElementById('planning-board')
  root.querySelector('[data-layout]').onclick = layout
  if (available && team) root.querySelector('[data-team]').onclick = team
  root.querySelector('[data-base]').onclick = suggest
  const duty = root.querySelector('[data-duty]')
  if (duty) {
    dutyHint(duty)
    duty.onclick = () => projectDutyDesk({ sheet, team, back })
  }
  const form = root.querySelector('form')
  if (form)
    form.onsubmit = (e) => {
      e.preventDefault()
      const id = form.elements.worker.value
      if (targets.some((t) => t.id === id) && controls.client.get(id)) controls.brief(id)
    }
  if (!git) return
  const panel = root.querySelector('[data-tracking]')
  const controller = new AbortController()
  const modal = root.closest('dialog')
  modal.addEventListener('close', () => controller.abort(), { once: true })
  remoteMovement(trees, controller.signal).then((rows) => {
    if (!panel.isConnected || !modal.open) return
    panel.innerHTML = rows.length
      ? rows.map((r) => `<p><strong>${esc(r.label)}</strong> · ${esc(r.caption)}</p>`).join('')
      : 'No verified tracking branch available.'
  })
}
