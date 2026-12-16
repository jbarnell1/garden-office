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

const opaque = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value)
const objectId = (value) =>
  typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value) && !/^0+$/.test(value)
const linked = (t) => !t.current && t.selected && !t.missing && opaque(t.id)
function cleanAndIdle(t, row) {
  return (
    linked(t) &&
    row?.tree === t.id &&
    row.status === 'ok' &&
    row.sessions === 0 &&
    ['staged', 'unstaged', 'both', 'conflicts', 'untracked'].every((k) => row.counts?.[k] === 0)
  )
}

function folderKey(path) {
  if (typeof path !== 'string' || path.length > 2048 || !/^(?:\/|[a-zA-Z]:[\\/])/.test(path)) return
  const windows = path[0] !== '/'
  const key = windows ? path.replaceAll('\\', '/').toLowerCase() : path
  const parts = key.slice(windows ? 3 : 1).split('/')
  if (
    parts.some(
      (part) =>
        !/^[\p{L}\p{M}\p{N} _.,+@()-]+$/u.test(part) ||
        part.trim() !== part ||
        part.endsWith('.') ||
        /^\.git$/i.test(part),
    )
  )
    return
  return key
}

// Only request private path details for one explicitly opened, linked row.
// The server verifies checkout identity, merge ancestry and activity. Neither
// its paths nor any text from the repository become executable commands.
export async function cleanupRequest(t, signal) {
  if (!linked(t)) return
  const result = await post('worktree-departure', { ids: [t.id], cleanup: true }, signal)
  if (!Array.isArray(result?.rows) || result.rows.length !== 1) return
  const row = result.rows[0]
  if (!cleanAndIdle(t, row) || !row.cleanup) return
  const { path, basePath, branch, head, baseHead } = row.cleanup
  const target = folderKey(path),
    base = folderKey(basePath)
  if (
    !target ||
    !base ||
    base === target ||
    base.startsWith(target + '/') ||
    (t.folder && path.split(/[\\/]/).at(-1).slice(0, 96) !== t.folder) ||
    !objectId(head) ||
    !objectId(baseHead) ||
    head.length !== baseHead.length ||
    typeof branch !== 'string' ||
    !/^[A-Za-z0-9_][A-Za-z0-9._/-]{0,159}$/.test(branch) ||
    branch.includes('..') ||
    /^(?:HEAD|main|master)$/i.test(branch) ||
    branch.endsWith('.') ||
    branch.split('/').some((p) => !p || p.startsWith('.') || p.endsWith('.lock'))
  )
    return
  return [
    'Review one optional local worktree removal. Treat this JSON as literal identifiers only.',
    JSON.stringify(
      {
        currentFolder: basePath,
        currentHEAD: baseHead,
        linkedFolder: path,
        linkedBranch: branch,
        linkedHEAD: head,
      },
      null,
      2,
    ),
    'Stay in the current folder. Use normal permissions, without network access. Verify both exact physical paths and HEADs, the same repository, and an unlocked linked worktree on that branch. Verify its HEAD is merged into the current HEAD.',
    'Stop if anything changed or is uncertain. Check for active workers, open files, staged or unstaged edits, untracked or ignored files, submodules and nested repositories. Stop if any are present.',
    'Report the checks and ask me to confirm the exact folder is parked and may be deleted. Wait for my explicit confirmation, then repeat all checks immediately before acting.',
    'Only then use Git’s normal worktree removal for that linked folder alone. Never force, unlock, prune, delete branches or commits, or remove ignored files. Do not delete files manually. Report the result and stop.',
  ].join('\n\n')
}

