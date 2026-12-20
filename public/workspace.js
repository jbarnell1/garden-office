import { webAddress } from './web-address.js'
import { icon } from './studio-ui.js'

let current,
  motion = () => true
const native = () => window.gardenDesktop?.surface
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !motion()
const control = (key, title, symbol) =>
  `<button type="button" data-ws="${key}" title="${title}" aria-label="${title}">${icon(symbol, 17)}</button>`

export function bindWorkspace(enabled = () => true) {
  motion = enabled
  window.gardenDesktop?.onSurface?.((id, state) => {
    if (current?.id === id) current.receive(state)
  })
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target.closest?.('button[data-web-link]')
      if (link && event.isTrusted) {
        event.stopPropagation()
        showWorkspace(link, link.dataset.webLink)
      }
    },
    true,
  )
  for (const event of ['garden-companion-change', 'pagehide'])
    window.addEventListener(event, () => current?.close(true))
  window.gardenDesktop?.onResting?.((on) => {
    if (on) current?.close(true)
  })
}

export function showWorkspace(anchor, url, ticket) {
  const target = webAddress(url)
  if (!target) return
  if (current) {
    if (current.url === target.href) current.resume()
    else current.remind()
    return
  }
  const id = crypto.randomUUID()
  const dialog = document.createElement('dialog')
  dialog.id = 'workspace'
  if (reduced()) dialog.classList.add('ws-still')
  dialog.setAttribute('aria-labelledby', 'ws-origin')
  const desktop = !!native()
  const host = target.host
  const heading = ticket ? 'Review files' : target.github ? 'Visit GitHub' : 'Open a link'
  const label = target.secure ? host : target.origin
  dialog.innerHTML = `<div class="ws-bar">
    <div class="ws-mark">${icon('sprout', 21)}</div>
    <div class="ws-title"><small></small><strong id="ws-origin" dir="ltr"></strong></div>
    <div class="ws-tools">
    ${control('back', 'Previous page', 'arrow-left')}${control('reload', 'Reload', 'refresh-cw')}
    ${control('copy', 'Copy original link', 'copy')}${control('browser', 'Open original link in browser', 'arrow-up-right')}
    ${control('park', 'Return to desk and keep page open', 'minimize')}${control('size', 'Expand workspace', 'expand')}
    ${control('close', 'Close workspace', 'x')}</div></div>
    <div class="ws-page">
      <div class="ws-intro">
        <div class="ws-illustration"><img alt="" src="mark.svg"></div>
        <h2></h2><p class="ws-detail"></p>
        <div class="ws-address" dir="ltr" tabindex="0"></div>
        <div class="ws-profile"><label>GitHub session <select aria-label="GitHub session">
          <option value="temporary">This visit</option><option value="work">Work · remember</option>
          <option value="personal">Personal · remember</option></select></label>
          <button type="button" data-ws="forget">Forget sign-in</button></div>
        <div class="ws-actions"><button type="button" data-ws="cancel">Cancel</button>
          <button type="button" class="ws-primary" data-ws="open">Open here</button>
          <a class="ws-primary" target="_blank" rel="noopener noreferrer">Open in browser ${icon('arrow-up-right', 16)}</a></div>
      </div>
    </div><div class="ws-note" role="status"></div>`
  const find = (q) => dialog.querySelector(q)
  const btn = (k) => find('[data-ws="' + k + '"]')
  const page = find('.ws-page'),
    note = find('.ws-note'),
    profile = find('select')
  const send = (action, extra = {}) => native()?.({ action, id, ...extra }).catch(() => false)
  const notify = (text) => {
    note.textContent = text
  }
  find('.ws-title small').textContent = ticket ? 'GitHub review' : 'From your conversation'
  find('strong').textContent = label
  find('h2').textContent = heading
  find('.ws-address').textContent = target.href
  find('.ws-profile').hidden = !target.github || !desktop
  find('.ws-detail').textContent = !desktop
    ? 'The office will keep your place while you visit this site.'
    : !target.secure
      ? 'This HTTP connection is unencrypted. Avoid entering private information.'
      : ticket
        ? 'Check the latest revision and account on GitHub before approving.'
        : target.github
          ? 'Use GitHub directly. Your conversation stays at your desk.'
          : 'This page will open in a temporary session, separate from your office.'
  btn('open').hidden = !desktop
  btn('browser').hidden = !desktop
  const browser = find('a')
  browser.hidden = desktop
  if (!desktop) browser.href = target.href
  const tools = ['back', 'reload', 'size', 'park']
  for (const name of tools) btn(name).hidden = true
  profile.onchange = () => {
    btn('forget').hidden = profile.value === 'temporary'
  }
  profile.onchange()
  let ready = false,
    parked = false,
    launched = false,
    closing = false,
    settled = false,
    timer
  const active = () => current?.id === id && !closing
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = reduced() ? 'ws-return ws-still' : 'ws-return'
  trigger.popover = 'manual'
  trigger.innerHTML = icon('sprout', 17)
  trigger.append('Return to ' + host)
  trigger.title = 'Resume this page or close it before opening another'
  function position() {
    if (!active() || !ready || !dialog.open || parked || !settled) return
    const { x, y, width, height } = page.getBoundingClientRect()
    send('bounds', { rect: [x, y, width, height] })
  }
  const observer = new ResizeObserver(position)
  observer.observe(page)
  window.addEventListener('resize', position)
  function reveal() {
    settled = false
    clearTimeout(timer)
    timer = setTimeout(
      () => {
        settled = true
        dialog.classList.add('ws-settled')
        position()
      },
      reduced() ? 0 : 290,
    )
  }
  function close(immediate = false) {
    if (!active()) return
    closing = true
    observer.disconnect()
    window.removeEventListener('resize', position)
    clearTimeout(timer)
    parentDialog?.removeEventListener('close', leaveParent)
    trigger.remove()
    send('close')
    current = undefined
    dialog.classList.add('ws-leaving')
    dialog.inert = true
    function finish() {
      dialog.close()
      dialog.remove()
      if (!immediate && anchor?.isConnected) anchor.focus({ preventScroll: true })
    }
    if (immediate || parked || reduced()) finish()
    else setTimeout(finish, 155)
  }
  function resume() {
    if (!parked || !active()) return
    parked = false
    parentDialog?.removeEventListener('close', leaveParent)
    trigger.hidePopover()
    document.body.append(trigger)
    dialog.showModal()
    send('resume')
    reveal()
  }
  function receive(state) {
    if (!active()) return
    if (state === 'dismiss') return close()
    if (state === 'ready') {
      find('h2').textContent = host
      ready = true
      notify(
        profile.value === 'temporary'
          ? 'Private to this visit'
          : profile.value === 'work'
            ? 'Work GitHub session'
            : 'Personal GitHub session',
      )
      position()
    } else if (state === 'blocked')
      notify('This site needs another window or sign-in host. Try the original link in your browser.')
    else if (state === 'failed') {
      ready = false
      notify('Unable to load this page. Try Reload or open the original link in your browser.')
      find('h2').textContent = 'Page unavailable'
    }
  }
  current = {
    id,
    url: target.href,
    receive,
    resume,
    close,
    remind() {
      if (parked) {
        resume()
        notify('Finish or close this page to open another link.')
      }
    },
  }
  let parentDialog
  function leaveParent() {
    if (!active() || !parked) return
    document.body.append(trigger)
    trigger.showPopover()
  }
  btn('park').onclick = () => {
    parked = true
    send('hide')
    dialog.close()
    parentDialog = Array.from(document.querySelectorAll('dialog:modal')).at(-1)
    if (parentDialog) {
      parentDialog.append(trigger)
      parentDialog.addEventListener('close', leaveParent, { once: true })
    }
    trigger.showPopover()
    if (anchor?.isConnected) anchor.focus({ preventScroll: true })
  }
  trigger.onclick = resume
  btn('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(target.href)
      notify('Original link copied.')
    } catch {
      notify('Select the address to copy it.')
    }
  }
  btn('browser').onclick = async () => {
    const ok = await send('external', {
      url: target.href,
      profile: 'temporary',
      ticket: launched ? undefined : ticket,
    })
    if (ok && ticket && !launched) close()
    else if (ok) notify('Opened the original link in your browser.')
    else if (ticket && !launched) notify('No page opened. Refresh the PR check if the match expired.')
  }
  btn('forget').onclick = async () => {
    const name = profile.value
    if (await send('forget', { profile: name })) notify('Cleared the ' + name + ' GitHub sign-in.')
  }
  btn('size').onclick = () => {
    const wide = dialog.classList.toggle('ws-wide')
    btn('size').innerHTML = icon(wide ? 'shrink' : 'expand')
    btn('size').title = wide ? 'Restore size' : 'Expand workspace'
    btn('size').setAttribute('aria-label', btn('size').title)
    position()
  }
  btn('back').onclick = () => send('back')
  btn('reload').onclick = () => send('reload')
  btn('cancel').onclick = btn('close').onclick = () => close()
  dialog.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  dialog.addEventListener('keydown', (e) => e.stopPropagation())
  btn('open').onclick = async () => {
    if (launched || !active()) return
    launched = true
    btn('open').disabled = profile.disabled = btn('browser').disabled = btn('forget').disabled = true
    const ok = await send('open', { url: target.href, profile: profile.value, ticket })
    profile.disabled = btn('browser').disabled = btn('forget').disabled = false
    if (!active()) {
      if (ok) send('close')
      return
    }
    if (!ok) {
      launched = false
      btn('open').disabled = false
      notify(
        ticket
          ? 'Check the PR again. This match may have expired.'
          : 'Could not open the page. Try your browser.',
      )
      return
    }
    find('.ws-profile').hidden = find('.ws-actions').hidden = true
    find('h2').textContent = 'Opening ' + host + '…'
    find('.ws-detail').textContent = ''
    if (!ready) notify('Connecting…')
    for (const name of tools) btn(name).hidden = false
    dialog.classList.add('ws-live')
    btn('close').focus()
    reveal()
  }
  document.body.append(dialog, trigger)
  dialog.showModal()
  btn('close').focus({ preventScroll: true })
}
