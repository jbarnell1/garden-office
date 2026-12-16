import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  powerMonitor,
  screen,
  session,
  shell,
} from 'electron'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { startServer } from '../server.mjs'
import { projectShelf, identifyFolder } from './projects.mjs'
import { readOfficeCounts } from './campus.mjs'
import { claudeCampus } from './claude.mjs'
import { startupChoices } from './startup.mjs'
import { readerMenu } from './reader.mjs'
import { signIn } from './codex-login.mjs'
import { placement, minimum, watchDisplay } from './placement.mjs'
import { companionController } from './companion.mjs'
import { sprout } from './sprout.mjs'
import { chooseNode, finderEnvironment, loginItem, windowsEnvironment } from './finder.mjs'
import { projectOptions } from '../lib/launch.mjs'
import { confirmLeaving, glassEnabled, launchPolicy, returnToChat } from './policy.mjs'

app.setName('Garden Office')
app.commandLine.appendSwitch('disable-background-networking')
app.enableSandbox()

const isMac = process.platform === 'darwin'
const packagedMac = isMac && app.isPackaged
const isWindows = process.platform === 'win32'
const titleStyle = isMac ? readFileSync(new URL('./title.css', import.meta.url), 'utf8') : undefined
const pendingClose = new Set()
const projects = projectShelf()
const claude = claudeCampus()
let startup
let configureReader
let companion
let exampleRoot
let active
let signing
let choosing = false
let returning = false
let quitting = false
let requestedGlass = true

function applyGlass() {
  const win = active?.win
  if (!win || win.isDestroyed() || !isMac) return false
  const reduced = nativeTheme.prefersReducedTransparency
  const on = glassEnabled(process.platform, requestedGlass, reduced)
  const item = Menu.getApplicationMenu()?.getMenuItemById('glass')
  if (item) {
    item.checked = on
    item.enabled = !reduced
  }
  win.setVibrancy(on ? 'sidebar' : null)
  win.setBackgroundColor(on ? '#00000000' : '#faf8f2')
  win.webContents.send('garden:material', on, requestedGlass, !!reduced)
  return on
}

function setGlass(enabled) {
  if (!isMac || !active) return false
  requestedGlass = enabled === true
  active.saveGlass(requestedGlass).catch(() => console.warn('Could not save the window material.'))
  return applyGlass()
}

function trusted(event) {
  return (
    active &&
    !active.win.isDestroyed() &&
    event.senderFrame &&
    event.sender === active.win.webContents &&
    event.senderFrame === event.sender.mainFrame &&
    active.allows(event.senderFrame.url)
  )
}

