import { workspaceLinks } from './workspace-links.js'
import { esc, icon } from './studio-ui.js'
import { conversationLimits, validName } from './contracts-conversation.js'

const when = (at) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shortName = (title = '') => title.slice(0, conversationLimits.name).trim()

export function folderConversations(catalog, provider, tree) {
  return [...catalog.rows, ...catalog.recent]
    .filter(
      (r) => r.provider === provider && r.tree === tree && !r.missing && !r.open && r.state !== 'closed',
    )
    .sort((a, b) => b.at - a.at)
}

export function bindReturn({
  form,
  catalog,
  call,
  active,
  signal,
  seat,
  resume,
  visit,
  folder,
  displayName,
  invalidate,
}) {
  const panel = form.querySelector('[data-return]')
  const controls = form.elements
  const fresh = form.querySelector('[data-fresh]')
  const manage = form.querySelector('[data-folders]')
  let generation = 0
  const selected = () => controls.tree.value || null
  function reset() {
    const rev = ++generation
    const current = () => active() && rev === generation
    const tree = selected()
    const provider = controls.provider.value
    const known = folderConversations(catalog, provider, tree)
    manage.hidden = fresh.hidden = false
    workspaceLinks(manage, catalog.workspaces, active, folder, tree)
    const canBrowse = provider === 'claude'
    panel.hidden = !known.length && !canBrowse
    panel.innerHTML = `<strong>Continue in this folder</strong>
      <input type="search" placeholder="Find a conversation" aria-label="Find a conversation" hidden>
      <div class="return-list"></div><small role="status"></small>
      ${canBrowse ? `<button type="button" data-browse>${icon('search', 15)} Browse Claude Code history</button>` : ''}`
    const list = panel.querySelector('.return-list')
    const search = panel.querySelector('input')
    const status = panel.querySelector('[role=status]')
    const browse = panel.querySelector('[data-browse]')
    let available = [],
      loading = false,
      failed = false
    function paint() {
      list.replaceChildren()
      search.hidden = known.length + available.length <= 3 && !search.value
      const needle = search.value.toLowerCase().trim()
      function add(title, detail, action) {
        if (!(title + ' ' + detail).toLowerCase().includes(needle)) return
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'chat-card'
        button.innerHTML = `<strong>${esc(title)}</strong><small>${esc(detail)}</small>${icon('chevron-right', 15)}`
        button.onclick = () => current() && action()
        list.append(button)
      }
      for (const r of known)
        add(
          displayName(r),
          [
            r.state
              ? 'Visit · ' + (r.state === 'waiting' ? 'Needs you' : r.state)
              : r.elsewhere
                ? 'In another office'
                : 'Resume',
            r.topic,
            r.savedDraft && 'Saved draft',
            when(r.at),
          ]
            .filter(Boolean)
            .join(' · '),
          () => {
            if (r.elsewhere) {
              status.textContent =
                'Return to the project running this conversation. Close it there before resuming here.'
              return
            }
            return r.state ? visit(r.id) : resume(r)
          },
        )
      for (const r of available)
        add(
          r.title || 'Untitled conversation',
          [r.readOnly ? 'May be open · Save link only' : 'Continue here · Claude Code', when(r.at)].join(
            ' · ',
          ),
          () => link(r),
        )
      list.hidden = !list.childElementCount
      status.textContent = loading
        ? 'Checking Claude Code on this computer…'
        : failed
          ? 'Could not check Claude Code.'
          : list.childElementCount
            ? ''
            : needle
              ? 'No matches.'
              : browse?.dataset.checked
                ? 'No saved conversations found here.'
                : ''
    }
    function link(row) {
      if (loading) return
      invalidate()
      fresh.hidden = manage.hidden = true
      panel.innerHTML = `<b>${esc(row.title || 'Claude Code')}</b><small>${esc(when(row.at))}</small>
      <label>Desk name<input data-alias maxlength="${conversationLimits.name}"></label>
      <label>Role or task · optional<input data-topic maxlength="${conversationLimits.topic}" placeholder="e.g. API review"></label>
      <small>Save a private link in Recent. Claude Code keeps the transcript. ${row.readOnly ? 'This chat may still be open. Close it in Claude Code before resuming here.' : 'Resume only after closing the original chat.'}</small>
      <small role="status"></small>
      ${row.readOnly ? '' : '<button type="button" class="primary" data-continue>Save and review connection</button>'}
      <button type="button" class="secondary" data-link>Save to Recent</button>
      ${row.readOnly ? '<button type="button" data-refresh-list>Check again after closing</button>' : ''}
      <button type="button" data-back-list>Back to conversations</button>`
      const alias = panel.querySelector('[data-alias]')
      alias.value = validName(shortName(row.title))
        ? shortName(row.title)
        : controls.nickname.value || controls.nickname.placeholder
      alias.select()
      panel.querySelector('[data-back-list]').onclick = reset
      const refresh = panel.querySelector('[data-refresh-list]')
      if (refresh)
        refresh.onclick = () => {
          if (current()) {
            reset()
            panel.querySelector('[data-browse]')?.click()
          }
        }
      const note = panel.querySelector('[role=status]')
      for (const b of panel.querySelectorAll('[data-link],[data-continue]'))
        b.onclick = async () => {
          const name = alias.value.trim()
          if (!validName(name)) {
            note.textContent =
              'Use a name starting with a letter or number. Spaces, periods, underscores and hyphens are welcome.'
            return
          }
          const topic = panel.querySelector('[data-topic]').value.trim()
          for (const btn of panel.querySelectorAll('button')) btn.disabled = true
          note.textContent = 'Verifying this link…'
          try {
            const result = await call(
              { action: 'rememberClaude', id: row.id, name, seat, topic, tree },
              signal,
            )
            const updated = await call({ action: 'catalog' }, signal)
            if (!current()) return
            const saved = updated.recent.find((r) => r.id === result.id)
            if (!saved) throw Error('Check Recent for your saved link.')
            if (b.hasAttribute('data-continue')) return resume(saved)
            catalog.recent = updated.recent
            reset()
          } catch (error) {
            if (!current()) return
            note.textContent = error.message
            panel.querySelector('[data-back-list]').disabled = false
          }
        }
    }
    search.oninput = paint
    search.onkeydown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        list.querySelector('button')?.focus()
      }
    }
    paint()
    // A local desk list costs no provider lookup. Only an explicit request
    // may read external session metadata, for the folder shown at that time.
    if (browse)
      browse.onclick = async () => {
        if (!current() || loading) return
        loading = browse.disabled = true
        failed = false
        available = []
        paint()
        try {
          const { rows } = await call({ action: 'claudeHistory', tree }, signal)
          if (!Array.isArray(rows)) throw Error()
          available = rows
        } catch {
          failed = true
        }
        if (!current()) return
        loading = browse.disabled = false
        browse.dataset.checked = 'true'
        browse.textContent = 'Refresh Claude Code history'
        paint()
      }
  }
  reset()
  return reset
}
