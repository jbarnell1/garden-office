import { esc } from './studio-ui.js'

// The renderer can request an OS chooser or remove a specific opaque link.
// It cannot submit a filesystem path or turn a chat into a team assignment.
export function workspaceLinks(root, links, active, refresh, selected) {
  const native = globalThis.gardenDesktop
  if (!native?.chooseWorkspace || !links) return
  const standalone = selected === undefined
  const rows = links.filter((r) => standalone || r.missing || r.id === selected)
  root.innerHTML = `${standalone ? '' : '<button type="button" data-manage aria-expanded="false">＋ Add folder' + (links.length ? ' or manage links' : '') + '</button>'}
    <div data-link-settings ${standalone ? '' : 'hidden'}>
    <small>Link a folder for conversations and local Git suggestions. Team desks use it only when you choose it.</small>
    <label class="chat-save"><input type="checkbox" data-persist>Remember the next folder</label>
    <button type="button" class="secondary" data-pick>Choose folder…</button>
    ${rows
      .map(
        (r) => `<div class="workspace-row"><strong>${esc(r.label)}</strong>
      <small>${esc(r.path)} · ${r.missing ? 'Unavailable' : r.remembered ? 'Saved' : 'This visit'}</small>
      <button type="button" data-unlink="${esc(r.id)}">Unlink ${esc(r.label)}</button></div>`,
      )
      .join('')}
    <small role="status"></small></div>`
  const settings = root.querySelector('[data-link-settings]')
  const toggle = root.querySelector('[data-manage]')
  if (toggle)
    toggle.onclick = () => {
      settings.hidden = !settings.hidden
      toggle.setAttribute('aria-expanded', String(!settings.hidden))
    }
  const status = settings.querySelector('[role=status]')
  const buttons = [...settings.querySelectorAll('button')]
  for (const b of buttons)
    b.onclick = async () => {
      if (b.disabled || !active() || !settings.isConnected) return
      const id = b.dataset.unlink
      if (id && !b.dataset.confirm) {
        b.dataset.confirm = 'true'
        b.textContent = 'Confirm unlink · files stay on disk'
        return
      }
      for (const button of buttons) button.disabled = true
      try {
        const result = await (id
          ? native.disconnectWorkspace(id)
          : native.chooseWorkspace(settings.querySelector('input').checked))
        if (!active() || !settings.isConnected || result?.status === 'cancelled') return
        if (result?.status === 'ok') return refresh(id ? (selected === id ? null : selected) : result.id)
        status.textContent =
          result?.status === 'busy'
            ? 'End open chats or stop the team assigned to this folder first.'
            : 'Check the folder and try again.'
      } catch {
        status.textContent = 'Could not confirm the change. Check your workspace folders.'
      } finally {
        for (const button of buttons) button.disabled = false
      }
    }
}

export function workspaceEditor(sheet, catalog, project, back, backLabel = 'Back to projects') {
  sheet(
    'Workspace folders',
    `<section class="chat-setup" data-workspace>
    <strong>${esc(project)} · Main folder</strong>
    <div data-links>Checking folders…</div>
    <button type="button" class="secondary" data-back>${esc(backLabel)}</button></section>`,
  )
  const root = document.querySelector('[data-workspace]')
  const links = root.querySelector('[data-links]')
  const current = () => root.isConnected && root.closest('dialog')?.open
  root.querySelector('[data-back]').onclick = back
  async function reload() {
    links.textContent = 'Checking folders…'
    const result = await catalog().catch(() => null)
    if (!current()) return
    if (!result?.workspaces) {
      links.textContent = 'Open a local project to link folders.'
      return
    }
    workspaceLinks(links, result.workspaces, current, reload)
  }
  reload()
}
