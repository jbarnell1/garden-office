import { webAddress } from './web-address.js'
import { icon } from './studio-ui.js'

import { setSites, siteDetails, siteIcon } from './connected-sites.js'
import { samplePage } from './workspace-example.js'
import { environmentName, pageLimit, sharedAddress } from './contracts-sites.js'
import * as shelf from './workspace-shelf.js'

let motion = () => true
const native = () => window.gardenDesktop?.surface
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !motion()
const control = (key, title, symbol) =>
  `<button type="button" data-ws="${key}" title="${title}" aria-label="${title}">${icon(symbol, 17)}</button>`

export async function bindWorkspace(enabled = () => true) {
  motion = enabled
  window.addEventListener('garden-desk', shelf.deskChanged)
  window.gardenDesktop?.onSurface?.(shelf.surfaceEvent)
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target.closest?.('button[data-web-link]')
      // A document sets itself aside first, then opens the link.
      if (link && event.isTrusted && !link.closest('.ws-window')) {
        event.stopPropagation()
        showWorkspace(link, link.dataset.webLink)
      }
    },
    true,
  )
  for (const event of ['garden-companion-change', 'pagehide'])
    window.addEventListener(event, shelf.closePages)
  window.gardenDesktop?.onResting?.((on) => {
    if (on) shelf.closePages()
  })
  if (window.gardenDesktop?.sites) setSites(await window.gardenDesktop.sites())
}

