import { esc } from './studio-ui.js'
import { trialControls } from './research-trial.js'
import { validTrial } from './contracts-trial.js'

function decisionControls(decision) {
  const saved = decision === 'defer' || decision === 'keep'
  const label = saved
    ? 'Saved locally · ' + (decision === 'defer' ? 'Deferred' : 'Keep current approach')
    : 'Record a local decision'
  return `<details data-fit-decision>
    <summary>${label}</summary>
    ${
      saved
        ? `<small>Reopening clears this decision. Your read and follow-up settings stay the same.</small>
           <button type="button" class="secondary" data-fit-reopen>Reopen</button>`
        : `<small>Both choices mark this finding as read. Defer saves it for follow-up. Keeping the current approach clears the follow-up.</small>
           <div class="fit-choices">
             <button type="button" class="secondary" data-fit-defer>Defer</button>
             <button type="button" class="secondary" data-fit-keep>Keep current approach</button>
           </div>`
    }
  </details>
  <small role="status" data-fit-status></small>`
}

export function findingPanel({ modal, sheet, study, next, decide }) {
  const { label, sources, source, observation, question, test, stop, recurring } = study
  const first = sources[0]
  sheet(
    'Iris · Why this project?',
    `<section id="resident-fit" class="chat-setup" data-finding="${esc(first.tag)}">
    <small>${esc(source)} ${esc(first.tag)} · ${esc(label)}</small>
    <p data-fit-evidence>${esc(observation ?? 'I couldn’t match this topic to visible project activity. This is an idea to check.')}</p>
    <div data-fit-idea><strong>${esc(question)}</strong>
    <p>${esc(test)}</p>
    <p>${esc(stop)}</p></div>
    <details data-fit-sources>
      <summary>${recurring === 1 ? 'Check the source' : 'Topic found in ' + recurring + ' saved findings'}</summary>
      <p>Keyword matches can be misleading. Check the original source before drawing a conclusion.</p>
      <small>I compared this with connected worktrees and up to seven days of visible ${study.research ? 'provider' : esc(source)} signals. These can be incomplete.</small>
      ${sources
        .map(
          (
            r,
            i,
          ) => `<label>${i ? 'Related' : 'Selected'} · ${esc(r.tag)} · ${esc(new Date(r.published).toLocaleDateString())}
        <textarea rows="2" readonly spellcheck="false">${esc(r.url)}</textarea></label>`,
        )
        .join('')}
    </details>
    <small>Drafts include the suggested test and public sources. Your activity stays here.</small>
    <div class="fit-drafts">
      <button data-fit-question class="primary">Draft a question</button>
      <button data-fit-plan class="secondary">Draft a proposal</button>
    </div>
    <button data-fit-experiment class="secondary" aria-describedby="fit-scope">Plan an experiment</button>
    <small id="fit-scope">Review an editable team brief. Nothing runs.</small>
    ${decide && study.research ? trialControls(study.trial) : ''}
    ${decide ? decisionControls(study.decision) : ''}
  </section>`,
  )
  const root = modal.querySelector('#resident-fit')
  const active = () => modal.open && root.isConnected
  let saving = false
  const choices = root.querySelector('[data-fit-decision]')
  for (const [key, action] of [
    ['question', 'ask'],
    ['plan', 'plan'],
    ['experiment', 'experiment'],
  ]) {
    root.querySelector('[data-fit-' + key + ']').onclick = () => {
      if (!saving && active()) next(action, root)
    }
  }
  if (choices) {
    const status = root.querySelector('[data-fit-status]')
    choices.ontoggle = () => {
      if (choices.open && active()) choices.scrollIntoView({ block: 'nearest' })
    }
    async function save(change) {
      if (saving || !active()) return
      saving = true
      for (const action of root.querySelectorAll('button')) action.setAttribute('aria-disabled', 'true')
      try {
        await decide(change, root)
      } catch {
        if (active()) status.textContent = 'Couldn’t confirm the decision. Check Iris’s desk.'
      } finally {
        saving = false
        for (const action of root.querySelectorAll('button')) action.removeAttribute('aria-disabled')
        if (active() && status.textContent) status.scrollIntoView({ block: 'nearest' })
      }
    }
    choices.onclick = (event) => {
      const button = event.target.closest('button')
      const key = button && ['defer', 'keep', 'reopen'].find((id) => button.hasAttribute('data-fit-' + id))
      if (key) save({ action: 'decide', decision: key === 'reopen' ? null : key })
    }
    const form = root.querySelector('[data-fit-trial] form')
    if (form) {
      form.onsubmit = (event) => {
        event.preventDefault()
        const trial = Object.fromEntries(
          Array.from(form.querySelectorAll('input'), (i) => [i.name, i.valueAsNumber]),
        )
        if (validTrial(trial)) return save({ action: 'measure', trial })
        status.textContent = 'Check that passes do not exceed the number of cases.'
        status.scrollIntoView({ block: 'nearest' })
      }
      const clear = form.querySelector('[data-clear-trial]')
      if (clear) clear.onclick = () => save({ action: 'measure', trial: null })
    }
  }
  modal.scrollTop = 0
  root.querySelector('summary').focus({ preventScroll: true })
}
