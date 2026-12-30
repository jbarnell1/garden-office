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
import { projectServer, retainedVisits } from './visits.mjs'
import { projectShelf, identifyFolder, folderAddress, sameFolder } from './projects.mjs'
import { readOfficeCounts } from './campus.mjs'
import { claudeCampus } from './claude.mjs'
import { gatherLimit, linkFolders, workspaceFile } from './gather.mjs'
import { startupChoices } from './startup.mjs'
import { officeRegister } from './offices.mjs'
import { createIntake } from './intake.mjs'
import { intakeAdvisor } from './intake-advice.mjs'
import { terminalBroker } from './terminals.mjs'
import { terminalAsset } from './terminal-native.mjs'
import { readerMenu } from './reader.mjs'
import { signIn } from './codex-login.mjs'
import { placement, minimum, watchDisplay } from './placement.mjs'
import { companionController } from './companion.mjs'
import { sprout } from './sprout.mjs'
import { chooseNode, finderEnvironment, loginItem, welcomeFolder, windowsEnvironment } from './finder.mjs'
import { projectOptions } from '../lib/launch.mjs'
import { preferences } from '../lib/preferences.mjs'
import { digest } from '../observer/events.mjs'
import { isOpaque } from '../public/contracts-identity.js'
import { folderGrants } from '../public/contracts-office.js'
import { sites } from './sites.mjs'
import { workspaceController } from './workspace.mjs'
import { localPath } from '../observer/hook-file.mjs'
import {
  leavingBehind,
  leavingChoice,
  confirmForget,
  switchChoice,
  glassEnabled,
  launchPolicy,
  returnToChat,
  mayUse,
  officeRequest,
} from './policy.mjs'

app.setName('Garden Office')
app.commandLine.appendSwitch('disable-background-networking')
app.enableSandbox()

const isMac = process.platform === 'darwin'
const packagedMac = isMac && app.isPackaged
const isWindows = process.platform === 'win32'
const titleStyle = isMac ? readFileSync(new URL('./title.css', import.meta.url), 'utf8') : undefined
const pendingClose = new Set()
// Electron settles its data folder before the first window. The list of
// named offices is read there, on demand.
let register
const projects = projectShelf({
  list: () => register?.list() ?? [],
  find: (root) => register?.find(root),
  name: (...args) => register.name(...args),
  resolve: (root) => register.resolve(root),
  design: (...args) => register?.design(...args),
  left: (...args) => register?.left(...args),
  forget: (root) => register?.forget(root) ?? false,
})
const visits = retainedVisits()
let intake
const terminals = terminalBroker({dialog})
const inOffice = (folder) => {
  const visit = active?.folder && sameFolder(folder, active.folder) ? active : visits.find(folder)
  return visit?.folder && sameFolder(folder, visit.folder) ? visit : undefined
}
const workspace = workspaceController()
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
    !active.resting &&
    !quitting &&
    !active.win.isDestroyed() &&
    event.senderFrame &&
    event.sender === active.win.webContents &&
    event.senderFrame === event.sender.mainFrame &&
    active.allows(event.senderFrame.url)
  )
}

