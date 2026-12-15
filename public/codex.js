import { validDestination } from './codex-link.js'
import { request } from './api.js'
import { esc, icon } from './studio-ui.js'
import { timeText } from './profile.js'
import { usageText } from './peek.js'

export function codexThread(desktop, person) {
  if (person?.host !== 'codex') return
  const session = person.parent ?? person.id
  return desktop?.threads?.find((t) => t.session === session && t.worktree === person.worktree)
}

export function codexLabel(desktop) {
  if (desktop?.loading) return 'Checking Codex…'
  if (desktop?.unavailable) return 'Check Codex'
  return 'Codex chats' + (desktop?.threads?.length ? ' · ' + desktop.threads.length : '')
}

async function read(body) {
  const response = await request('api/codex', {
    method: 'POST',
    headers: { 'X-Garden': 'codex', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error('Unavailable')
  return response.json()
}

export function codexDirectory(desktop, locate, demo, now = Date.now()) {
  const threads = desktop?.threads ?? []
  const hooks = desktop?.hooks
  const usage = usageText(desktop?.usage, now)
  const status = desktop?.unavailable
    ? 'Codex unavailable. Check the executable and local account.'
    : desktop?.loading
      ? 'Checking this project in Codex…'
      : !threads.length
        ? 'No recent chats found for these checkouts.'
        : demo
          ? 'Fictional chats. Visit a desk to see how it connects to the office.'
          : 'Recent chats in the last seven days. Only hook activity puts someone at a desk.'
  const state =
    hooks &&
    (hooks.pending
      ? hooks.pending + ' awaiting review in Codex Settings → Hooks.'
      : hooks.disabled
        ? hooks.disabled + ' disabled in Codex.'
        : hooks.found === hooks.expected
          ? 'Check for fresh activity after starting a turn.'
          : 'Select Connect a host for setup.')
  return `<section class="codex-list">
    <p role="status">${esc(status)}</p>
    ${usage ? `<div class="codex-limit">${icon('clock-3', 15)}<span>${esc(usage)}</span></div>` : ''}
    <div class="codex-threads">${threads
      .map((t, i) => {
        const candidate = locate(t.session)
        const spot = candidate && codexThread(desktop, candidate.p) === t ? candidate : undefined
        const portrait =
          spot?.portrait && /^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(spot.portrait)
            ? `<img width="36" height="36" class="portrait" alt="" src="${spot.portrait}">`
            : `<span class="chat-icon">${icon('message-circle')}</span>`
        const name = spot ? spot.p.name : 'Chat ' + (i + 1)
        const time = new Date(t.at).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
        const place = [t.worktreeLabel, spot ? 'Desk ' + spot.seat : 'Away from desk']
          .filter(Boolean)
          .join(' · ')
        return `<article>
        ${portrait}
        <div><b>${esc(name)} · ${esc(t.model || 'Codex')}</b>
          <small title="${esc(time)}">${esc([place, timeText(t.at, now)].filter(Boolean).join(' · '))}</small>
        </div>
        ${spot ? `<button data-visit="${esc(t.session)}" aria-label="Visit ${esc(name)}">Visit</button>` : ''}
        ${demo ? '' : `<button data-chat="${esc(t.session)}" aria-label="Return to ${esc(name)} in Codex">Return ${icon('chevron-right', 13)}</button>`}
      </article>`
      })
      .join('')}</div>
    ${hooks ? `<p class="codex-hooks"><b>${Number(hooks.found)} of ${Number(hooks.expected)} project hooks found</b> ${esc(state)}</p>` : ''}
    ${demo ? '' : `<button class="secondary" data-refresh>Refresh chats</button>`}
  </section>`
}

export function showCodex({ desktop, locate, demo, sheet, poll }) {
  sheet('Codex chats', codexDirectory(desktop, locate, demo))
  const section = document.querySelector('.codex-list')
  if (demo) return
  const refresh = section.querySelector('[data-refresh]')
  const dialog = section.closest('dialog')
  refresh.onclick = async () => {
    refresh.disabled = true
    refresh.textContent = 'Checking Codex…'
    let result
    try {
      result = await read({})
      await poll()
    } catch {
      result = { unavailable: true }
    }
    if (dialog.open && section.isConnected) showCodex({ desktop: result, locate, demo, sheet, poll })
  }
  if (desktop?.loading) refresh.click()
}

async function desktopChat(session, sheet, button) {
  if (button) {
    button.disabled = true
    button.setAttribute('aria-busy', 'true')
  }
  let status
  try {
    status = await window.gardenDesktop.returnChat(session)
  } catch {
    status = 'unavailable'
  } finally {
    if (button) {
      button.disabled = false
      button.removeAttribute('aria-busy')
    }
  }
  if (status === 'requested' || status === 'cancelled' || (button && !button.isConnected)) return
  const message =
    status === 'no-handler'
      ? 'Couldn’t launch Codex. Check that the desktop app can open chat links.'
      : 'Couldn’t verify this chat. Refresh Codex chats or open the original conversation.'
  sheet('Return to Codex', '<section class="codex-target" role="status">' + message + '</section>')
}

// Native app links need a fresh user gesture after an asynchronous check.
// Do not put a raw thread identifier in the roster, history, or preferences.
export async function prepareChat(session, sheet, button) {
  if (window.gardenDesktop) return desktopChat(session, sheet, button)
  sheet(
    'Return to Codex',
    '<section class="codex-target" role="status">Checking the original chat…</section>',
  )
  const panel = document.querySelector('.codex-target')
  const dialog = panel.closest('dialog')
  const clear = () => panel.replaceChildren()
  dialog.addEventListener('close', clear, { once: true })
  try {
    const { url } = await read({ session })
    if (!validDestination(url)) throw Error('Invalid target')
    if (!panel.isConnected || !dialog.open) return
    const link = document.createElement('a')
    link.href = url
    link.textContent = 'Open chat in Codex'
    link.rel = 'noreferrer'
    link.className = 'primary'
    const info = document.createElement('p')
    info.textContent = 'Your browser may ask to open the desktop app. Continue the conversation there.'
    panel.replaceChildren(info, link)
    link.focus()
    const timer = setTimeout(() => {
      if (panel.isConnected && dialog.open) panel.textContent = 'Shortcut expired. Select the chat again.'
    }, 30000)
    dialog.addEventListener('close', () => clearTimeout(timer), { once: true })
  } catch {
    panel.textContent = 'Couldn’t verify this chat. Refresh Codex chats or open the original conversation.'
  }
}
