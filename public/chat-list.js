import { activity } from './core.js'
import { chatKey } from './codex-link.js'
import { esc, icon, validPortrait } from './studio-ui.js'
import { timeText } from './profile.js'
import { request } from './api.js'

function timestamp(at) {
  return new Date(at).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function renderRow({ thread: t, spot, number }, demo, now) {
  const name = t.label || spot?.p.name || 'Chat ' + number
  const key = esc(chatKey(t))
  const portrait = validPortrait(spot?.portrait)
    ? `<img width="36" height="36" class="portrait" alt="" src="${spot.portrait}">`
    : ''
  const action = (t.label ? 'Edit local label for ' : 'Label and save ') + name
  const badge = `<button class="chat-heart${t.label ? ' saved' : ''}" data-label-chat="${key}" aria-label="${esc(action)}" title="${esc(action)}">${portrait}${icon('heart', 16)}</button>`
  const time = timestamp(t.at)
  const place = [t.worktreeLabel || 'Current', spot?.p.ticket, spot && 'Desk ' + spot.seat]
    .filter(Boolean)
    .join(' · ')
  const needs = spot?.p.type === 'waiting'
  const state = spot && Object.hasOwn(activity, spot.p.type) ? activity[spot.p.type] : ''
  const latest = [spot && t.label && spot.p.name, state, timeText(spot?.p.at ?? t.at, now)]
    .filter(Boolean)
    .join(' · ')
  return `<article>
    ${badge}
    <div><b>${esc(name)}</b> · ${esc(t.model || 'Codex')}
      <small>${esc(place)}</small>
      <small class="${needs ? 'chat-needs' : ''}" title="Chat updated ${esc(time)}">${esc(latest)}</small>
    </div>
    ${spot ? `<button data-visit="${esc(t.session)}" aria-label="Visit ${esc(spot.p.name)}">Visit</button>` : ''}
    ${demo ? '' : `<button data-chat="${key}" aria-label="Return to ${esc(name)} in Codex">Return ${icon('chevron-right', 13)}</button>`}
  </article>`
}

export function chatGroups(threads, find, demo, now) {
  const saved = [],
    seated = [],
    recent = []
  threads.forEach((thread, i) => {
    const spot = find(thread)
    const group = thread.label ? saved : spot ? seated : recent
    group.push({ thread, spot, number: i + 1 })
  })
  const rows = (entries) => entries.map((entry) => renderRow(entry, demo, now)).join('')
  function group(title, entries, count) {
    if (!entries.length) return ''
    const more = entries.slice(count)
    return `<div class="chat-group"><h3>${title}</h3>${rows(entries.slice(0, count))}
    ${more.length ? `<details><summary>${title === 'Recent chats' ? 'Earlier chats' : 'More ' + title.toLowerCase()} · ${more.length}</summary>${rows(more)}</details>` : ''}</div>`
  }
  if (!threads.length) return ''
  return `<div class="chat-find">${icon('search', 16)}
    <input type="search" autocomplete="off" spellcheck="false" maxlength="100" aria-label="Find a Codex chat by label, worker, model, ticket or worktree" placeholder="Find a chat, worker or ticket">
    <span aria-live="polite"></span>
  </div>
  <p class="chat-empty" hidden>No matches. Try a local label or worktree.</p>
  <div class="codex-threads">${group('Saved chats', saved, 3)}${group('At a desk', seated, 4)}${group('Recent chats', recent, saved.length || seated.length ? 2 : 4)}</div>`
}

export function editChatLabel({ thread, sheet, back, saved, demo }) {
  const clear = !thread
  sheet(
    clear ? 'Clear all chat labels?' : 'Label this chat',
    `<form class="codex-list">
  ${
    clear
      ? '<p>This removes every label in this project, including older chats. Your conversations stay in Codex.</p>'
      : `<p>${esc([thread.worktreeLabel, thread.model || 'Codex', timestamp(thread.at)].filter(Boolean).join(' · '))}</p><label>Local label<input name="nickname" required maxlength="32" autocomplete="off" type="text" value="${esc(thread.label ?? '')}" placeholder="e.g. Window lighting"></label>
    <p>${demo ? 'Try a fictional label. Reloading the demo clears it.' : 'Save this label on this device. It stays in Garden Office and leaves the Codex title unchanged.'}</p>`
  }
  <p hidden role="alert"></p>
  <div class="chat-actions">
  <button type="button" class="secondary" data-back>Cancel</button>
  ${thread?.label ? '<button type="button" data-remove>Remove label</button>' : ''}
  <button class="primary">${clear ? 'Clear labels' : 'Save'}</button></div>
  </form>`,
  )
  const form = document.querySelector('form.codex-list')
  const field = form.elements.nickname
  const cancel = form.querySelector('[data-back]')
  const remove = form.querySelector('[data-remove]')
  cancel.onclick = back
  if (remove) remove.onclick = () => save({ key: chatKey(thread), label: '' })
  form.onsubmit = (event) => {
    event.preventDefault()
    const label = field?.value.trim()
    if (!clear && !label) return field.focus()
    save(clear ? { clear: true } : { key: chatKey(thread), label })
  }
  ;(field ?? cancel).focus()
  async function save(data) {
    const dialog = form.closest('dialog')
    for (const el of form.elements) el.disabled = true
    try {
      const res = await request('api/chat-label', {
        method: 'POST',
        headers: { 'X-Garden': 'chat-label', 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) throw Error()
      const view = await res.json()
      if (dialog.open && form.isConnected) saved(view)
    } catch {
      for (const el of form.elements) el.disabled = false
      const alert = form.querySelector('[role=alert]')
      alert.hidden = false
      alert.textContent = 'Couldn’t save. Check the label or refresh the chat list.'
    }
  }
}