ipcMain.handle('garden:glass', (event, on) => (trusted(event) ? setGlass(on) : false))
ipcMain.handle('garden:companion', (event, on) =>
  trusted(event) && typeof on === 'boolean' ? companion.setSmall(on) : false,
)
ipcMain.handle('garden:attention', (event, rows, muted) =>
  trusted(event) ? companion.attention(rows, muted) : false,
)
ipcMain.handle('garden:listening', (event, page, enabled) =>
  trusted(event) ? companion.setListening(page, enabled) : false,
)
ipcMain.handle('garden:choose', (event) => (trusted(event) ? chooseProject() : false))
ipcMain.handle('garden:view', (event, ids) =>
  trusted(event) ? projects.view(ids, active.loadedCheckouts()) : undefined,
)
ipcMain.handle('garden:projects', (event) => (trusted(event) ? projects.list() : []))
ipcMain.handle(
  'garden:design',
  (event, region, floors) => !!(trusted(event) && active.folder && projects.design({ region, floors })),
)
ipcMain.handle('garden:campus', (event) => (trusted(event) ? projects.campus() : []))
const liveStudio = (event, page) => !quitting && trusted(event) && !!page && active.studio === page
ipcMain.handle('garden:codex-sign-in', (event, page) => (liveStudio(event, page) ? signInCodex() : false))
function leaveStudio() {
  signing?.abort()
  active.studio = undefined
  clearInterval(active.pulse)
  claude.clear()
}
ipcMain.handle('garden:claude-choice', async (event, page) => {
  if (!liveStudio(event, page) || !active.folder) return
  const saved = await startup.watch(active).catch(() => ({ unavailable: true }))
  if (!liveStudio(event, page)) return
  if (!active.startWatch) return saved
  active.startWatch = false
  return saved?.tree === null ? saved : { once: true, tree: null }
})
ipcMain.handle('garden:claude-save', async (event, page, choice) => {
  if (!liveStudio(event, page) || choosing || !active.folder) return false
  const request = (active.watchRequest = {})
  const current = () => liveStudio(event, page) && active.watchRequest === request
  try {
    return await startup.remember(active, choice, current)
  } catch {
    return false
  }
})
// Chromium can throttle hidden timers to once a minute. Send one wake-up
// only to a watching studio. Its existing feed and request checks still
// apply. No background rendering or host command runs in this timer.
ipcMain.handle('garden:claude-watching', (event, page, on) => {
  if (!liveStudio(event, page) || !active.folder || typeof on !== 'boolean') return
  clearInterval(active.pulse)
  const { win } = active
  if (on)
    active.pulse = setInterval(() => {
      if (!win.isDestroyed() && !win.isFocused()) win.webContents.send('garden:claude-check')
    }, 20000)
})
ipcMain.handle('garden:claude-campus', async (event, page) => {
  const current = () => liveStudio(event, page)
  if (!current() || choosing || returning) return
  choosing = true
  try {
    const answer = await dialog.showMessageBox(active.win, {
      type: 'question',
      message: 'Show Claude sessions across folders?',
      detail:
        'Run claude agents --json once on this computer. The map shows folder names and counts for one minute. Choose a building to review its full path before opening.',
      buttons: ['Cancel', 'Show campus'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    })
    if (answer.response === 1 && current()) return await claude.scan(current)
  } catch (error) {
    return { error: error.code === 'ENOENT' ? 'missing' : 'unavailable' }
  } finally {
    choosing = false
  }
})
ipcMain.handle('garden:claude-leave', (event, page) => {
  if (liveStudio(event, page)) claude.clear()
})
ipcMain.handle('garden:claude-visit', (event, page, key) =>
  liveStudio(event, page) && typeof key === 'string'
    ? chooseProject(key, () => liveStudio(event, page))
    : false,
)
let checkingOffices = false
ipcMain.handle('garden:check-offices', async (event) => {
  if (!trusted(event) || !active.folder || choosing || quitting || checkingOffices) return
  const source = active
  checkingOffices = true
  try {
    const rows = await projects.glance(readOfficeCounts)
    if (source === active && !choosing && trusted(event)) return rows
  } finally {
    checkingOffices = false
  }
})
ipcMain.handle('garden:forget', (event, key) => {
  if (!trusted(event) || choosing || !projects.forget(key)) return false
  companion.projectsChanged()
  return true
})
ipcMain.handle('garden:visit', (event, key) =>
  trusted(event) && typeof key === 'string' ? chooseProject(key) : false,
)
ipcMain.handle('garden:return-chat', async (event, session) => {
  if (!trusted(event) || quitting || choosing || returning) return 'unavailable'
  const source = active
  returning = true
  try {
    return await returnToChat({
      session,
      current: () => !quitting && active === source && trusted(event),
      resolveChat: source.resolveChat,
      confirm: async () => {
        const result = await dialog.showMessageBox(source.win, {
          type: 'question',
          message: 'Return to this chat in Codex?',
          detail:
            'Garden Office will verify the chat in this project and ask your system to open it. No message will be sent.',
          buttons: ['Cancel', 'Open in Codex'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        })
        return result.response === 1
      },
      open: (url) => shell.openExternal(url),
    })
  } finally {
    returning = false
  }
})
nativeTheme.on('updated', applyGlass)

function privateSession(allows) {
  const ses = session.fromPartition('garden-' + randomUUID(), { cache: false })
  ses.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: details.resourceType === 'subFrame' || !allows(details.url) })
  })
  ses.on('will-download', (event) => event.preventDefault())
  const mayCopy = (contents, permission, details) =>
    permission === 'clipboard-sanitized-write' &&
    details.isMainFrame &&
    !!contents &&
    allows(contents.getURL())
  ses.setPermissionCheckHandler(
    (contents, permission, _origin, details) => !!mayCopy(contents, permission, details),
  )
  ses.setPermissionRequestHandler((contents, permission, done, details) =>
    done(!!mayCopy(contents, permission, details)),
  )
  return ses
}

