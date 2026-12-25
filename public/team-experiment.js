import {
  experimentBrief,
  experimentLimits as limits,
  experimentProblem,
  figures,
  passRule,
  validFigures,
} from './contracts-experiment.js'
import { briefProblem } from './contracts-team.js'
import { esc } from './studio-ui.js'

const plural = (n, word) => n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's')
const short = (head) => esc(head.slice(0, 12))

export const trialFolders = ({ git, trees }) => (git ? trees.filter((t) => !t.current && !t.missing) : [])

export const experimentEntry = (trials) => `<details><summary>Verified experiment · optional</summary>
      <label class="chat-save"><input name="experiment" type="checkbox" ${trials.length ? '' : 'disabled'}>Agree what success means first</label>
      <small>${
        trials.length
          ? 'The team works in a separate worktree. You measure both versions afterwards, and the office applies the rule you approved.'
          : 'Connect a linked worktree on its own branch in Worktrees to compare a trial with the current version.'
      }</small>
    </details>`

export const experimentForm = (trials) => `<fieldset class="tp-terms">
    <legend>What would make this worth keeping?</legend>
    <label>Trial folder<select name="trial">${trials
      .map((t) => `<option value="${esc(t.id)}">${esc(t.label)}</option>`)
      .join('')}</select></label>
    <label>What will you measure?<input name="measure" maxlength="${limits.measure}" required placeholder="Seconds to load the calendar"></label>
    <div class="tp-budget">
      <label>Better when<select name="better"><option value="lower">Lower</option><option value="higher">Higher</option></select></label>
      <label>By at least<input name="gain" type="number" step="1" min="1" max="${limits.gain}" value="1" required></label>
      <label>Matched cases<input name="cases" type="number" step="1" min="1" max="${limits.cases}" value="10" required></label>
    </div>
    <label>Stop early if<input name="stop" maxlength="${limits.stop}" required placeholder="The trial needs a new dependency"></label>
    <small>Everyone works in the trial folder. The current folder stays as the baseline.</small>
  </fieldset>`

const issues = {
  tree: 'Choose a linked worktree for the trial.',
  reviewer: 'An experiment needs an independent reviewer. Choose at least two people.',
  measure: 'Name one measure on a single line.',
  gain: 'Enter a whole number for the smallest improvement worth keeping.',
  cases: 'Choose 1 to ' + limits.cases.toLocaleString('en-US') + ' matched cases.',
  stop: 'Say on a single line when the team should stop early.',
}

// One trial folder for everyone replaces the per-desk folder choice.
export function experimentChoice(form) {
  const { trial } = form.elements
  const selects = [...form.querySelectorAll('.tp-person [name=tree]')]
  const place = () => {
    for (const select of selects) {
      select.value = trial.value
      select.closest('label').hidden = true
      select.closest('fieldset').oninput()
    }
  }
  trial.onchange = place
  place()
  return {
    read({ context, members }) {
      const { measure, better, gain, cases, stop } = form.elements
      const terms = {
        tree: trial.value,
        measure: measure.value.trim(),
        better: better.value,
        gain: gain.valueAsNumber,
        cases: cases.valueAsNumber,
        stop: stop.value.trim(),
      }
      const problem = experimentProblem(terms, members)
      if (problem) return { issue: issues[problem] || 'Review the experiment terms.' }
      if (/^Planning only\./.test(context))
        return { issue: 'The shared context says planning only. Go back and edit it before running a trial.' }
      const agreed = experimentBrief(terms, { baseline: '0'.repeat(64), branch: 'b'.repeat(160) })
      if (briefProblem('Trial', [context, agreed].filter(Boolean).join('\n\n')))
        return { issue: 'Shorten the shared context to leave room for the experiment terms.' }
      return { terms }
    },
  }
}

export const agreement = (
  terms,
) => `<div class="tp-limits" data-agreement><strong>Agreed before the work starts</strong>
    <p>${esc(passRule(terms))}</p>
    <small>Stop early if: ${esc(terms.stop)}</small>
    <small>Baseline ${short(terms.baseline)} · Trial on ${esc(terms.branch)}</small></div>`

const notes = {
  baseline:
    'The current folder has moved to another commit or has local changes. Put it back at the baseline, then check again.',
  dirty: 'The trial folder has uncommitted changes. They were not part of the review.',
  moved: 'The trial folder is on a different branch.',
  unreviewed:
    'The trial folder doesn’t hold the commit the reviewer was asked to check. Put that commit back and check again, or plan another experiment to review this one.',
  changed:
    'A folder changed while you were measuring. Check both versions again and measure what is there now.',
  unavailable: 'The two versions could not be compared. Check both folders and their history.',
}
const unfinished = {
  open: 'Nothing is decided yet. When the lead has replied, stop the team to check the result.',
  unverified:
    'Unverified. The work or its independent review did not finish, so there is nothing to compare.',
}
const outcomes = {
  adopt: 'Verified · Worth adopting',
  keep: 'Verified · Keep the current design',
}
export const recoveredExperiment = (outcome) =>
  outcome === 'unverified'
    ? 'The experiment was not verified before the office closed. Agent replies don’t count as a result.'
    : (outcome === 'adopt'
        ? 'The experiment ended with a verified improvement.'
        : 'The experiment ended with a verified decision to keep the current design.') +
      ' Its figures weren’t saved.'