export function showWorkspace(anchor, url, ticket) {
  const target = webAddress(sharedAddress(String(url)))
  if (!target) return
  if (shelf.showing()) return
  const previous = shelf.existing(target.href)
  if (previous && !ticket) return previous.resume()
  const sample = anchor?.closest('[data-practice=true]') && samplePage(target.href)
  const info = siteDetails(target)
  if (sample) Object.assign(info, { ...sample, configured: true })
  const environment = environmentName(info.environment)
  const browserOnly = info.mode === 'browser'
  const id = crypto.randomUUID()
  const dialog = document.createElement('dialog')
  dialog.id = 'workspace'
  if (reduced()) dialog.classList.add('ws-still')
  dialog.setAttribute('aria-labelledby', 'ws-origin')
  const desktop = !!native()
  const host = target.host
  const heading = ticket
    ? 'Review files'
    : info.name
      ? (info.configured ? 'Visit ' : 'Check ') + info.name
      : 'Open a link'
  const pageName = info.subject ? [info.name, info.subject].join(' · ') : host
  dialog.dataset.platform = info.service ?? ''
  const label = target.secure ? host : target.origin
  dialog.innerHTML = `<div class="ws-bar">
    <div class="ws-mark">${siteIcon(info.service, 21)}</div>
    <div class="ws-title"><small></small><strong id="ws-origin" dir="ltr"></strong><span class="ws-environment" hidden></span></div>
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
        <div class="ws-profile"><label>Session <select aria-label="Site session">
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
  btn('park').append('Set aside')
  const page = find('.ws-page'),
    note = find('.ws-note'),
    profile = find('select')
  const send = (action, extra = {}) =>
    sample ? Promise.resolve(true) : native()?.({ action, id, ...extra }).catch(() => false)
  const notify = (text) => {
    note.textContent = text
  }
  find('.ws-title small').textContent = ticket ? 'GitHub review' : 'From your conversation'
  find('strong').textContent = label
  find('h2').textContent = heading
  find('.ws-address').textContent = target.href
  profile.setAttribute('aria-label', (info.name || 'Site') + ' session')
  find('.ws-profile').hidden = info.mode !== 'remember' || !desktop || !!sample
  if (info.subject) find('.ws-title small').textContent = pageName
  const kicker = find('.ws-title small').textContent
  const badge = find('.ws-environment')
  badge.hidden = !environment
  badge.dataset.env = info.environment
  badge.textContent = environment
  find('.ws-detail').textContent = !desktop
    ? 'The office will keep your place while you visit this site.'
    : !target.secure
      ? 'This HTTP connection is unencrypted. Avoid entering private information.'
      : ticket
        ? 'Check the latest revision and account on GitHub before approving.'
        : target.github
          ? 'Use GitHub directly. Your conversation stays at your desk.'
          : 'This page will open in a temporary session, separate from your office.'
  if (target.secure && info.name && !info.configured)
    find('.ws-detail').textContent =
      'The path looks like ' + info.name + '. Check the unverified host before opening.'
  if (info.mode === 'remember' && desktop && !target.github)
    find('.ws-detail').textContent =
      'Keep this visit temporary or remember a separate sign-in on this device.'
  if (browserOnly)
    find('.ws-detail').textContent = 'Your site policy opens this address in the default browser.'
  if (environment === 'Production')
    find('.ws-detail').textContent =
      'Production site. Check the account and target before making any changes.'
  if (sample)
    find('.ws-detail').textContent = 'Explore fictional release evidence. No connection or sign-in needed.'
  btn('open').hidden = !desktop && !sample
  btn('open').textContent = sample
    ? 'Explore example'
    : browserOnly
      ? 'Open in browser'
      : environment === 'Production'
        ? 'Open production'
        : 'Open here'
  btn('browser').hidden = !desktop || !!sample || browserOnly
  const browser = find('a')
  browser.hidden = desktop || !!sample
  if (!browser.hidden) browser.href = target.href
  if (shelf.full() && !browserOnly && (desktop || sample)) {
    btn('open').disabled = true
    notify('All ' + pageLimit + ' pages are in use. Close one from your desk first.')
  }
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
  const active = () => shelf.owns(id) && !closing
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
    send('close')
    dialog.classList.add('ws-leaving')
    dialog.inert = true
    function finish() {
      dialog.close()
      dialog.remove()
      shelf.release(id)
      if (!immediate && anchor?.isConnected) anchor.focus({ preventScroll: true })
    }
    if (immediate || parked || reduced()) finish()
    else setTimeout(finish, 155)
  }
  function resume() {
    if (!parked || !active()) return
    if (shelf.showing()) return
    parked = false
    shelf.activate(id)
    document.body.append(dialog)
    dialog.showModal()
    btn('close').focus()
    send('resume')?.then((ok) => {
      if (!ok && active() && !parked)
        notify('Could not bring this page back. Close it and try opening the link again.')
    })
    reveal()
  }
  function receive(state, at) {
    if (!active()) return
    if (state === 'dismiss') return close()
    // The frame always names the page on screen, including a sign-in page.
    if (state === 'at') {
      const away = typeof at === 'string' && at !== host
      find('strong').textContent = away ? at : label
      find('.ws-title small').textContent = away ? 'Signing in for ' + (info.name || host) : kicker
      return
    }
    if (state === 'ready') {
      find('h2').textContent = host
      ready = true
      notify(
        profile.value === 'temporary'
          ? 'Private to this visit'
          : profile.value === 'work'
            ? 'Work session'
            : 'Personal session',
      )
      position()
    } else if (state === 'blocked')
      notify('That link leads to another site, so this page stayed here. The arrow opens the original link in your browser.')
    else if (state === 'declined') {
      notify('Sign-in paused. Choose Reload to try again, or the arrow to use your browser.')
      if (!ready) find('h2').textContent = 'Sign-in paused'
    } else if (state === 'external') {
      notify('Opened the original link in your browser.')
      if (!ready) find('h2').textContent = 'Continue in your browser'
    } else if (state === 'window') notify('This site opened a second window. Finish there, then come back.')
    else if (state === 'returned') notify('The second window closed. Choose Reload if this page still asks you to sign in.')
    else if (state === 'failed') {
      ready = false
      notify('Unable to load this page. Try Reload or open the original link in your browser.')
      find('h2').textContent = 'Page unavailable'
    }
  }
  shelf.register({
    id,
    example: !!sample,
    url: target.href,
    receive,
    resume,
    close,
    info,
    host,
    label: pageName,
  })
  btn('park').onclick = () => {
    parked = true
    send('hide')
    dialog.close()
    dialog.remove()
    shelf.release(id, true)
    if (anchor?.isConnected) anchor.focus({ preventScroll: true })
  }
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
    if (await send('forget', { profile: name, url: target.href })) notify('Cleared the ' + name + ' sign-in.')
    else notify('Sign-in unchanged. Close any pages using this profile before clearing it.')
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
    if (browserOnly) return btn('browser').onclick()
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
    for (const name of tools) btn(name).hidden = !!sample && ['reload', 'back'].includes(name)
    if (sample) {
      sample.render(page)
      notify('Fictional example · Set aside to compare the other pages.')
    }
    dialog.classList.add('ws-live')
    btn('close').focus()
    reveal()
  }
  document.body.append(dialog)
  dialog.showModal()
  btn('close').focus({ preventScroll: true })
}
