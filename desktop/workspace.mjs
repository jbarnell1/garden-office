import { WebContentsView, dialog, session, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { allowedRequest, boundsForView, workspaceTarget, profileNames } from './workspace-policy.mjs'
import { isOpaque } from '../public/contracts-identity.js'

const stored = (name) => session.fromPartition('persist:garden-github-' + name)

const isolated = new WeakSet()
function isolate(ses, target) {
  if (isolated.has(ses)) return
  ses.setPermissionCheckHandler(() => false)
  ses.setPermissionRequestHandler((_page, _permission, done) => done(false))
  ses.setDevicePermissionHandler(() => false)
  ses.setDisplayMediaRequestHandler((_request, done) => done({}))
  ses.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: !allowedRequest(target, details.url, details.resourceType) })
  })
  ses.on('will-download', (event) => event.preventDefault())
  isolated.add(ses)
}

// One active surface, bound to the verified office window. No preload,
// page evaluation, provider credentials or DOM inspection in the remote view.
export function workspaceController() {
  let current,
    busy = false,
    pending
  function close() {
    pending = undefined
    const entry = current
    if (!entry) return
    current = undefined
    const { win, view, page, ses, temporary } = entry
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
      : stored(profile)
    isolate(ses, target)
    const view = new WebContentsView({
      webPreferences: {
        session: ses,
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
      },
    })
    const page = view.webContents
    const entry = { id, win, view, page, target, ses, temporary, ready: false }
    current = entry
    view.setVisible(false)
    view.setBackgroundColor('#fffefa')
    view.setBorderRadius(13)
    win.contentView.addChildView(view)
    const send = (state) => {
      if (current === entry && !win.isDestroyed()) win.webContents.send('garden:surface-state', id, state)
    }
    const fail = () => {
      if (current !== entry) return
      view.setVisible(false)
      entry.ready = false
      send('failed')
    }
    page.setWindowOpenHandler(() => {
      send('blocked')
      return { action: 'deny' }
    })
    const guard = (event) => {
      if (!event.isMainFrame || !allowedRequest(target, event.url, 'mainFrame')) {
        event.preventDefault()
        if (event.isMainFrame) send('blocked')
      }
    }
    page.on('will-frame-navigate', guard)
    page.on('will-redirect', guard)
    page.on('will-attach-webview', (event) => event.preventDefault())
    page.on('before-input-event', (event, key) => {
      if (key.type !== 'keyDown' || key.isComposing) return
      if (key.key === 'Escape' || ((key.control || key.meta) && key.key.toLowerCase() === 'w')) {
        event.preventDefault()
        send('dismiss')
      }
    })
    page.on('did-finish-load', () => {
      if (current !== entry) return
      if (!allowedRequest(target, page.getURL(), 'mainFrame')) return fail()
      entry.ready = true
      send('ready')
    })
    page.on('did-fail-load', (_event, code, _msg, _url, main) => {
      if (main && code !== -3) fail()
    })
    page.on('render-process-gone', fail)
    page.loadURL(target.href).catch(fail)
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
    const entry = current?.win === win && current.id === id ? current : null
    if (action === 'close') {
      if (entry || pending === id) close()
      return true
    }
    if (action === 'bounds' && entry) {
      if (!entry.ready || entry.page.isDestroyed()) return false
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
    if (action === 'hide' && entry) {
      entry.view.setVisible(false)
      entry.page.setAudioMuted(true)
      win.webContents.focus()
      return true
    }
    if (!win.isFocused() || busy) return false
    if (action === 'back' && entry) {
      if (entry.page.navigationHistory.canGoBack()) entry.page.navigationHistory.goBack()
      return true
    }
    if (action === 'reload' && entry) {
      entry.page.reload()
      return true
    }
    if (action === 'resume' && entry) {
      entry.page.setAudioMuted(false)
      return true
    }
    busy = true
    pending = id
    try {
      if (action === 'forget' && profileNames.includes(cmd.profile)) {
        const choice = await dialog.showMessageBox(win, {
          type: 'question',
          message: 'Forget the ' + cmd.profile + ' GitHub sign-in?',
          detail: 'This clears this Garden Office profile on this device, across all projects.',
          buttons: ['Cancel', 'Forget sign-in'],
          defaultId: 0,
          cancelId: 0,
        })
        if (choice.response !== 1 || pending !== id || !currentWindow()) return false
        const ses = stored(cmd.profile)
        if (current?.ses === ses) close()
        await ses.closeAllConnections()
        await ses.clearData()
        return true
      }
      const target = workspaceTarget(cmd.url, cmd.profile)
      if (!target || source.allows(target.href)) return false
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
      if (action !== 'open' || current) return false
      if (!(await verify())) return false
      attach(win, target, cmd.profile, id)
      return true
    } catch {
      if (current?.id === id) close()
      return false
    } finally {
      busy = false
      pending = undefined
    }
  }
  return { close, handle }
}