ipcMain.handle('garden:glass', (event, on) => (trusted(event) ? setGlass(on) : false))
ipcMain.handle('garden:companion', (event, page, on) =>
  liveStudio(event, page) && typeof on === 'boolean' ? companion.setSmall(on) : false,
)
ipcMain.handle('garden:attention', (event, page, rows, muted) =>
  liveStudio(event, page) ? companion.attention(rows, muted) : false,
)
ipcMain.handle('garden:listening', (event, page, enabled) =>
  trusted(event) ? companion.setListening(page, enabled) : false,
)
ipcMain.handle('garden:choose', (event) => (trusted(event) ? chooseProject() : false))
ipcMain.handle('garden:view', (event, page, ids) =>
  liveStudio(event, page) ? projects.view(ids, active.loadedCheckouts()) : undefined,
)
ipcMain.handle('garden:projects', (event) => (trusted(event) ? projects.list() : []))
ipcMain.handle(
  'garden:design',
  (event, page, region, floors) =>
    !!(liveStudio(event, page) && active.folder && projects.design({ region, floors })),
)
ipcMain.handle('garden:campus', (event) => (trusted(event) ? [...projects.campus(), projects.plot()] : []))
ipcMain.handle('garden:looks', async (event, page) => {
  if (!liveStudio(event, page)) return []
  const rows = await projects.looks()
  return liveStudio(event, page) ? rows : []
})
const liveStudio = (event, page) => !quitting && trusted(event) && !!page && active.studio === page
ipcMain.handle('garden:choose-workspace', async (event, page, remember) => {
  if (typeof remember !== 'boolean') return { status: 'invalid' }
  const source = active
  const current = () => source === active && liveStudio(event, page) && !!source.folder
  if (choosing || returning || !current() || !source.workspaces) return { status: 'unavailable' }
  choosing = true
  try {
    const result = await dialog.showOpenDialog(source.win, {
      title: remember ? 'Remember a conversation folder in this office' : 'Choose a folder for this visit',
      buttonLabel: remember ? 'Remember folder' : 'Use for this visit',
      properties: ['openDirectory'],
    })
    if (!current()) return { status: 'changed' }
    if (result.canceled || result.filePaths?.length !== 1) return { status: 'cancelled' }
    const folder = await identifyFolder(localPath(result.filePaths[0]))
    return await source.workspaces.connect(folder.root, remember, current)
  } catch {
    return { status: 'unavailable' }
  } finally {
    choosing = false
  }
})
// Bringing in existing work adds several folders to this office at once and
// remembers them. The page names the kind of picker, never a path.
ipcMain.handle('garden:gather-folders', async (event, page, kind) => {
  if (!['folders', 'file'].includes(kind)) return { status: 'invalid' }
  const source = active
  const current = () => source === active && liveStudio(event, page) && !!source.folder
  if (choosing || returning || !current() || !source.workspaces) return { status: 'unavailable' }
  choosing = true
  const fromFile = kind === 'file'
  try {
    const result = await dialog.showOpenDialog(source.win, {
      title: fromFile ? 'Choose a VS Code workspace file' : 'Add folders to this office',
      buttonLabel: fromFile ? 'Review folders' : 'Add folders',
      properties: fromFile ? ['openFile'] : ['openDirectory', 'multiSelections'],
      ...(fromFile && { filters: [{ name: 'VS Code workspace', extensions: ['code-workspace'] }] }),
    })
    if (!current()) return { status: 'changed' }
    if (result.canceled || !result.filePaths?.length) return { status: 'cancelled' }
    let paths = result.filePaths
    let skipped = 0
    if (fromFile) {
      ;({ paths, skipped } = await workspaceFile(paths[0]).catch(() => ({ paths: undefined, skipped: 0 })))
      if (!paths) return { status: 'unreadable' }
      if (!paths.length) return { status: 'ok', added: 0, failed: 0, skipped }
    }
    if (paths.length > gatherLimit) return { status: 'full', added: 0, failed: 0 }
    if (fromFile) {
      const answer = await dialog.showMessageBox(source.win, {
        type: 'question',
        message: paths.length === 1 ? 'Add this folder to the office?' : 'Add these folders to the office?',
        detail:
          paths.join('\n') +
          (skipped ? '\n\nSkipped ' + skipped + ' remote or unsupported entries.' : '') +
          '\n\nOnly the folder list is used. Settings and tasks in the file are ignored.',
        buttons: ['Cancel', paths.length === 1 ? 'Add folder' : 'Add folders'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (!current()) return { status: 'changed' }
      if (answer.response !== 1) return { status: 'cancelled' }
    }
    const linked = await linkFolders({
      paths,
      main: source.folder.root,
      connect: source.workspaces.connect,
      current,
    })
    return { ...linked, skipped }
  } catch {
    return { status: 'unavailable' }
  } finally {
    choosing = false
  }
})
ipcMain.handle('garden:disconnect-workspace', async (event, page, id) => {
  if (!isOpaque(id)) return { status: 'invalid' }
  const source = active
  const current = () => source === active && liveStudio(event, page) && !!source.folder
  if (choosing || returning || !current() || !source.workspaces) return { status: 'unavailable' }
  if (terminals.count(source.win,id)) return {status:'busy'}
  try {
    return await source.workspaces.disconnect(id, current)
  } catch {
    return { status: 'unavailable' }
  }
})
// A name keeps this office, with the folders already in it, after quitting.
ipcMain.handle('garden:name-office', async (event, page, name) => {
  if (typeof name !== 'string') return { status: 'invalid' }
  const source = active
  const current = () => source === active && liveStudio(event, page) && !!source.folder
  if (choosing || returning || !current()) return { status: 'unavailable' }
  try {
    const status = await projects.name(name, current)
    if (status !== 'ok') return { status }
    const row = projects.list()[0]
    companion.projectsChanged()
    // Folders are a second file. Say so if they could not be kept.
    const kept = name && source.workspaces ? await source.workspaces.keep(current) : undefined
    return { status, name: row.named ? row.name : '', ...(kept && { folders: kept.status === 'ok' }) }
  } catch {
    return { status: 'unavailable' }
  }
})
ipcMain.handle('garden:terminal', async (event, page, action, request) => {
  const source = active
  const current = () => active === source && liveStudio(event,page) && !!source.folder && !choosing && !returning
  if (!current()) return false
  try {
    const result = await terminals.handle(source, action, request, current)
    return current() && result
  } catch { return false }
})
const advise = intakeAdvisor({projects,dialog})
ipcMain.handle('garden:intake-advice', (event, page, rows) => {
  const source = active
  return advise(rows,source?.win,() => source === active && liveStudio(event,page) && !choosing && !returning && !quitting)
})
ipcMain.handle('garden:intake', async (event, page, request) => {
  const source = active
  const current = () => source === active && liveStudio(event, page) && !choosing && !returning
  if (!current() || !intake) return { status: 'unavailable' }
  try {
    const result = await intake(request, current)
    if (current()) return result
  } catch { /* No paths or raw provider errors travel over this bridge. */ }
  return { status: 'unavailable' }
})
ipcMain.handle('garden:office', (event, page) => {
  if (!liveStudio(event, page) || !active.folder) return
  const { name, named, folder } = projects.list()[0]
  return named ? { name, folder } : { name: '', folder: name }
})
// Holding a folder never implies reading its Git status or activity. Name the
// exact folder and what will be read. Taking either one back asks nothing.
const grantText = {
  git: {
    message: 'Check Git in this folder?',
    detail:
      'Your folder round will show its branch and how many files have changed. Conversations there can show you a patch to review. Garden Office never commits, fetches or changes files.',
    button: 'Check Git here',
  },
  activity: {
    message: 'Show agent activity from this folder?',
    detail:
      'Sessions that report through Garden Office hooks in this folder will take desks here, with their notes. Prompts and replies stay with the provider.',
    button: 'Show activity here',
  },
}
ipcMain.handle('garden:folder-access', async (event, page, id, kind, on) => {
  if (!isOpaque(id) || !folderGrants.includes(kind) || typeof on !== 'boolean') return { status: 'invalid' }
  const source = active
  const current = () => source === active && liveStudio(event, page) && !!source.folder
  if (choosing || returning || !current() || !source.workspaces) return { status: 'unavailable' }
  choosing = true
  try {
    if (on) {
      const path = await source.workspaces.describe(id)
      if (!path || !current()) return { status: 'changed' }
      const { message, detail, button } = grantText[kind]
      const answer = await dialog.showMessageBox(source.win, {
        type: 'question',
        message,
        detail: path + '\n\n' + detail,
        buttons: ['Cancel', button],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (!current()) return { status: 'changed' }
      if (answer.response !== 1) return { status: 'cancelled' }
    }
    return await source.workspaces.allow(id, kind, on, current)
  } catch {
    return { status: 'unavailable' }
  } finally {
    choosing = false
  }
})
ipcMain.handle('garden:find-office', async (event, page, query) => {
  const valid = () => liveStudio(event, page) && !choosing && active.folder
  if (!valid()) return []
  const source = active
  const hits = await projects.search(query, (folder, matches) => {
    const visit = sameFolder(source.folder, folder) ? source : visits.find(folder)
    return visit && sameFolder(folder, visit.folder) && visit.matchesDesk(matches)
  })
  return valid() && source === active ? hits : []
})
ipcMain.handle('garden:codex-sign-in', (event, page) => (liveStudio(event, page) ? signInCodex() : false))
function leaveStudio() {
  if (active) active.watchingClaude = false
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
  active.watchingClaude = on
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
    const rows = await projects.glance(readOfficeCounts, (folder) => {
      const visit = visits.find(folder)
      return visit?.resting && sameFolder(folder, visit.folder) ? visit.campusDesks() : []
    })
    if (source === active && !choosing && trusted(event)) return rows
  } finally {
    checkingOffices = false
  }
})
ipcMain.handle('garden:forget', (event, key) => {
  if (!trusted(event) || choosing || returning) return false
  const visit = visits.find(projects.folderFor(key))
  if (visit && !mayEndTerminals([visit])) return false
  if (visit && (!confirmForget(active, dialog, visit.folder) || !trusted(event))) return false
  if (!projects.forget(key)) return false
  intake?.forgetOffice(key)
  if (visit && visits.owns(visit)) visit.win.destroy()
  companion.projectsChanged()
  return true
})
ipcMain.handle('garden:visit', async (event, key, approach, person) => {
  if (!trusted(event) || typeof key !== 'string') return false
  const changed = await chooseProject(key)
  if (changed && isOpaque(person) && active?.studio &&
      projects.list().some((o) => o.active && o.key === key) && !active.win.isDestroyed())
    active.win.webContents.send('garden:home-visit',person)
  if (changed && approach === true && active?.studio && !active.win.isDestroyed())
    active.win.webContents.send('garden:approach')
  return changed
})
ipcMain.handle('garden:sites', (event, page) => (liveStudio(event, page) ? sites : []))
ipcMain.handle('garden:surface', (event, cmd) => {
  if (!trusted(event)) return false
  const source = active
  const transition = () => choosing || returning
  return workspace.handle(
    source,
    () => active === source && trusted(event) && (cmd?.action === 'close' || !transition()),
    cmd,
  )
})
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

function privateSession(allows, request) {
  const ses = session.fromPartition('garden-' + randomUUID(), { cache: false })
  ses.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: !request(details.url, details.resourceType) })
  })
  ses.on('will-download', (event) => event.preventDefault())
  const allowed = (contents, permission, details) =>
    mayUse(permission, {
      page: contents,
      mainFrame: details.isMainFrame,
      trusted: !!contents && allows(contents.getURL()),
      office: active?.studio && !active.win.isDestroyed() ? active.win.webContents : undefined,
      companion: companion.small,
    })
  ses.setPermissionCheckHandler(
    (contents, permission, _origin, details) => allowed(contents, permission, details),
  )
  ses.setPermissionRequestHandler((contents, permission, done, details) =>
    done(allowed(contents, permission, details)),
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

// Replies finish with the window out of the way. Opening it again, or anyone
// needing an answer, calls the closing off.
let finishing
function stopFinishing() {
  if (!finishing) return
  clearInterval(finishing.timer)
  const { win } = finishing
  finishing = undefined
  if (win.isDestroyed()) return
  win.setProgressBar(-1)
  win.off('restore', stopFinishing)
}
function finishThenQuit() {
  const { win } = active
  const check = () => {
    if (quitting || win.isDestroyed() || active?.win !== win) return stopFinishing()
    const left = leavingBehind([active, ...visits.all()])
    if (left.waiting) {
      stopFinishing()
      win.restore()
      win.flashFrame(true)
    } else if (!left.working) {
      stopFinishing()
      leave()
      app.quit()
    }
  }
  finishing = { win, timer: setInterval(check, 1000) }
  // Anything above zero and one shows a moving bar on the taskbar.
  win.setProgressBar(2)
  win.minimize()
  win.on('restore', stopFinishing)
}

function beginQuit() {
  if (quitting) return true
  if (active && !mayEndTerminals([active,...visits.all()])) return false
  if (finishing) stopFinishing()
  const choice = active ? leavingChoice([active, ...visits.all()], dialog) : 'close'
  if (choice === 'finish') finishThenQuit()
  if (choice !== 'close') return false
  leave()
  return true
}

function leave() {
  projects.leaving()
  workspace.close()
  quitting = true
  signing?.abort()
  visits.closeAll()
}

async function activate(visit, glass, departure) {
  const previous = active
  const { folder, win, resting } = visit
  // Commit in one turn. No await between detaching the previous visit,
  // revoking its native routes and showing the next trusted document.
  visits.remove(visit)
  if (previous) {
    workspace.close()
    leaveStudio()
    companion.reset()
    if (departure === 'keep') visits.keep(previous)
  }
  if (folder) projects.visit(folder, Date.now(), visits.folders())
  active = visit
  active.resting = false
  terminals.resume(win)
  Menu.getApplicationMenu().getMenuItemById('codexSignIn').enabled = !!folder
  Menu.getApplicationMenu().getMenuItemById('reader').enabled = !!folder
  requestedGlass = glass
  if (resting) win.webContents.setAudioMuted(false)
  visit.ready(resting)
  win.show()
  if (previous && departure !== 'keep') previous.win.destroy()
  // Remembering the office is a convenience. Never interrupt a visit for it.
  if (folder) await startup.visited(folder).catch(() => console.warn('Could not remember this office.'))
  return true
}

function mayEndTerminals(items) {
  const count = items.reduce((sum,item) => sum + terminals.count(item.win),0)
  return !count || dialog.showMessageBoxSync(active.win,{
    type:'question', message: count === 1 ? 'End the open terminal?' : 'End ' + count + ' open terminals?',
    detail:'Any running shell jobs in these panes will stop. External terminals will stay open.',
    buttons:['Cancel','End terminals'],defaultId:0,cancelId:0,noLink:true,
  }) === 1
}
async function openProject(options, folder, startWatch = false, switching = false) {
  const source = active
  if (!folder && options.projectPath) folder = await identifyFolder(options.projectPath)
  if (switching && source?.folder && folderAddress(source.folder) === folderAddress(folder)) return false
  const target = visits.find(folder)
  const current = () => !quitting && source === active
  const choice = () => {
    const canKeep = switching && source?.folder && source.studio && visits.room(target)
    if (source && terminals.count(source.win)) {
      if (canKeep) return 'keep'
      if (!mayEndTerminals([source])) return 'stay'
    }
    return switchChoice(source, dialog, canKeep)
  }
  if (target) {
    if (!switching) {
      dialog.showErrorBox(
        'Garden Office',
        'This office is already open. Return through the project menu to resume it.',
      )
      return false
    }
    const glass = isMac ? await target.readGlass() : false
    if (!current()) return false
    const confirmed = source.activeConversations()
    const departure = choice()
    if (departure === 'stay' || !current()) return false
    if (!(await visits.prepare(target, folder, current))) {
      if (current())
        dialog.showErrorBox(
          'Garden Office',
          'This office could not be verified. Check its folder or forget the shortcut to end the open connections.',
        )
      return false
    }
    // A fresh desk can open while the returning checkout is being checked.
    if (
      departure === 'close' &&
      source.activeConversations() > confirmed &&
      leavingChoice([source], dialog, true) !== 'close'
    ) {
      target.setResting(true)
      return false
    }
    return activate(target, glass, departure)
  }
  // Only a folder nobody has opened here before gets a landscape chosen for it.
  if (folder)
    await preferences(digest(folder.root))
      .begin(projects.plot().region)
      .catch(() => console.warn('Could not choose a landscape for this office.'))
  const server = await projectServer.start({
    ...options,
    exampleRoot,
    projectPath: folder?.root,
    native: true,
    terminalAsset,
    port: 0,
  })
  if (quitting || source !== active) {
    closeServer(server)
    return false
  }
  let win, visit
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
        session: privateSession(allows, officeRequest(server.url, server.holdsPage)),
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
      if (!quitting && visits.owns(visit)) return event.preventDefault()
      if (active?.win === win) {
        if (!beginQuit()) return event.preventDefault()
        leaveStudio()
        companion.close()
      }
    })
    win.once('closed', () => {
      terminals.dispose(win)
      if (active?.win === win) {
        workspace.close()
        active = undefined
      }
      visits.remove(visit)
      closeServer(server)
    })
    win.on('show', () => {
      if (visit?.resting) win.hide()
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
      if (visit?.resting || !pages.includes(event.url)) event.preventDefault()
    })
    page.on('will-redirect', (event) => event.preventDefault())
    page.on('will-attach-webview', (event) => event.preventDefault())
    const refreshDisplay = watchDisplay(win, screen, powerMonitor)
    function ready(restored = false) {
      const studio = pages.includes(page.getURL())
      const generation = companion.attach(win, studio, !!folder)
      active.studio = studio ? generation : undefined
      if (restored) page.send('garden:resting', false, generation)
      else page.send('garden:ready', generation)
      refreshDisplay()
      applyGlass()
    }
    page.on('did-start-navigation', (details) => {
      if (active?.win === win && details.isMainFrame && !details.isSameDocument) workspace.close()
      if (
        active?.win === win &&
        details.isMainFrame &&
        !details.isSameDocument &&
        pages.includes(details.url)
      ) {
        terminals.detach(win)
        leaveStudio()
        companion.reset()
      }
    })
    page.on('render-process-gone', () => {
      if (active?.win === win) workspace.close()
      if (visits.owns(visit)) {
        win.destroy()
        if (!quitting)
          dialog.showErrorBox(
            'Garden Office',
            'An inactive office stopped responding. Its connections have been closed.',
          )
        return
      }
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
    const departure = choice()
    if (departure === 'stay' || !current()) {
      win.destroy()
      return false
    }
    visit = {
      win,
      ready,
      startWatch,
      folder,
      allows,
      workspaces: server.workspaces,
      resolveChat: server.resolveChat,
      resolvePullFiles: server.resolvePullFiles,
      saveGlass: server.saveGlass,
      readGlass: server.readGlass,
      setResting: server.setResting,
      loadedCheckouts: server.loadedCheckouts,
      activeConversations: server.activeConversations,
      leaving: server.leaving,
      matchesDesk: server.matchesDesk,
      campusDesks: server.campusDesks,
      intakeDesks: server.intakeDesks,
      codexBinary: options.codex?.binary,
    }
    return activate(visit, glass, departure)
  } catch (error) {
    if (!win) closeServer(server)
    else if (!win.isDestroyed()) win.destroy()
    throw error
  }
}

