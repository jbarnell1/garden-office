import { request } from './api.js'
import { esc, icon } from './studio-ui.js'

// Only ask Git for candidate folders after the user opens this picker.
// The activity feed and saved preferences never need those folder names.
export function worktreeMarkup({ git, trees, tickets, unsupportedGit }) {
  const notice = unsupportedGit
    ? '<p>Linked worktrees require Git 2.36 or later. You can still observe this folder and disconnect previous selections.</p>'
    : ''
  if (!git && !tickets && !trees.some((t) => !t.current && t.selected))
    return notice || '<p>This project has no linked Git worktrees. You can still observe local sessions.</p>'
  const siblings = trees.filter((t) => !t.current)
  const choice = (t) => `<label class="tree-option">
    <input type="checkbox" value="${esc(t.id)}" name="tree" ${t.selected ? 'checked' : ''}>
    <span><strong>${esc(t.folder || t.label)}</strong>
      <small>${t.missing ? 'Unavailable · Uncheck to remove' : esc(t.label)}</small></span>
    </label>`
  return `${notice}<form id="tree-settings">
    <p>Each session gets its own character. Choose which linked worktrees can share this office. Their desk notes and activity will be visible here.</p>
    <div class="tree-list">${siblings.map(choice).join('') || '<small>Only this checkout is available.</small>'}</div>
    <label class="tree-option ticket-option">
      <input type="checkbox" name="tickets" ${tickets ? 'checked' : ''}>
      <span><strong>Show ticket keys</strong>
      <small>Look for a key like GARDEN-12 on the current branch of each selected checkout. No tracker access.</small></span>
    </label>
    <small>Hook setup is separate for each checkout. Removing a connection leaves its local history and hooks in place.</small>
    <div role="status"></div><button class="primary" type="submit">${icon('check', 16)} Save connections</button>
  </form>`
}

export async function worktreePicker({ api, sheet, save, back }) {
  sheet('Project worktrees', '<section id="tree-picker"><p>Looking for linked checkouts…</p></section>')
  const root = document.getElementById('tree-picker')
  const active = () => root.isConnected && root.closest('dialog').open
  try {
    const state = await api('worktrees')
    if (!active()) return
    root.innerHTML = worktreeMarkup(state) + '<button class="secondary" data-back>Back to host setup</button>'
    root.querySelector('[data-back]').onclick = back
    const form = root.querySelector('form')
    if (!form) return
    form.onsubmit = async (e) => {
      e.preventDefault()
      const status = form.querySelector('[role=status]')
      const data = new FormData(form)
      const ids = data.getAll('tree')
      if (ids.length > 49) {
        status.textContent = 'Choose up to 49 linked worktrees.'
        return
      }
      form.querySelector('button').disabled = true
      try {
        const response = await request('api/worktrees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Garden': 'worktrees' },
          body: JSON.stringify({ ids, tickets: data.has('tickets') }),
        })
        if (!response.ok) throw Error()
        const saved = await response.json()
        await save(saved)
        if (active()) back()
      } catch {
        status.textContent = 'Could not save. Reopen the picker to check for changes.'
        form.querySelector('button').disabled = false
      }
    }
  } catch {
    if (active()) root.textContent = 'Could not load worktrees. Check your local connection.'
  }
}
