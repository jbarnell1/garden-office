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

export const removedTrees = (trees, ids) =>
  trees.filter((t) => !t.current && t.selected && !ids.includes(t.id))

const count = (n) => Number.isSafeInteger(n) && n >= 0
const amount = (n, item) => n + ' ' + item + (n === 1 ? '' : 's')
function facts(row) {
  const parts = [count(row?.sessions) ? amount(row.sessions, 'open chat') : 'Open chats unknown']
  const c = row?.counts
  if (row?.status !== 'ok' || !c || ![c.staged, c.unstaged, c.both, c.conflicts, c.untracked].every(count)) {
    parts.push('Local changes and commits unverified')
  } else {
    const tracked = c.staged + c.unstaged + c.both
    if (tracked) parts.push(amount(tracked, 'tracked change'))
    if (c.conflicts) parts.push(amount(c.conflicts, 'conflict'))
    if (c.untracked) parts.push(amount(c.untracked, 'untracked file'))
    if (!tracked && !c.conflicts && !c.untracked) parts.push('No changes reported')
    parts.push(count(row.ahead) ? amount(row.ahead, 'commit') + ' ahead' : 'Upstream comparison unavailable')
  }
  return parts.join(' · ')
}

async function post(route, body, signal) {
  const response = await request('api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Garden': route },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) throw Error()
  return response.json()
}

// Revocation is always available. A missing checkout or failed inspection
// still needs deliberate confirmation, but never implies a clean checkout.
export async function departureRows(removed, signal) {
  if (!removed.length) return ''
  const ids = removed.map((t) => t.id)
  let rows = []
  if (ids.every((id) => typeof id === 'string' && /^[0-9a-f]{24}$/.test(id))) {
    try {
      const result = await post('worktree-departure', { ids }, signal)
      if (Array.isArray(result?.rows)) rows = result.rows
    } catch {}
  }
  return removed
    .map((t) => {
      const matches = rows.filter((row) => row?.tree === t.id)
      const title = [t.label, t.folder]
        .filter(Boolean)
        .join(' · ')
        .replace(/[\p{Cc}\p{Bidi_Control}]/gu, '�')
      return (
        '<small role="listitem"><strong><bdi>' +
        (title.match(/.{1,20}/gsu) ?? []).map(esc).join('<wbr>') +
        '</bdi></strong><br>' +
        facts(matches.length === 1 ? matches[0] : null) +
        '</small>'
      )
    })
    .join('')
}

function reviewRemoval({ root, removed, cancel, confirm, active }) {
  const panel = document.createElement('section')
  panel.innerHTML = `<h3 tabindex="-1">Disconnect ${amount(removed.length, 'worktree')}?</h3>
    <p>Garden Office closes its chats in these folders. Save any drafts first. Disconnecting leaves files, commits, hooks and local history in place.</p>
    <div class="tree-list" role="list" tabindex="0" aria-label="Worktrees to disconnect" hidden></div>
    <small role="status">Checking open chats and local Git changes…</small>
    <button type="button" class="secondary" data-cancel>Cancel</button>
    <button type="button" class="primary" data-disconnect disabled>Disconnect and save</button>`
  root.append(panel)
  const dialog = root.closest('dialog')
  const stop = panel.querySelector('[data-cancel]')
  const submit = panel.querySelector('[data-disconnect]')
  const list = panel.querySelector('[role=list]')
  const note = panel.querySelector('[role=status]')
  dialog.scrollTop = 0
  panel.querySelector('h3').focus({ preventScroll: true })
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timeout = setTimeout(abort, 9000)
  dialog.addEventListener('close', abort, { once: true })
  stop.onclick = () => {
    if (stop.disabled) return
    abort()
    panel.remove()
    cancel()
  }
  departureRows(removed, controller.signal)
    .then((html) => {
      if (!active() || !panel.isConnected) return
      list.innerHTML = html
      list.hidden = false
      note.textContent = 'Commits ahead of the local upstream ref may be unpublished. No remote was checked.'
      submit.disabled = false
    })
    .finally(() => {
      clearTimeout(timeout)
      dialog.removeEventListener('close', abort)
    })
  submit.onclick = async () => {
    if (!active() || !panel.isConnected || submit.disabled) return
    stop.disabled = submit.disabled = true
    note.textContent = 'Saving connections…'
    await confirm(note)
    stop.disabled = false
  }
}

export async function worktreePicker({ api, sheet, save, back }) {
  sheet('Project worktrees', '<section id="tree-picker"><p>Looking for linked checkouts…</p></section>')
  const root = document.getElementById('tree-picker')
  const active = () => root.isConnected && root.closest('dialog').open
  try {
    const state = await api('worktrees')
    if (!active()) return
    root.innerHTML = worktreeMarkup(state) + '<button class="secondary" data-back>Back to host setup</button>'
    const previous = root.querySelector('[data-back]')
    previous.onclick = back
    const form = root.querySelector('form')
    if (!form) return
    const submit = form.querySelector('[type=submit]')
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (!active() || form.hidden || submit.disabled) return
      const status = form.querySelector('[role=status]')
      const data = new FormData(form)
      const ids = data.getAll('tree')
      if (ids.length > 49) {
        status.textContent = 'Choose up to 49 linked worktrees.'
        return
      }
      status.textContent = ''
      const selection = { ids, tickets: data.has('tickets') }
      async function persist(note) {
        try {
          const saved = await post('worktrees', selection)
          await save(saved)
          if (active()) back()
        } catch {
          note.textContent = 'Could not save. Reopen the picker to check for changes.'
        }
      }
      const removed = removedTrees(state.trees, ids)
      if (!removed.length) {
        submit.disabled = true
        await persist(status)
        submit.disabled = false
        return
      }
      form.hidden = previous.hidden = true
      reviewRemoval({
        root,
        removed,
        active,
        confirm: persist,
        cancel() {
          form.hidden = previous.hidden = false
          const first = [...form.querySelectorAll('[name=tree]')].find((box) => box.value === removed[0].id)
          if (first) first.focus()
          else submit.focus()
        },
      })
    }
  } catch {
    if (active()) root.textContent = 'Could not load worktrees. Check your local connection.'
  }
}