function closeServer(server) {
  const stop = Promise.resolve()
    .then(() => server.close())
    .catch(() => {
      console.warn('Could not close the local viewer cleanly.')
    })
  pendingClose.add(stop)
  stop.finally(() => pendingClose.delete(stop))
}

async function openProject(options, folder, startWatch = false) {
  const source = active
  const confirmed = active?.activeConversations() ?? 0
  if (confirmed && !confirmLeaving(active, dialog, true)) return false
  if (!folder && options.projectPath) folder = await identifyFolder(options.projectPath)
  const server = await startServer({
    ...options,
    exampleRoot,
    projectPath: folder?.root,
    native: true,
    port: 0,
  })
  if (quitting || source !== active) {
    closeServer(server)
    return false
  }
  let win
  try {
    const glass = isMac ? await server.readGlass() : false
    const allows = launchPolicy(server.url)
    win = new BrowserWindow({
      ...companion.nextWindow(),
      minWidth: minimum.width,
      minHeight: minimum.height,
      show: false,
      title: 'Garden Office',
      backgroundColor: '#faf8f2',
      autoHideMenuBar: !isMac,
      ...(isMac && { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 20 } }),
      webPreferences: {
        session: privateSession(allows),
        preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        webviewTag: false,
        devTools: false,
      },
    })
    win.on('close', (event) => {
      if (active?.win === win) {
        if (!quitting && !confirmLeaving(active, dialog)) return event.preventDefault()
        leaveStudio()
        companion.close()
      }
    })
    win.once('closed', () => {
      if (active?.win === win) active = undefined
      closeServer(server)
    })
    const page = win.webContents
    if (titleStyle)
      page.on('dom-ready', () => {
        page.insertCSS(titleStyle).catch(() => {
          if (!win.isDestroyed()) console.warn('Could not apply the Mac title bar.')
        })
      })
    page.setWindowOpenHandler(() => ({ action: 'deny' }))
    const pages = ['index.html', 'studio.html', ''].map((name) => server.url + name)
    page.on('will-navigate', (event) => {
      if (!pages.includes(event.url)) event.preventDefault()
    })
    page.on('will-redirect', (event) => event.preventDefault())
    page.on('will-attach-webview', (event) => event.preventDefault())
    const refreshDisplay = watchDisplay(win, screen, powerMonitor)
    function ready() {
      const studio = pages.includes(page.getURL())
      const generation = companion.attach(win, studio, !!folder)
      active.studio = studio ? generation : undefined
      page.send('garden:ready', generation)
      refreshDisplay()
      applyGlass()
    }
    page.on('did-start-navigation', (details) => {
      if (
        active?.win === win &&
        details.isMainFrame &&
        !details.isSameDocument &&
        pages.includes(details.url)
      ) {
        leaveStudio()
        companion.reset()
      }
    })
    page.on('render-process-gone', () => {
      if (active?.win === win) {
        leaveStudio()
        companion.reset()
      }
    })
    page.on('did-navigate', () => {
      if (active?.win === win) projects.view(null)
    })
    page.on('did-finish-load', () => {
      if (active?.win === win) ready()
    })
    await win.loadURL(server.url)
    if (quitting || source !== active || win.isDestroyed()) {
      if (!win.isDestroyed()) win.destroy()
      return false
    }
    // The original project remains interactive during loading. Do not drop
    // a newly started conversation without confirmation.
    if (active?.activeConversations() > confirmed && !confirmLeaving(active, dialog, true)) {
      win.destroy()
      return false
    }
    const previous = active?.win
    if (previous) leaveStudio()
    if (folder) projects.visit(folder)
    active = {
      win,
      startWatch,
      folder,
      allows,
      resolveChat: server.resolveChat,
      saveGlass: server.saveGlass,
      loadedCheckouts: server.loadedCheckouts,
      activeConversations: server.activeConversations,
      codexBinary: options.codex?.binary,
    }
    Menu.getApplicationMenu().getMenuItemById('codexSignIn').enabled = !!folder
    const item = Menu.getApplicationMenu().getMenuItemById('reader')
    item.enabled = !!folder
    const reopen = Menu.getApplicationMenu().getMenuItemById('reopen')
    if (reopen) {
      reopen.enabled = !!folder || reopen.checked
      if (folder && reopen.checked)
        await startup.reopen(folder).catch(() => {
          dialog.showErrorBox('Garden Office', 'Could not save the new startup project.')
        })
    }
    requestedGlass = glass
    ready()
    win.show()
    previous?.destroy()
    return true
  } catch (error) {
    if (!win) closeServer(server)
    else if (!win.isDestroyed()) win.destroy()
    throw error
  }
}