async function signInCodex() {
  if (signing || choosing || returning || quitting || !active?.folder) return false
  const visit = active
  const source = { ...visit, activeConversations: () => visit.activeConversations() + visits.count() }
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
    return await openProject({}, folder, !!fromClaude, !fromClaude)
  } catch (error) {
    if (!quitting)
      dialog.showErrorBox(
        'Garden Office',
        error.office
          ? '“' + error.office + '” isn’t where it was. Its folder moved or was replaced. Open the folder from its new place and name it again.'
          : 'Could not open this project. Choose a readable local folder.',
      )
    return false
  } finally {
    choosing = false
  }
}

app.on('window-all-closed', () => app.quit())
app.on('before-quit', (event) => {
  if (!beginQuit()) event.preventDefault()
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
      {
        id: 'findOffice',
        label: 'Find project office…',
        accelerator: 'CmdOrCtrl+Shift+P',
        click: () => {
          if (!active?.studio || choosing || quitting || active.win.isDestroyed()) return
          companion.setSmall(false)
          active.win.webContents.send('garden:find-office')
        },
      },
      {
        id: 'reopen',
        label: 'Reopen last project on launch',
        type: 'checkbox',
        checked: startup.reopening(),
        async click(item) {
          try {
            await startup.reopen(item.checked, active?.folder)
          } catch {
            dialog.showErrorBox('Garden Office', 'Could not save the startup project choice.')
          }
          item.checked = startup.reopening()
        },
      },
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
    else if (isWindows && app.isPackaged) exampleRoot = await windowsEnvironment(app.getPath('userData'))
    else exampleRoot = await welcomeFolder(app.getPath('userData'))
    startup = startupChoices(app.getPath('userData'))
    register = officeRegister(app.getPath('userData'))
    intake = createIntake({
      projects, directory: app.getPath('userData'),
      desks(folder) {
        const visit = inOffice(folder)
        return visit?.intakeDesks(!!visit.watchingClaude) ?? []
      },
      workspaces: (folder) => inOffice(folder)?.workspaces,
    })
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
    const last = login ? undefined : await startup.resolveLast(launch)
    if (!last) return openProject(launch)
    // An office that no longer opens must not keep the app from starting.
    return openProject(launch, last).catch(() => {
      if (!quitting && !active) return openProject(launch)
    })
  })
  .catch(() => {
    if (!quitting)
      dialog.showErrorBox(
        'Garden Office',
        'Could not start the viewer. Check the project folder and local server.',
      )
    app.quit()
  })