const table = ({
  measure,
  cases,
  result,
}) => `<table><thead><tr><td></td><th scope="col">Baseline</th><th scope="col">Trial</th></tr></thead>
    <tbody><tr><th scope="row">Passes</th><td>${result.before}/${cases}</td><td>${result.after}/${cases}</td></tr>
    <tr><th scope="row">${esc(measure)}</th><td>${result.beforeValue.toLocaleString('en-US')}</td><td>${result.afterValue.toLocaleString('en-US')}</td></tr></tbody></table>`

const changeLine = ({ commits, files }) => `${plural(commits, 'commit')} · ${plural(files, 'file')} changed`

// A retelling of what was already checked. It starts nothing and stays here.
export const experimentStory = (trial) => [
  { title: 'What we agreed', body: `<p>${esc(passRule(trial))}</p>` },
  {
    title: 'What changed',
    body: `<p>${esc(changeLine(trial.check))} on ${esc(trial.branch)}. An independent reviewer was asked to check this exact commit, and replied.</p><small>${short(trial.baseline)} → ${short(trial.check.head)}</small>`,
  },
  { title: 'What you measured', body: table(trial) },
  { title: outcomes[trial.decision], body: `<p>${esc(trial.reason)}</p>` },
]

const measureForm = ({
  measure,
  cases,
  check,
}) => `<p>${esc(changeLine(check))}. The reviewer was asked to check this commit, and replied.</p>
    <small>Trial ${short(check.head)}. Run the same ${plural(cases, 'case')} on both versions yourself, then enter what you saw.</small>
    <form autocomplete="off"><div class="tp-figures">${figures
      .map(
        ([key, label], i) =>
          `<label>${i < 2 ? label : esc(label + ' · ' + measure)}<input name="${key}" type="number" inputmode="numeric" step="1" min="0" max="${i < 2 ? cases : limits.value}" required></label>`,
      )
      .join('')}</div>
    <button class="primary" type="submit">Apply the agreed rule</button></form>`

export function experimentPanel({ root, active, call, update }) {
  let shown,
    trial,
    page = -1
  root.innerHTML =
    '<div class="tp-limits"><strong tabindex="-1"></strong><div data-trial-body></div><small role="status"></small></div>'
  const title = root.querySelector('strong')
  const body = root.querySelector('[data-trial-body]')
  const note = root.querySelector('[role=status]')
  function button(id, label, action, kind = 'primary') {
    const control = document.createElement('button')
    control.type = 'button'
    control.className = kind
    control.setAttribute('data-trial-' + id, '')
    control.textContent = label
    control.onclick = action
    body.append(control)
  }
  async function send(request) {
    if (!active() || root.getAttribute('aria-busy') === 'true') return
    root.setAttribute('aria-busy', 'true')
    for (const el of body.querySelectorAll('button,input')) el.disabled = true
    note.textContent = 'Reading both versions…'
    try {
      const result = await call(request)
      if (!active()) return
      shown = undefined
      update(result.team)
    } catch (error) {
      if (!active()) return
      for (const el of body.querySelectorAll('button,input')) el.disabled = false
      note.textContent = error.message
      return
    } finally {
      root.setAttribute('aria-busy', 'false')
    }
    title.focus({ preventScroll: true })
    root.scrollIntoView({ block: 'nearest' })
  }
  const check = (label, kind) => button('check', label, () => send({ action: 'inspect' }), kind)
  function story(next) {
    page = next
    const pages = experimentStory(trial)
    title.textContent = `${page + 1} of ${pages.length} · ${pages[page].title}`
    body.innerHTML = pages[page].body
    const last = page === pages.length - 1
    button('next', last ? 'Close replay' : 'Next', () => (last ? draw() : story(page + 1)))
    title.focus({ preventScroll: true })
  }
  function draw() {
    const replayed = page >= 0
    page = -1
    note.textContent = ''
    body.innerHTML = ''
    if (trial.state === 'verified') {
      title.textContent = outcomes[trial.decision]
      body.innerHTML = `<p>${esc(trial.reason)}</p>${table(trial)}
        <small>${trial.decision === 'adopt' ? 'Nothing has been merged. Review the branch and bring it in when you’re ready.' : 'The trial branch is still there. Nothing was removed.'}</small>`
      button('replay', 'Replay the experiment', () => story(0), 'secondary')
      if (replayed) title.focus({ preventScroll: true })
      return
    }
    title.textContent = 'Verified experiment'
    if (trial.state !== 'ready') {
      body.innerHTML = `<p>${esc(unfinished[trial.state])}</p><small>${esc(passRule(trial))}</small>`
    } else if (trial.check) {
      body.innerHTML = measureForm(trial)
      const form = body.querySelector('form')
      form.onsubmit = (event) => {
        event.preventDefault()
        const result = Object.fromEntries(figures.map(([key]) => [key, form.elements[key].valueAsNumber]))
        if (!validFigures(result, trial)) {
          note.textContent = 'Enter whole numbers for both versions.'
          return
        }
        send({ action: 'measure', check: trial.check.id, result })
      }
      check('Check again', 'secondary')
    } else {
      body.innerHTML = trial.issue
        ? `<p>Unverified. ${esc(notes[trial.issue] ?? notes.unavailable)}</p>`
        : '<p>The team has finished. Check that the reviewed commit is still what’s in the trial folder.</p>'
      check(trial.issue ? 'Check again' : 'Check both versions')
    }
  }
  return {
    // Team updates arrive every couple of seconds. Redraw only on a change so
    // typed figures and focus stay put.
    render(team) {
      const next = JSON.stringify(team.experiment)
      if (next === shown) return
      shown = next
      trial = team.experiment
      draw()
    },
  }
}