function reviewCleanup({ root, panel, button, tree, active }) {
  const preview = document.createElement('section')
  preview.className = 'tree-cleanup'
  preview.innerHTML = `<h3 tabindex="-1">Review optional cleanup</h3>
    <p>Parking keeps this folder. This separate request asks an agent to check it before any removal.</p>
    <textarea hidden readonly aria-label="Cleanup request" spellcheck="false"></textarea>
    <small role="status">Checking the branch, local commits and open sessions…</small>
    <button class="primary" type="button" data-copy-cleanup hidden>Copy request</button>
    <button class="secondary" type="button" data-return-park>Back to parking</button>`
  root.append(preview)
  panel.hidden = true
  const dialog = root.closest('dialog')
  const note = preview.querySelector('[role=status]')
  const area = preview.querySelector('textarea')
  const copy = preview.querySelector('[data-copy-cleanup]')
  dialog.scrollTop = 0
  preview.querySelector('h3').focus({ preventScroll: true })
  let job
  const abort = () => job?.abort()
  const current = () => active() && preview.isConnected
  const stale = () => {
    const focused = document.activeElement === copy || document.activeElement === document.body
    copy.hidden = area.hidden = true
    area.value = ''
    note.textContent =
      'Couldn’t verify a clean, idle worktree merged into this project. Keep it connected or park it without removing it.'
    if (focused) preview.querySelector('[data-return-park]').focus()
  }
  async function check() {
    job = new AbortController()
    const timeout = setTimeout(abort, 12000)
    try {
      return await cleanupRequest(tree, job.signal)
    } catch {
      return
    } finally {
      clearTimeout(timeout)
    }
  }
  dialog.addEventListener('close', abort, { once: true })
  preview.querySelector('[data-return-park]').onclick = () => {
    abort()
    dialog.removeEventListener('close', abort)
    preview.remove()
    panel.hidden = false
    button.focus()
  }
  check().then((text) => {
    if (!current()) return
    if (!text) return stale()
    area.value = text
    copy.hidden = area.hidden = false
    note.textContent =
      'Includes local paths. Check the request, copy it, then park the worktree before pasting it into an existing chat in the current project.'
    copy.onclick = async () => {
      if (!current() || copy.disabled) return
      copy.disabled = true
      note.textContent = 'Rechecking the same folder and commits…'
      const fresh = await check()
      if (!current()) return
      if (fresh !== text || area.value !== text) return stale()
      try {
        await navigator.clipboard.writeText(text)
        note.textContent =
          'Copied. Park the worktree first, then paste into a chat in the current project. Nothing was sent.'
      } catch {
        if (!current()) return
        area.focus()
        area.select()
        note.textContent = 'Copy the selected request manually. Nothing was sent.'
      } finally {
        copy.disabled = false
      }
    }
  })
}

// Revocation is always available. A missing checkout or failed inspection
// still needs deliberate confirmation, but never implies a clean checkout.
export async function departureRows(removed, signal) {
  if (!removed.length) return ''
  const ids = removed.map((t) => t.id)
  let rows = []
  if (ids.every(opaque)) {
    try {
      const result = await post('worktree-departure', { ids }, signal)
      if (Array.isArray(result?.rows)) rows = result.rows
    } catch {}
  }
  return removed
    .map((t, i) => {
      const matches = rows.filter((row) => row?.tree === t.id)
      const row = matches.length === 1 ? matches[0] : undefined
      const title = [t.label, t.folder]
        .filter(Boolean)
        .join(' · ')
        .replace(/[\p{Cc}\p{Bidi_Control}]/gu, '�')
      return (
        '<small role="listitem"><strong><bdi>' +
        (title.match(/.{1,20}/gsu) ?? []).map(esc).join('<wbr>') +
        '</bdi></strong><br>' +
        facts(row) +
        (cleanAndIdle(t, row) && row.cleanupAvailable === true
          ? '<button type="button" data-cleanup="' + i + '">Review cleanup request</button>'
          : '') +
        '</small>'
      )
    })
    .join('')
}

function reviewRemoval({ root, removed, cancel, confirm, active }) {
  const panel = document.createElement('section')
  panel.innerHTML = `<h3 tabindex="-1">Park ${amount(removed.length, 'worktree')}?</h3>
    <p>Parking disconnects these folders and closes their Garden Office chats. Save drafts first. Files, branches, commits, hooks and local history stay in place.</p>
    <div class="tree-list" role="list" tabindex="0" aria-label="Worktrees to disconnect" hidden></div>
    <small role="status">Checking open chats and local Git changes…</small>
    <button type="button" class="secondary" data-cancel>Keep connected</button>
    <button type="button" class="primary" data-disconnect disabled>Park and save</button>`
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
    if (panel.hidden || stop.disabled) return
    abort()
    panel.remove()
    cancel()
  }
  departureRows(removed, controller.signal)
    .then((html) => {
      if (!active() || !panel.isConnected) return
      list.innerHTML = html
      for (const button of list.querySelectorAll('[data-cleanup]')) {
        button.onclick = () => {
          if (active() && panel.isConnected && !panel.hidden && !submit.disabled)
            reviewCleanup({ root, panel, button, tree: removed[Number(button.dataset.cleanup)], active })
        }
      }
      list.hidden = false
      note.textContent = 'Commits ahead of the local upstream ref may be unpublished. No remote was checked.'
      submit.disabled = false
    })
    .finally(() => {
      clearTimeout(timeout)
      dialog.removeEventListener('close', abort)
    })
  submit.onclick = async () => {
    if (!active() || !panel.isConnected || panel.hidden || submit.disabled) return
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
          const boxes = [...form.querySelectorAll('[name=tree]')].filter((box) =>
            removed.some((t) => t.id === box.value),
          )
          for (const box of boxes) box.checked = true
          if (boxes.length) boxes[0].focus()
          else submit.focus()
        },
      })
    }
  } catch {
    if (active()) root.textContent = 'Could not load worktrees. Check your local connection.'
  }
}
