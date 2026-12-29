import { WebContentsView, app, dialog, session, shell } from 'electron'
import { pageLimit, siteNames } from '../public/contracts-sites.js'
import { sites } from './sites.mjs'
import { createHash, randomUUID } from 'node:crypto'
import {
  allowedRequest,
  boundsForView,
  navigation,
  pageAddress,
  profileNames,
  signInPage,
  workspaceTarget,
} from './workspace-policy.mjs'
import { signInMemory } from './sign-in.mjs'
import { isOpaque } from '../public/contracts-identity.js'

const windowLimit = 3
function profileKey(target, name) {
  const group = target.github ? 'github' : createHash('sha256').update(target.origin).digest('hex')
  return group + '-' + name
}
const stored = (target, name) => session.fromPartition('persist:garden-' + profileKey(target, name))
const preferences = {
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
  webviewTag: false,
  allowRunningInsecureContent: false,
  navigateOnDragDrop: false,
  disableDialogs: true,
  devTools: false,
  autoplayPolicy: 'document-user-activation-required',
}

// One active surface, bound to the verified office window. No preload,
// page evaluation, provider credentials or DOM inspection in the remote view.
// A guest is that surface or a window it opened while signing in.
export function workspaceController(rules = sites) {
  const pages = new Map()
  const guests = new Map()
  const isolated = new WeakSet()
  const agreed = signInMemory(() => app.getPath('userData'))
  let busy = false,
    pending,
    foreground
  const committed = (page) => (page.isDestroyed() ? '' : page.mainFrame.url)

  function isolate(ses, target, approved) {
    if (isolated.has(ses)) return
    // The one permission: a sign-in page asking a verifier on this computer.
    // The request rules below limit which addresses that can reach.
    const verifying = (page, permission, asking) => {
      const at = page && guests.has(page.id) && pageAddress(committed(page))?.origin
      return (
        permission === 'loopback-network' &&
        !!at &&
        at !== target.origin &&
        pageAddress(asking)?.origin === at &&
        signInPage(target, at, approved)
      )
    }
    ses.setPermissionCheckHandler((page, permission, origin) => verifying(page, permission, origin))
    ses.setPermissionRequestHandler((page, permission, done, details) =>
      done(verifying(page, permission, details.requestingUrl)),
    )
    ses.setDevicePermissionHandler(() => false)
    ses.setDisplayMediaRequestHandler((_request, done) => done({}))
    ses.webRequest.onBeforeRequest((details, done) => {
      const guest = guests.get(details.webContentsId)
      if (details.resourceType === 'mainFrame')
        return void arrive(guest, details).then(
          (ok) => done({ cancel: !ok }),
          () => done({ cancel: true }),
        )
      const page = guest && committed(guest.page)
      done({ cancel: !allowedRequest(target, details.url, details.resourceType, { page, approved }) })
    })
    ses.on('will-download', (event) => event.preventDefault())
    isolated.add(ses)
  }

  // The request itself waits for the answer, so a signed form is neither lost
  // nor sent twice.
  async function arrive(guest, { id, url, method }) {
    if (!guest || guest.page.isDestroyed()) return false
    const { entry, page } = guest
    const redirected = guest.last?.id === id
    const from = redirected ? guest.last.url : pageAddress(committed(page)) ? committed(page) : guest.from
    guest.last = { id, url }
    const { target, approved } = entry
    const verdict = navigation(target, url, { from, redirected, posted: method === 'POST', approved })
    if (verdict === 'allow') return true
    // Stop first, then refuse. The other way round replaces the page with an error.
    const stay = async (state) => {
      if (!page.isDestroyed()) page.stop()
      await new Promise(setImmediate)
      if (state) entry.send(state)
      return false
    }
    if (verdict === 'block') return stay('blocked')
    const { origin } = pageAddress(url)
    // Never interrupt for a page that was set aside, or ask twice.
    if (foreground !== entry.id || entry.asking || entry.refused.has(origin)) return stay('declined')
    const answer = await ask(guest, origin)
    if (pages.get(entry.id) !== entry || page.isDestroyed() || guest.last.id !== id) return false
    if (answer === 'here') {
      agreed.add(entry.key, approved, origin)
      return true
    }
    entry.refused.add(origin)
    if (answer === 'browser') {
      await stay('external')
      await shell.openExternal(entry.target.href)
      return false
    }
    return stay('declined')
  }

  async function ask(guest, origin) {
    const { entry } = guest
    const name = siteNames[entry.target.site?.service] ?? entry.target.host
    const stop = (entry.asking = new AbortController())
    try {
      const choice = await dialog.showMessageBox(guest.window ?? entry.win, {
        type: 'question',
        message: 'Continue to ' + new URL(origin).host + ' to sign in?',
        detail:
          name + ' sent you to this address:\n' + origin +
          '\n\nContinue only if you recognize it as your sign-in page. ' +
          (entry.temporary
            ? 'This choice ends when you close the page.'
            : 'Your ' + entry.profile[0].toUpperCase() + entry.profile.slice(1) + ' session remembers this choice until you use Forget sign-in.'),
        buttons: ['Cancel', 'Open in browser', 'Continue here'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        signal: stop.signal,
      })
      return ['cancel', 'browser', 'here'][choice.response]
    } finally {
      entry.asking = undefined
    }
  }

  // The same limits for the surface and any window it opens.
  function admit(guest) {
    const { entry, page } = guest
    const { target, approved } = entry
    const number = page.id
    guests.set(number, guest)
    page.once('destroyed', () => guests.delete(number))
    page.setWindowOpenHandler(({ url }) => {
      const blank = !url || url === 'about:blank'
      const from = pageAddress(committed(page)) ? committed(page) : guest.from
      if (
        foreground !== entry.id ||
        entry.windows.size >= windowLimit ||
        (!blank && navigation(target, url, { from, approved }) === 'block')
      ) {
        entry.send('blocked')
        return { action: 'deny' }
      }
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: entry.win,
          width: 640,
          height: 760,
          minWidth: 360,
          minHeight: 320,
          title: target.host,
          autoHideMenuBar: true,
          fullscreenable: false,
          backgroundColor: '#fffefa',
          webPreferences: { ...preferences },
        },
      }
    })
    page.on('did-create-window', (window) => {
      const child = { entry, page: window.webContents, window, from: committed(page) || guest.from }
      entry.windows.add(window)
      window.removeMenu()
      // The title bar is the only frame here, so it always names the real host.
      window.on('page-title-updated', (event) => event.preventDefault())
      window.once('closed', () => {
        entry.windows.delete(window)
        if (!entry.windows.size) entry.send('returned')
      })
      admit(child)
      entry.send('window')
    })
    page.on('will-frame-navigate', (event) => {
      if (event.isMainFrame ? pageAddress(event.url) : allowedRequest(target, event.url, 'subFrame', { page: committed(page), approved }))
        return
      event.preventDefault()
      if (event.isMainFrame) entry.send('blocked')
    })
    page.on('will-redirect', (event) => {
      if (!pageAddress(event.url)) event.preventDefault()
    })
    page.on('will-attach-webview', (event) => event.preventDefault())
    page.on('did-navigate', (_event, url) => {
      if (guest.window && (!url || url === 'about:blank')) return
      if (!allowedRequest(target, url, 'mainFrame', { approved })) return guest.stop()
      const { host } = pageAddress(url)
      if (guest.window) guest.window.setTitle(host)
      else entry.send('at', host)
    })
    guest.stop ??= () => guest.window.destroy()
  }
  function close(id) {
    if (!id) {
      pending = undefined
      for (const key of pages.keys()) close(key)
      return
    }
    if (pending === id) pending = undefined
    const entry = pages.get(id)
    if (!entry) return
    pages.delete(id)
    if (foreground === id) foreground = undefined
    const { win, view, page, ses, temporary } = entry
    entry.asking?.abort()
    for (const window of entry.windows) window.destroy()
    if (!win.isDestroyed()) {
      win.contentView.removeChildView(view)
      if (!page.isDestroyed() && page.isFocused()) win.webContents.focus()
    }
    if (!page.isDestroyed()) page.close({ waitForBeforeUnload: false })
    if (temporary) ses.clearData().catch(() => {})
  }
  function attach(win, target, profile, id) {
    const temporary = profile === 'temporary'
    const ses = temporary
      ? session.fromPartition('garden-site-' + randomUUID(), { cache: false })
      : stored(target, profile)
    const key = temporary ? undefined : profileKey(target, profile)
    const approved = agreed.read(key)
    isolate(ses, target, approved)
    const view = new WebContentsView({
      webPreferences: { ...preferences, session: ses },
    })
    const page = view.webContents
    const send = (state, host) => {
      if (pages.get(id) === entry && !win.isDestroyed())
        win.webContents.send('garden:surface-state', id, state, host)
    }
    const entry = {
      id,
      win,
      view,
      page,
      target,
      ses,
      temporary,
      profile,
      key,
      approved,
      send,
      windows: new Set(),
      refused: new Set(),
      ready: false,
    }
    pages.set(id, entry)
    foreground = id
    view.setVisible(false)
    view.setBackgroundColor('#fffefa')
    view.setBorderRadius(13)
    win.contentView.addChildView(view)
    const fail = () => {
      if (pages.get(id) !== entry) return
      view.setVisible(false)
      entry.ready = false
      send('failed')
    }
    admit({ entry, page, from: target.href, stop: fail })
    page.on('before-input-event', (event, key) => {
      if (key.type !== 'keyDown' || key.isComposing) return
      if (key.key === 'Escape' || ((key.control || key.meta) && key.key.toLowerCase() === 'w')) {
        event.preventDefault()
        send('dismiss')
      }
    })
    page.on('did-finish-load', () => {
      if (pages.get(id) !== entry) return
      if (!allowedRequest(target, committed(page), 'mainFrame', { approved })) return fail()
      entry.ready = true
      send('ready')
    })
    page.on('did-fail-load', (_event, code, _msg, _url, main) => {
      if (main && code !== -3) fail()
    })
    page.on('render-process-gone', fail)
    page.loadURL(target.href).catch((error) => {
      if (error.code !== 'ERR_ABORTED') fail()
    })
  }
  async function handle(source, currentWindow, cmd) {
    const { win } = source
    if (
      !cmd ||
      typeof cmd !== 'object' ||
      !currentWindow() ||
      typeof cmd.id !== 'string' ||
      !/^[a-f0-9-]{36}$/i.test(cmd.id)
    )
      return false
    const { id, action } = cmd
    const entry = pages.get(id)?.win === win ? pages.get(id) : null
    if (action === 'close') {
      if (entry || pending === id) close(id)
      return true
    }
    if (action === 'bounds' && entry) {
      if (id !== foreground || !entry.ready || entry.page.isDestroyed()) return false
      const [w, h] = win.getContentSize()
      const box = boundsForView(cmd.rect, w, h, win.webContents.getZoomFactor())
      if (!box) {
        entry.view.setVisible(false)
        return false
      }
      entry.view.setBounds(box)
      entry.view.setVisible(true)
      return true
    }
    if (action === 'hide' && entry && id === foreground) {
      foreground = undefined
      entry.view.setVisible(false)
      entry.page.setAudioMuted(true)
      for (const window of entry.windows) window.hide()
      win.webContents.focus()
      return true
    }
    if (!win.isFocused() || busy) return false
    if (action === 'back' && entry) {
      if (entry.page.navigationHistory.canGoBack()) entry.page.navigationHistory.goBack()
      return true
    }
    if (action === 'reload' && entry) {
      entry.refused.clear()
      if (committed(entry.page)) entry.page.reload()
      else entry.page.loadURL(entry.target.href).catch(() => {})
      return true
    }
    if (action === 'resume' && entry && !foreground) {
      foreground = id
      entry.page.setAudioMuted(false)
      for (const window of entry.windows) window.show()
      return true
    }
    busy = true
    pending = id
    try {
      const target = workspaceTarget(cmd.url, cmd.profile, rules)
      if (!target || source.allows(target.href)) return false
      if (action === 'forget' && profileNames.includes(cmd.profile)) {
        const ses = stored(target, cmd.profile)
        if ([...pages.values()].some((p) => p.ses === ses)) return false
        const choice = await dialog.showMessageBox(win, {
          type: 'question',
          message: 'Forget the ' + cmd.profile + ' sign-in for ' + target.host + '?',
          detail: 'This clears this Garden Office profile on this device, across all projects.',
          buttons: ['Cancel', 'Forget sign-in'],
          defaultId: 0,
          cancelId: 0,
        })
        if (choice.response !== 1 || pending !== id || !currentWindow()) return false
        await ses.closeAllConnections()
        await ses.clearData()
        agreed.forget(profileKey(target, cmd.profile))
        return true
      }
      const live = () => pending === id && currentWindow() && win.isFocused()
      const verify = async () => {
        if (cmd.ticket === undefined) return live()
        if (!isOpaque(cmd.ticket) || !source.resolvePullFiles) return false
        const dest = await source.resolvePullFiles(
          cmd.ticket,
          (repo, num) => target.href === 'https://github.com/' + repo + '/pull/' + num + '/files',
          live,
        )
        return dest === target.href && live()
      }
      if (action === 'external') {
        // Never dispatch a redirect, custom scheme, or a URL supplied by the remote page.
        const choice = await dialog.showMessageBox(win, {
          type: 'question',
          message: 'Open ' + target.origin + ' in your browser?',
          detail: target.href,
          buttons: ['Cancel', 'Open in browser'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        })
        if (choice.response !== 1 || !(await verify())) return false
        await shell.openExternal(target.href)
        return true
      }
      if (
        action !== 'open' ||
        foreground ||
        entry ||
        pages.size >= pageLimit ||
        target.site?.mode === 'browser'
      )
        return false
      if (!(await verify())) return false
      attach(win, target, cmd.profile, id)
      return true
    } catch {
      if (pages.has(id)) close(id)
      return false
    } finally {
      busy = false
      pending = undefined
    }
  }
  return { close, handle }
}
