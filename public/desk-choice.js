import { names } from './core.js'
import { esc, icon } from './studio-ui.js'

export const providerName = (id) => (id === 'codex' ? 'Codex' : 'Claude Code')
export function chooseSeat(occupied, rows, preferred) {
  const free = (n) => !occupied.has(n) && !rows.some((row) => row.state !== 'closed' && row.seat === n)
  if (Number.isInteger(preferred) && preferred >= 1 && preferred <= 50 && free(preferred)) return preferred
  for (let n = 1; n <= 50; n++) if (free(n)) return n
}

export function nextName(occupied, seat) {
  const taken = new Set([...occupied.values()].map((p) => p.name))
  for (let i = 0; i < names.length; i++) {
    const candidate = names[(seat - 1 + i) % names.length]
    if (!taken.has(candidate)) return candidate
  }
  return 'Agent ' + seat
}

export function conversationChooser({ sheet, modal, context, call, visit, background, opened, team }) {
  const launch = async ({ seat: requested, from, card, formData } = {}) => {
    const ctx = context()
    if (!ctx.available) return
    sheet(
      card ? 'Resume conversation' : 'New conversation',
      '<div class="chat-setup" role="status">Checking this project…</div>',
    )
    const holder = modal.querySelector('.chat-setup')
    const active = () => modal.open && holder.isConnected && context().available
    try {
      const catalog = await call({ action: 'catalog' })
      if (!active()) return
      const seat = chooseSeat(ctx.occupied, catalog.rows, requested ?? card?.seat)
      if (!seat || catalog.rows.length >= 24) {
        holder.textContent = 'All places are in use. End a conversation before starting another.'
        return
      }
      const opts = ctx.trees.length
        ? ctx.trees.filter((t) => !t.missing).map((t) => ({ id: t.current ? null : t.id, label: t.label }))
        : [{ id: null, label: ctx.folder }]
      const tree = formData ? formData.tree : card ? card.tree : (from?.tree ?? null)
      if (!opts.some((t) => t.id === tree)) {
        holder.textContent = 'The original checkout is unavailable. Reconnect it before continuing.'
        return
      }
      const provider =
        formData?.provider ?? card?.provider ?? from?.provider ?? catalog.installed[0] ?? 'claude'
      const initialName = formData?.name ?? card?.name ?? nextName(ctx.occupied, seat)
      const newFloor = seat > ctx.capacity * ctx.levels
      holder.innerHTML =
        `<form autocomplete="off" class="chat-launch">
      <div class="chat-location">` +
        icon('layers') +
        ` Desk ${seat} · ${newFloor ? 'New floor · ' : ''}Floor ${Math.ceil(seat / ctx.capacity)}</div>
      <div class="chat-hosts" role="group" aria-label="Provider">${['claude', 'codex'].map((id) => `<label data-provider="${id}"><input type="radio" name="provider" value="${id}" ${id === provider ? 'checked' : ''} ${card && card.provider !== id ? 'disabled' : ''}>${providerName(id)}</label>`).join('')}</div>
      <label>Folder<select name="tree" ${card ? 'disabled' : ''}>${opts.map((t) => `<option value="${esc(t.id ?? '')}" ${t.id === tree ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
      ${card && ctx.name(card) !== card.name ? `<small>Saved character · ${esc(ctx.name(card))}. Restore the default look to use this desk name.</small>` : ''}
      <label>Desk name<input name="nickname" value="${esc(initialName)}" maxlength="32" required spellcheck="false"></label>
      <label>Model<input name="model" placeholder="Provider default" value="${esc(formData?.model ?? card?.model ?? '')}" maxlength="80" spellcheck="false"></label>
      <details${card?.topic || formData?.topic ? ' open' : ''}><summary>Task label · optional</summary>
      <label>Find this task later<input name="topic" placeholder="e.g. Calendar overlap" value="${esc(formData?.topic ?? card?.topic ?? '')}" maxlength="72"></label>
      <small>Only for your office. Use a label without sensitive details.</small></details>
      <label class="chat-save"><input type="checkbox" name="remember" ${(formData?.remember ?? !!card) ? 'checked' : ''}>Keep a local link in Recent</label>
      <small>${card ? 'Resume this thread with its provider history. Close it elsewhere first.' : 'A fresh thread in this folder. Other conversations keep running.'} A saved link includes the thread ID, name, label, model and checkout identity. The provider keeps its own history.</small>
      <small role="status"></small><button class="primary" data-preview>Review and connect</button>
      ${window.gardenDesktop?.signInCodex ? '<button type="button" data-signin>Sign in with ChatGPT</button>' : ''}
      ${!card && !from && background ? '<button type="button" data-background>Use a Claude background session</button>' : ''}
      </form>`
      const form = holder.querySelector('form')
      const controls = form.elements
      const note = form.querySelector('[role=status]')
      const submit = form.querySelector('[data-preview]')
      const signin = form.querySelector('[data-signin]')
      const back = form.querySelector('[data-background]')
      if (back) back.onclick = () => background(seat)
      function paint() {
        const id = controls.provider.value
        submit.disabled = !catalog.installed.includes(id)
        if (signin) signin.hidden = id !== 'codex'
        note.textContent = submit.disabled
          ? providerName(id) +
            ' was not found. ' +
            (id === 'codex'
              ? 'Install the native Codex CLI or choose it in the desktop reader.'
              : 'Install the native Claude Code CLI and configure its account.')
          : ''
      }
      form.onchange = (e) => {
        if (e.target.name === 'provider') {
          controls.model.value = ''
          paint()
        }
      }
      if (signin)
        signin.onclick = async () => {
          signin.disabled = true
          const signed = await window.gardenDesktop.signInCodex().catch(() => false)
          signin.disabled = false
          note.textContent = signed ? 'Signed in.' : 'Sign-in was not completed.'
        }
      paint()
      form.onsubmit = async (e) => {
        e.preventDefault()
        if (!active() || submit.disabled) return
        const data = {
          seat,
          provider: controls.provider.value,
          tree: controls.tree.value || null,
          name: controls.nickname.value.trim(),
          topic: controls.topic.value.trim(),
          model: controls.model.value.trim(),
          remember: controls.remember.checked,
          ...(card && { resume: card.id }),
        }
        submit.disabled = true
        note.textContent = 'Verifying the selected folder…'
        try {
          const preview = await call({ action: 'preview', ...data })
          if (!active()) return
          review(preview, data, () => launch({ seat, from, card, formData: data }))
        } catch (e) {
          submit.disabled = false
          note.textContent = e.message
        }
      }
    } catch (e) {
      if (active()) holder.textContent = e.message
    }
  }

  function review(preview, data, back) {
    const provider = providerName(data.provider)
    sheet(
      data.resume ? 'Resume with ' + esc(provider) : 'Connect to ' + provider,
      `<section class="chat-setup chat-review">
    <b>${esc(data.name)} · Desk ${data.seat} · ${esc(data.model || 'Provider default')}</b>
    <div><small>Working folder</small><code>${esc(preview.folder)}</code></div><div><small>Application</small><code>${esc(preview.binary)}</code></div>
    <p>This starts ${provider} under your account. Project settings and hooks may run. Messages and attachments can use your plan, run commands and change files under your provider’s rules.</p>
    ${data.provider === 'claude' ? '<small>Claude Code’s noninteractive mode skips its usual folder trust dialog. Check the path before connecting.</small>' : ''}
    <label class="chat-save"><input type="checkbox" data-trust>I trust this folder and application.</label>
    <small role="status"></small>
    <div class="between"><button class="secondary" data-back>Back</button><button class="primary" data-open disabled>${data.resume ? 'Resume' : 'Open conversation'}</button></div></section>`,
    )
    const holder = modal.querySelector('.chat-setup')
    const trust = holder.querySelector('[data-trust]')
    const button = holder.querySelector('[data-open]')
    const prev = holder.querySelector('[data-back]')
    const note = holder.querySelector('[role=status]')
    prev.onclick = back
    trust.onchange = () => {
      button.disabled = !trust.checked
    }
    button.onclick = async () => {
      if (!modal.open || !trust.checked || button.disabled || !context().available) return
      if (context().occupied.has(data.seat)) {
        note.textContent = 'That desk filled up. Go back to choose another.'
        return
      }
      button.disabled = trust.disabled = prev.disabled = true
      note.textContent = 'Opening a private connection…'
      const job = new AbortController()
      modal.addEventListener('close', () => job.abort(), { once: true })
      try {
        const result = await call({ action: 'open', confirm: preview.confirm, trusted: true }, job.signal)
        if (!holder.isConnected || !modal.open) return
        modal.close()
        opened(result.id)
      } catch (e) {
        note.textContent = e.message
        prev.disabled = false
        button.hidden = true
      }
    }
  }

  async function list(from) {
    if (!context().available) return
    sheet('Conversations', '<div class="chat-setup" id="chat-list">Checking this project…</div>')
    const root = modal.querySelector('#chat-list')
    try {
      const { rows, recent, historyUnavailable } = await call({ action: 'catalog' })
      if (!root.isConnected || !modal.open) return
      const ctx = context()
      const items = [...rows, ...recent.filter((r) => !r.open)]
      root.innerHTML = `<button class="primary" data-new> ${icon('plus')} New conversation</button>
        <button type="button" class="secondary" data-team>${icon('users-round')} Team planner</button>
        <label>Find a conversation<input type="search" placeholder="Person, task, folder or provider" autocomplete="off"></label>
        <div data-results></div>
        <small role="status">${historyUnavailable ? 'Recent links are unavailable.' : 'Recent links stay on this computer. Forgetting a link leaves provider history intact.'}</small>`
      root.querySelector('[data-new]').onclick = () => launch({ from })
      root.querySelector('[data-team]').onclick = team
      const input = root.querySelector('input')
      const results = root.querySelector('[data-results]')
      function render() {
        const match = input.value.toLowerCase().trim()
        results.replaceChildren()
        for (const [i, r] of items.entries()) {
          const path = r.missing ? 'Folder unavailable' : ctx.folderLabel(r.tree)
          const sub = [providerName(r.provider), r.model, path, 'Desk ' + r.seat, r.state ?? 'Recent']
            .filter(Boolean)
            .join(' · ')
          const when = r.state
            ? ''
            : new Date(r.at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
          const name = ctx.name(r)
          if (match && ![name, r.name, r.topic, sub].join(' ').toLowerCase().includes(match)) continue
          const line = document.createElement('div')
          line.className = 'chat-card'
          line.innerHTML = `<button data-row="${i}" ${r.missing ? 'disabled' : ''}><b>${esc(name)}${r.topic ? ' · ' + esc(r.topic) : ''}</b><small>${esc(sub)}${when ? ' · ' + esc(when) : ''}</small></button>${r.state ? '' : '<button data-forget>Forget</button>'}`
          line.querySelector('[data-row]').onclick = () => {
            if (!r.state) return launch({ card: r })
            modal.close()
            visit(r.id)
          }
          const forget = line.querySelector('[data-forget]')
          if (forget)
            forget.onclick = async () => {
              try {
                await call({ action: 'forget', resume: r.id })
                if (root.isConnected && modal.open) list(from)
              } catch (e) {
                root.querySelector('[role=status]').textContent = e.message
              }
            }
          results.append(line)
        }
        if (!results.childElementCount)
          results.textContent = items.length
            ? 'No matching conversations.'
            : 'Start a conversation at an empty desk.'
      }
      input.oninput = render
      render()
    } catch (e) {
      root.textContent = e.message
    }
  }
  return { launch, list }
}
