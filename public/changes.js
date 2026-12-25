import { bindPullReview } from './pull.js'
import { request } from './api.js'
import { esc, icon } from './studio-ui.js'

const states = [
  ['staged', 'Staged only', '#669c83'],
  ['both', 'Staged with more edits', '#85a4b7'],
  ['unstaged', 'Unstaged only', '#d29770'],
  ['untracked', 'Untracked', '#c0abce'],
  ['conflicts', 'Unmerged', '#ba6856'],
]
const paths = (n) => n + (n === 1 ? ' path' : ' paths')

export function changeSummary({ counts, at, overlap }, other) {
  const rows = states.map(([key, title, colour]) => ({ count: counts[key], title, colour }))
  if (rows.some((r) => !Number.isSafeInteger(r.count) || r.count < 0)) throw Error('Unknown counts')
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  const shown = rows.filter((row) => row.count)
  const time = new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
  const compared = other && Number.isSafeInteger(overlap) && overlap >= 0
  return `<div class="change-paper">
    <div class="change-date">Git status · ${esc(time)}</div>
    <strong>${total ? paths(total) + ' changed' : 'No changes reported'}</strong>
    ${
      total
        ? `<div class="change-stripe" aria-hidden="true">${shown.map((r) => `<i style="flex:${r.count};background:${r.colour}"></i>`).join('')}</div>
      <dl>${shown.map((r) => `<div><dt><i style="background:${r.colour}"></i>${r.title}</dt><dd>${r.count}</dd></div>`).join('')}</dl>`
        : ''
    }
    </div>
    ${compared ? `<div class="change-match">${icon('git-branch', 17)}<span>${overlap ? `<b>${paths(overlap)} in common</b> with ${esc(other)}. Check the edits before merging.` : `No tracked changes in common with ${esc(other)}.`}</span></div>` : ''}`
}

// An added folder has a local status only. Pull requests stay with the project.
export function showChanges({ sheet, person, trees, demo, workers, practice, reviewFirst = false, local = false }) {
  const tree = person.worktree ?? null
  const name =
    !person.worktreeLabel || person.worktreeLabel === 'Current' ? 'Current worktree' : person.worktreeLabel
  const choices = trees.filter((t) => !t.missing && t.id !== tree)
  const label = (t) => {
    const team = workers.filter((p) => p.worktree === t.id && !p.parent).map((p) => p.name)
    return [t.label, ...team.slice(0, 2), team.length > 2 ? '+' + (team.length - 2) : '']
      .filter(Boolean)
      .join(' · ')
  }
  sheet(
    local ? 'Local changes' : 'Worktree changes',
    `<section id="changes">
    <p>${esc(name)} · ${demo ? 'Fictional example' : 'Entire checkout'}</p>
    <div class="change-switch" role="group" aria-label="Worktree view" ${local ? 'hidden' : ''}>
      <button aria-pressed="true" aria-controls="local-changes">${icon('git-branch', 16)} Local</button>
      <button aria-pressed="false" aria-controls="pull-review">${icon('git-pull-request', 16)} GitHub</button>
    </div>
    <div data-pull-watch hidden></div>
    <section id="local-changes">
    <div role="status">Checking Git…</div>
    ${
      choices.length
        ? `<label>Compare tracked paths
      <select>${choices.map((t) => `<option value="${esc(t.id)}">${esc(label(t))}</option>`).join('')}</select>
    </label>`
        : ''
    }
    <div class="change-tools"><button class="secondary" data-refresh>${icon('refresh-cw', 15)} Refresh</button>
      ${choices.length ? '<button class="primary" data-compare>Compare</button>' : ''}</div>
    <small>Includes everyone’s changes. No filenames or diffs are shown. Submodules are excluded.</small>
    </section>
    <section id="pull-review" hidden></section>
  </section>`,
  )
  const root = document.getElementById('changes')
  const active = () => root.isConnected && root.closest('dialog').open
  const changes = root.querySelector('#local-changes')
  const github = root.querySelector('#pull-review')
  const tabs = root.querySelectorAll('.change-switch button')
  const guide = practice?.mount(root, person)
  guide?.('local')
  const selectReview = bindPullReview(root, tree, demo, active, guide)
  let localOpened = !reviewFirst
  for (const tab of tabs) {
    tab.onclick = () => {
      for (const button of tabs) button.setAttribute('aria-pressed', String(tab === button))
      changes.hidden = tab !== tabs[0]
      github.hidden = !changes.hidden
      guide?.(github.hidden ? 'local' : 'github')
      if (github.hidden && !localOpened) {
        localOpened = true
        load()
      }
      selectReview()
    }
  }
  const status = changes.querySelector('[role=status]')
  const picker = root.querySelector('select')
  const compare = root.querySelector('[data-compare]')
  async function load(other) {
    const controls = changes.querySelectorAll('button,select')
    for (const el of controls) el.disabled = true
    status.textContent = 'Checking Git…'
    try {
      const res = await request('api/changes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Garden': 'changes' },
        body: JSON.stringify({ tree, compare: other?.id }),
      })
      if (!res.ok) throw Error()
      const data = await res.json()
      if (active()) status.innerHTML = changeSummary(data, other?.label)
    } catch {
      if (active())
        status.textContent = 'Couldn’t check changes. Verify the connected Git checkout and try again.'
    } finally {
      for (const el of controls) el.disabled = false
    }
  }
  root.querySelector('[data-refresh]').onclick = () => load()
  if (compare) {
    picker.onchange = () => root.querySelector('.change-match')?.remove()
    compare.onclick = () => load(choices.find((t) => t.id === picker.value))
  }
  if (reviewFirst) tabs[1].click()
  else load()
}
