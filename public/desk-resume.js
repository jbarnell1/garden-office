import { workspaceLinks } from './workspace-links.js'
import { esc } from './studio-ui.js'
import { conversationLimits, validName } from './contracts-conversation.js'

const when = (at) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shortName = (title) => title.slice(0, conversationLimits.name).trim()
export function bindReturn({ form, catalog, call, active, signal, seat, resume, visit, folder }) {
  const panel = form.querySelector('[data-return]')
  const controls = form.elements
  const fresh = form.querySelector('[data-fresh]')
  const toggle = form.querySelector('[data-browse]')
  const manage = form.querySelector('[data-folders]')
  let generation = 0
  const selected = () => controls.tree.value || null
  function reset() {
    generation++
    manage.hidden = false
    panel.replaceChildren()
    fresh.hidden = false
    panel.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    toggle.textContent = 'Resume a conversation'
    workspaceLinks(manage, catalog.workspaces, active, folder, selected())
  }
  async function browse() {
    manage.hidden = true
    const rev = ++generation
    const current = () => active() && rev === generation
    const tree = selected()
    const provider = controls.provider.value
    const same = (r) => r.provider === provider && r.tree === tree && !r.missing && !r.open
    const known = [...catalog.rows, ...catalog.recent].filter(same)
    toggle.textContent = 'Start a new conversation'
    toggle.setAttribute('aria-expanded', 'true')
    fresh.hidden = true
    panel.hidden = false
    panel.innerHTML = `<label>In this folder<input type="search" placeholder="Find a conversation" aria-label="Find a conversation"></label>
      <div class="return-list"></div><small role="status"></small>
      ${provider === 'claude' ? '<button type="button" data-refresh-history>Refresh Claude Code history</button>' : ''}`
    const list = panel.querySelector('.return-list')
    const search = panel.querySelector('input')
    const status = panel.querySelector('[role=status]')
    let available = [],
      loading = provider === 'claude',
      failed = false
    function paint() {
      list.replaceChildren()
      const needle = search.value.toLowerCase().trim()
      function add(title, detail, action) {
        if (!(title + ' ' + detail).toLowerCase().includes(needle)) return
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'chat-card'
        button.innerHTML = `<strong>${esc(title)}</strong><small>${esc(detail)}</small>`
        button.onclick = () => current() && action()
        list.append(button)
      }
      for (const r of known)
        add(r.name, [r.state ? 'Visit' : 'Resume', r.topic, when(r.at)].filter(Boolean).join(' · '), () =>
          r.state ? visit(r.id) : resume(r),
        )
      for (const r of available)
        add(
          r.title || 'Untitled conversation',
          [r.readOnly ? 'Save link only' : 'Claude Code', when(r.at)].join(' · '),
          () => link(r),
        )
      status.textContent = loading
        ? 'Checking Claude Code on this computer…'
        : failed
          ? 'Could not check Claude Code.'
          : list.childElementCount
            ? ''
            : needle
              ? 'No matches.'
              : 'No saved conversations found here.'
    }
    function link(row) {
      panel.innerHTML = `<b>${esc(row.title || 'Claude Code')}</b><small>${esc(when(row.at))}</small>
      <label>Desk name<input data-alias maxlength="${conversationLimits.name}"></label>
      <label>Role or task · optional<input data-topic maxlength="${conversationLimits.topic}" placeholder="e.g. API review"></label>
      <small>Save a private link in Recent. Claude Code keeps the transcript. ${row.readOnly ? 'This chat may still be open. Close it in Claude Code before resuming here.' : 'Resume only after closing the original chat.'}</small>
      <small role="status"></small>
      ${row.readOnly ? '' : '<button type="button" class="primary" data-continue>Save and review connection</button>'}
      <button type="button" class="secondary" data-link>Save to Recent</button>
      <button type="button" data-back-list>Back to conversations</button>`
      const alias = panel.querySelector('[data-alias]')
      alias.value = validName(shortName(row.title)) ? shortName(row.title) : controls.nickname.value
      alias.select()
      panel.querySelector('[data-back-list]').onclick = browse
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
            await browse()
          } catch (error) {
            if (!current()) return
            note.textContent = error.message
            panel.querySelector('[data-back-list]').disabled = false
          }
        }
    }
    search.oninput = paint
    paint()
    search.focus()
    if (!loading) return
    panel.querySelector('[data-refresh-history]').onclick = browse
    try {
      available = (await call({ action: 'claudeHistory', tree }, signal)).rows
    } catch {
      failed = true
    }
    loading = false
    if (current()) paint()
  }
  toggle.onclick = () => (panel.hidden ? browse() : reset())
  reset()
  return reset
}