async function signInCodex() {
  if (signing || choosing || returning || quitting || !active?.folder) return false
  const source = active
  const job = new AbortController()
  signing = job
  const item = Menu.getApplicationMenu().getMenuItemById('codexSignIn')
  item.label = 'Cancel Codex sign-in'
  const task = signIn({ source, dialog, open: (url) => shell.openExternal(url), signal: job.signal })
  pendingClose.add(task)
  try {
    return await task
  } catch {
    if (!job.signal.aborted) dialog.showErrorBox('Garden Office', 'Could not start Codex sign-in.')
    return false
  } finally {
    pendingClose.delete(task)
    signing = undefined
    item.label = 'Sign in to Codex…'
  }
}

// Only a native menu command can request a reader. The web page cannot
// supply a path, turn on shared limits or initiate the connection.
async function changeReader() {
  if (choosing || returning || !active?.folder || quitting) return false
  choosing = true
  const source = active
  const current = () => !quitting && active === source && !source.win.isDestroyed()
  try {
    return await configureReader(source, current, (options) => openProject(options, source.folder))
  } catch {
    if (current())
      dialog.showErrorBox(
        'Garden Office',
        'Could not change the reader. Check the project and select a trusted native Codex CLI. If it was updated, choose it again.',
      )
    return false
  } finally {
    choosing = false
  }
}

async function nodeForHooks() {
  if (choosing || returning || !active || quitting) return
  const parent = active.win
  const current = () => active?.win === parent && !quitting && !parent.isDestroyed()
  choosing = true
  try {
    await chooseNode({ parent, dialog, current, expected: isWindows ? 'node.exe' : 'node' })
  } catch {
    if (current())
      dialog.showErrorBox(
        'Garden Office',
        'Choose a trusted native Node.js executable. Launch scripts and application bundles cannot generate hooks.',
      )
  } finally {
    choosing = false
  }
}

