import { hookCheck } from './hook-check.js'
import { chatKey, validDestination } from './codex-link.js'
import { request } from './api.js'
import { esc, icon } from './studio-ui.js'
import { chatGroups, editChatLabel } from './chat-list.js'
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
  const hooks = !demo && hookCheck(desktop?.hooks)
  const usage = usageText(desktop?.usage, now)
  const status = desktop?.unavailable
    ? 'Codex unavailable. Check the executable and local account.'
    : desktop?.loading
      ? 'Checking this project in Codex…'
      : !threads.length
        ? 'No recent chats found for these checkouts.'
        : demo
          ? 'Try a heart to label a fictional chat or visit a desk.'
          : 'Past seven days. Use a heart to save a local label.'
  const find = (t) => {
    const candidate = locate(t.session)
    return candidate && codexThread(desktop, candidate.p) === t ? candidate : undefined
  }
  return `<section class="codex-list">
    <div class="chat-intro"><p role="status">${esc(status)}</p>
      ${demo ? '' : `<button data-refresh title="Refresh chats" aria-label="Refresh chats">${icon('refresh-cw', 16)}</button>`}
    </div>
    ${usage ? `<div class="codex-limit">${icon('clock-3', 15)}<span>${esc(usage)}</span></div>` : ''}
    ${
      hooks
        ? `<button class="codex-hooks" data-act="connect" aria-haspopup="dialog">
      <span><b>${esc(hooks.title)}</b>${esc(hooks.detail)}</span>${icon('chevron-right', 16)}
    </button>`
        : ''
    }
    ${chatGroups(threads, find, demo, now)}
    ${desktop?.hasLabels ? '<button class="chat-clear" data-clear-labels>Clear all local labels…</button>' : ''}
  </section>`
}

export async function refreshCodex(poll) {
  const result = await read({})
  await poll()
  return result
}

export function showCodex({ desktop, locate, demo, sheet, poll }) {
  sheet('Codex chats', codexDirectory(desktop, locate, demo))
  const section = document.querySelector('.codex-list')
  const refresh = section.querySelector('[data-refresh]')
  const dialog = section.closest('dialog')
  section.onclick = (event) => {
    const button = event.target.closest('[data-label-chat],[data-clear-labels]')
    if (!button || refresh?.disabled) return
    const key = button.dataset.labelChat
    const thread = desktop?.threads?.find((t) => chatKey(t) === key)
    if (key && !thread) return
    const restore = (view) => {
      showCodex({ desktop: view, locate, demo, sheet, poll })
      const target = [...document.querySelectorAll('[data-label-chat]')].find(
        (el) => el.dataset.labelChat === key,
      )
      const details = target?.closest('details')
      if (details) details.open = true
      ;(
        target ?? document.querySelector('.codex-list [data-refresh], .codex-list [data-label-chat]')
      )?.focus()
    }
    editChatLabel({
      thread,
      sheet,
      demo,
      back: () => restore(desktop),
      saved: (view) => {
        restore(view)
        poll()
      },
    })
  }
  if (demo) return
  refresh.onclick = async () => {
    refresh.disabled = true
    refresh.setAttribute('aria-busy', 'true')
    section.querySelector('[role=status]').textContent = 'Checking Codex…'
    let result
    try {
      result = await refreshCodex(poll)
    } catch {
      result = { unavailable: true }
    }
    if (dialog.open && section.isConnected) {
      if (result.loading) {
        refresh.disabled = false
        refresh.removeAttribute('aria-busy')
        return
      }
      showCodex({ desktop: result, locate, demo, sheet, poll })
      document.querySelector('.codex-list [data-refresh]')?.focus()
    }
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
