import { workspaceLinks } from './workspace-links.js'
import { esc, icon } from './studio-ui.js'
import { conversationLimits, hosts, validName } from './contracts-conversation.js'

const when = (at) =>
  !at ? '' : new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shortName = (title = '') => title.slice(0, conversationLimits.name).trim()

export function folderConversations(catalog, provider, tree) {
  return [...catalog.rows, ...catalog.recent]
    .filter(
      (r) => r.provider === provider && r.tree === tree && !r.missing && !r.open && r.state !== 'closed',
    )
    .sort((a, b) => b.at - a.at)
}

export const otherWriterNote =
  'Return to the project running this conversation. Close it there before resuming here.'

// Only the existing catalog and the folders offered in the picker. Never
// look up provider history for a folder the user hasn't chosen to browse.
export function linkedConversations(catalog, provider, tree, folders = []) {
  return folders
    .filter((f) => f.id !== tree && !f.missing)
    .map((f) => ({ ...f, rows: folderConversations(catalog, provider, f.id) }))
    .filter((f) => f.rows.length)
}
export function bindReturn({
  folders,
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
    const linked = linkedConversations(catalog, provider, tree, folders)
    const currentLabel = folders?.find((f) => f.id === tree)?.label ?? ''
    manage.hidden = fresh.hidden = false
    workspaceLinks(manage, catalog.workspaces, active, folder, tree)
    const host = hosts[provider]
    const native = provider !== 'claude'
    const canBrowse = !!host && (!native || catalog.installed?.includes(provider))
    let confirmation
    panel.hidden = !known.length && !canBrowse && !linked.length
    panel.innerHTML = `<strong>${linked.length ? 'Continue a conversation' : 'Continue in this folder'}</strong>
      <input type="search" placeholder="Find a conversation" aria-label="Find a conversation" hidden>
      <div class="return-list"></div><small role="status"></small>
      ${canBrowse ? `<button type="button" data-browse>${icon('search', 15)} Browse ${host} history</button>` : ''}`
    const list = panel.querySelector('.return-list')
    const search = panel.querySelector('input')
    const status = panel.querySelector('[role=status]')
    const browse = panel.querySelector('[data-browse]')
    let available = [],
      loading = false,
      failed = false
    function paint() {
      list.replaceChildren()
      search.hidden = !linked.length && known.length + available.length <= 3 && !search.value
      const needle = search.value.toLowerCase().trim()
      function add(title, detail, action, group = list, label = currentLabel) {
        if (!(title + ' ' + detail + ' ' + label).toLowerCase().includes(needle)) return
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'chat-card'
        button.innerHTML = `<strong>${esc(title)}</strong><small>${esc(detail)}</small>${icon('chevron-right', 15)}`
        button.onclick = () => current() && action()
        group.append(button)
      }
      function desk(r, group, label) {
        add(
          displayName(r),
          [
            r.state
              ? 'Visit · ' + (r.state === 'waiting' ? 'Needs you' : r.state)
              : r.elsewhere
                ? 'In another office'
                : 'Continue here',
            r.topic,
            r.savedDraft && 'Saved draft',
            when(r.at),
          ]
            .filter(Boolean)
            .join(' · '),
          () => {
            if (r.elsewhere) {
              status.textContent = otherWriterNote
              return
            }
            return r.state ? visit(r.id) : resume(r)
          },
          group,
          label,
        )
      }
      for (const r of known) desk(r)
      for (const r of available)
        add(
          r.title || 'Untitled conversation',
          [r.readOnly ? 'May be open · Save link only' : 'Continue here · ' + host, when(r.at)].join(' · '),
          () => link(r),
        )
      if (linked.length && list.childElementCount) {
        const title = document.createElement('small')
        title.textContent = currentLabel
        list.prepend(title)
      }
      for (const link of linked) {
        const group = document.createElement('details')
        group.className = 'linked-chats'
        for (const r of link.rows) desk(r, group, link.label)
        if (!group.childElementCount) continue
        const summary = document.createElement('summary')
        summary.textContent = link.label + ' · ' + group.childElementCount
        group.prepend(summary)
        group.open = !!needle
        list.append(group)
      }
      list.hidden = !list.childElementCount
      status.textContent = loading
        ? 'Checking ' + host + ' on this computer…'
        : failed
          ? 'Could not check ' + host + '. Check the installed version and sign-in.'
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
      panel.innerHTML = `<b>${esc(row.title || host)}</b><small>${esc(when(row.at))}</small>
      <label>Desk name<input data-alias maxlength="${conversationLimits.name}"></label>
      <label>Role or task · optional<input data-topic maxlength="${conversationLimits.topic}" placeholder="e.g. API review"></label>
      <small>Save a private link in Recent. ${host} keeps the transcript. ${row.readOnly ? 'This chat may still be open. Close it in ' + host + ' before resuming here.' : 'Resume only after closing the original chat.'}</small>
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
              {
                ...(native ? { action: 'rememberNative', provider } : { action: 'rememberClaude' }),
                id: row.id,
                name,
                seat,
                topic,
                tree,
              },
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
        list.querySelector(':scope > button,details[open] button,details:not([open]) summary')?.focus()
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
          if (native && !confirmation) {
            const preview = await call({ action: 'previewHistory', provider, tree }, signal)
            if (!current()) return
            confirmation = preview.confirm
            loading = browse.disabled = false
            paint()
            const info = document.createElement('small')
            info.style.overflowWrap = 'anywhere'
            info.textContent =
              'Start ' +
              preview.binary +
              ' in ' +
              preview.cwd +
              ' to list recent titles. Project settings and hooks may run. No chat will open.'
            info.dataset.historyReview = ''
            browse.before(info)
            browse.textContent = 'Trust and list ' + host + ' chats'
            browse.focus()
            return
          }
          const { rows } = await call(
            native
              ? { action: 'nativeHistory', provider, tree, confirm: confirmation, trusted: true }
              : { action: 'claudeHistory', tree },
            signal,
          )
          if (!Array.isArray(rows)) throw Error()
          available = rows
        } catch {
          failed = true
        }
        if (!current()) return
        loading = browse.disabled = false
        browse.dataset.checked = 'true'
        confirmation = undefined
        panel.querySelector('[data-history-review]')?.remove()
        browse.textContent = 'Refresh ' + host + ' history'
        paint()
      }
  }
  reset()
  return reset
}
