import { watchRequests } from './attention.mjs'

// Own a single active window. Resizing it keeps playback, WebGL resources,
// polling and the document's private session intact.
export function companionController({
  positions,
  menu,
  status,
  busy,
  otherOffices = () => false,
  platform = process.platform,
}) {
  let win, studio, project, restoreMaximized
  let small = false
  let pin = false
  let alerts = false
  let supported = status.supported
  let trayGeneration = 0
  let page = 0
  let listening = false

  function available() {
    return !!win && !win.isDestroyed() && !busy()
  }
  function focus() {
    if (!available()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }

  const watcher = watchRequests({
    changed: refresh,
    canNotify: () => alerts && available() && !win.isFocused(),
    notify: (click) =>
      status.notify(click, () => {
        supported = alerts = false
        refresh()
      }),
    open(row) {
      if (!available() || !project || !studio) return
      setSmall(false)
      focus()
      win.webContents.send('garden:request', row)
    },
  })

  // On Windows the usual level is also tucked behind the taskbar, which can
  // take the window off the top again. This one stays.
  function keepOnTop(on) {
    if (on && platform === 'win32') win.setAlwaysOnTop(true, 'pop-up-menu')
    else win.setAlwaysOnTop(on)
  }

  function setSmall(on) {
    if (!available() || !studio || win.isFullScreen() || on === small) return small
    if (win.isMinimized()) win.restore()
    positions.capture(win, small)
    if (on) restoreMaximized = win.isMaximized()
    small = on
    keepOnTop(small && pin)
    win.setFullScreenable(!small)
    positions.change(win, small)
    if (!small && restoreMaximized) win.maximize()
    win.webContents.send('garden:companion', small)
    refresh()
    return small
  }

  function choices() {
    return [
      {
        id: 'visitWaiting',
        label: watcher.count > 1 ? 'Visit next of ' + watcher.count + ' waiting desks' : 'Visit waiting desk',
        enabled: watcher.count > 0,
        click: watcher.first,
      },
      {
        id: 'checkOffices',
        label: 'Check other offices…',
        enabled: !!(studio && project && otherOffices()),
        click: () => {
          if (!available() || !studio || !project || !otherOffices()) return
          setSmall(false)
          focus()
          // Only the foreground map can initiate a check. Neither its
          // project names nor the resulting counts belong in this menu.
          win.webContents.send('garden:campus-check')
        },
      },
      {
        id: 'companion',
        label: 'Companion view',
        type: 'checkbox',
        checked: small,
        enabled: !!studio && !win?.isFullScreen(),
        click: () => {
          setSmall(!small)
          focus()
        },
      },
      {
        id: 'pin',
        label: 'Keep companion on top',
        type: 'checkbox',
        checked: pin,
        enabled: !!studio,
        click: () => {
          if (!available() || !studio) return
          pin = !pin
          if (small) keepOnTop(pin)
          refresh()
        },
      },
      {
        id: 'notify',
        label: supported ? 'Notify for this project' : 'Notifications unavailable',
        type: 'checkbox',
        checked: alerts,
        enabled: !!(studio && project && supported && (alerts || watcher.connected)),
        click: () => {
          if (!available() || !studio || !project || !supported || !(alerts || watcher.connected)) return
          alerts = !alerts
          if (!alerts) watcher.cancel()
          refresh()
        },
      },
    ]
  }

  function refresh() {
    const items = choices()
    const appMenu = menu()
    for (const { id, checked, enabled, label } of items) {
      const item = appMenu?.getMenuItemById(id)
      if (!item) continue
      if (checked !== undefined) item.checked = checked
      item.enabled = enabled
      item.label = label
    }
    const fullscreen = appMenu?.getMenuItemById('fullscreen')
    if (fullscreen) fullscreen.enabled = !small
    // Tray only. A listener can silence the player without restoring the
    // office, even when a project picker is open. Never start playback.
    if (listening)
      items.push({
        id: 'mutePlayer',
        label: 'Mute player',
        click() {
          if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
          listening = false
          win.webContents.send('garden:sound-stop')
          refresh()
        },
      })
    const generation = ++trayGeneration
    const guarded = items
      .filter((item) => item.id !== 'visitWaiting' || watcher.count)
      .filter((item) => item.id !== 'checkOffices' || item.enabled)
      .map((item) => ({
        ...item,
        click: () => {
          if (trayGeneration === generation) item.click()
        },
      }))
    status.update(watcher.count, [
      { label: 'Show Garden Office', click: focus },
      { type: 'separator' },
      ...guarded,
      { type: 'separator' },
      { role: 'quit' },
    ])
  }

  // Invalidate links as navigation starts. A reload or different project
  // must never inherit the old notification subscription.
  function reset() {
    listening = alerts = false
    if (small && win && !win.isDestroyed()) {
      positions.capture(win, true)
      win.setAlwaysOnTop(false)
      win.setFullScreenable(true)
      positions.change(win, false)
      if (restoreMaximized) win.maximize()
    }
    small = studio = project = false
    watcher.reset()
    refresh()
  }
  function attach(target, isStudio, explicit) {
    listening = false
    page++
    if (win !== target) {
      win?.removeListener('enter-full-screen', refresh)
      win?.removeListener('leave-full-screen', refresh)
      win = target
      small = alerts = false
      watcher.reset()
      win.on('enter-full-screen', refresh)
      win.on('leave-full-screen', refresh)
    }
    studio = isStudio
    project = explicit
    win.webContents.send('garden:companion', small)
    refresh()
    return page
  }
  function setListening(source, enabled) {
    if (!studio || source !== page || typeof enabled !== 'boolean') return false
    if (listening !== enabled) {
      listening = enabled
      refresh()
    }
    return true
  }
  function savePosition() {
    if (win) positions.capture(win, small)
  }
  status.onActivate(focus)
  const accelerators = {
    visitWaiting: 'CmdOrCtrl+Shift+J',
    checkOffices: 'CmdOrCtrl+Shift+L',
    companion: 'CmdOrCtrl+Shift+M',
  }
  const viewItems = choices().map((item) =>
    accelerators[item.id] ? { ...item, accelerator: accelerators[item.id] } : item,
  )
  return {
    viewItems,
    projectsChanged: refresh,
    setSmall,
    get small() {
      return small
    },
    setListening,
    attention: (rows, muted) => !!(studio && project && watcher.update(rows, muted)),
    attach,
    reset,
    nextWindow() {
      savePosition()
      return positions.bounds()
    },
    close() {
      savePosition()
      positions.save()
      win = undefined
      reset()
      status.destroy()
    },
  }
}