async function confirmFolder(path) {
  const result = await dialog.showMessageBox(active.win, {
    type: 'question',
    message: 'Open this project?',
    detail: 'Two folders have the same name. Check the location before switching.\n\n' + path,
    buttons: ['Cancel', 'Open folder'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  })
  return result.response === 1
}

async function chooseProject(key, fromClaude) {
  if (choosing || returning || !active || quitting) return false
  choosing = true
  try {
    let folder
    if (fromClaude) {
      folder = await claude.visit(
        key,
        async (path) => {
          const answer = await dialog.showMessageBox(active.win, {
            type: 'question',
            message: 'Open this folder and watch Claude here?',
            detail:
              path +
              '\n\nGarden Office will recheck this location and show active Claude sessions for this visit. Any connected reader will disconnect.',
            buttons: ['Cancel', 'Open and watch'],
            defaultId: 0,
            cancelId: 0,
            noLink: true,
          })
          return answer.response === 1
        },
        fromClaude,
      )
    } else if (key !== undefined) folder = await projects.reopen(key, confirmFolder)
    else {
      const result = await dialog.showOpenDialog(active.win, {
        title: 'Choose a Garden Office project',
        properties: ['openDirectory'],
      })
      if (result.canceled || !result.filePaths.length) return false
      folder = await identifyFolder(result.filePaths[0])
    }
    if (!folder || quitting || !active) return false
    // A new project never inherits the previous host reader, limits or storage.
    return await openProject({}, folder, !!fromClaude)
  } catch {
    if (!quitting)
      dialog.showErrorBox('Garden Office', 'Could not open this project. Choose a readable local folder.')
    return false
  } finally {
    choosing = false
  }
}

app.on('window-all-closed', () => app.quit())
app.on('before-quit', (event) => {
  if (!quitting && !confirmLeaving(active, dialog)) return event.preventDefault()
  quitting = true
  signing?.abort()
})
app.once('will-quit', (event) => {
  if (!pendingClose.size) return
  event.preventDefault()
  // All windows have already closed. Re-entering quit() during will-quit
  // can leave a background process alive on Windows.
  Promise.race([Promise.allSettled([...pendingClose]), delay(2000)]).finally(() => app.exit(0))
})

const menuTemplate = (tools) => [
  ...(isMac ? [{ role: 'appMenu' }] : []),
  {
    label: 'File',
    submenu: [
      { label: 'Open project…', accelerator: 'CmdOrCtrl+O', click: () => chooseProject() },
      ...(app.isPackaged
        ? [
            {
              id: 'reopen',
              label: 'Reopen last project on launch',
              type: 'checkbox',
              checked: startup.reopening(),
              async click(item) {
                try {
                  await startup.reopen(item.checked ? active?.folder : undefined)
                } catch {
                  dialog.showErrorBox('Garden Office', 'Could not save the startup project choice.')
                }
                item.checked = startup.reopening()
                item.enabled = !!active?.folder || item.checked
              },
            },
          ]
        : []),
      ...(isMac || isWindows ? [{ id: 'node', label: 'Node for hooks…', click: nodeForHooks }] : []),
      {
        id: 'codexSignIn',
        label: 'Sign in to Codex…',
        enabled: false,
        click: () => (signing ? signing.abort() : signInCodex()),
      },
      {
        id: 'reader',
        label: 'Codex reader…',
        accelerator: 'CmdOrCtrl+Shift+K',
        enabled: false,
        click: changeReader,
      },
      ...(packagedMac
        ? [
            loginItem(app, () =>
              dialog.showErrorBox(
                'Garden Office',
                'macOS could not confirm the change. Check System Settings → General → Login Items. Your organization may require an approved signed build.',
              ),
            ),
          ]
        : []),
      { role: isMac ? 'close' : 'quit' },
    ],
  },
  { role: 'editMenu' },
  {
    label: 'View',
    submenu: [
      ...tools,
      { type: 'separator' },
      ...(isMac
        ? [
            {
              label: 'Translucent edges',
              id: 'glass',
              type: 'checkbox',
              checked: requestedGlass,
              click: (item) => setGlass(item.checked),
            },
          ]
        : []),
      { role: 'resetZoom' },
      { role: 'zoomIn' },
      { role: 'zoomOut' },
      { id: 'fullscreen', role: 'togglefullscreen' },
    ],
  },
]
app
  .whenReady()
  .then(async () => {
    if (packagedMac) exampleRoot = await finderEnvironment(app.getPath('userData'))
    if (isWindows && app.isPackaged) exampleRoot = await windowsEnvironment(app.getPath('userData'))
    startup = startupChoices(app.getPath('userData'))
    companion = companionController({
      positions: placement(screen, app.getPath('userData')),
      menu: () => Menu.getApplicationMenu(),
      status: sprout({ testing: !app.isPackaged && !!process.env.GARDEN_CHECK_HOME }),
      busy: () => choosing || returning || quitting,
      otherOffices: () => projects.list().length > 1,
    })
    Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate(companion.viewItems)))
    const launch = projectOptions(process.argv)
    configureReader = readerMenu({ dialog, initial: launch.codex?.binary })
    let login = false
    if (packagedMac) {
      try {
        login = app.getLoginItemSettings().wasOpenedAtLogin
      } catch {
        // A managed installation can deny access to login settings.
        login = true
      }
    }
    const last = app.isPackaged && !login ? await startup.resolveLast(launch) : undefined
    return openProject(launch, last)
  })
  .catch(() => {
    if (!quitting)
      dialog.showErrorBox(
        'Garden Office',
        'Could not start the viewer. Check the project folder and local server.',
      )
    app.quit()
  })
