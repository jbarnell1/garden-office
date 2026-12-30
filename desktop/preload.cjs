// Electron runs a sandboxed preload as a plain script, without ESM imports.
const { contextBridge, ipcRenderer } = require('electron')

// The first feed can load before the main process commits a folder switch.
// Keep this document's generation private so a delayed update can't
// change the player menu in a later project or page.
let active = new Promise((resolve) => ipcRenderer.once('garden:ready', (_event, page) => resolve(page)))
let resting = false
const listeners = new Set()
ipcRenderer.on('garden:resting', (_event, on, page) => {
  if (typeof on !== 'boolean' || on === resting || (!on && !Number.isSafeInteger(page))) return
  resting = on
  active = Promise.resolve(on ? undefined : page)
  if (on) document.documentElement.dataset.cadence = 'pause'
  if (on) window.dispatchEvent(new Event('garden-cadence'))
  for (const notify of listeners) notify(on)
})

let approach,
  pendingApproach = false
ipcRenderer.on('garden:approach', () => {
  if (resting) return
  if (approach) approach()
  else pendingApproach = true
})

let homeVisit, pendingHomeVisit
ipcRenderer.on('garden:home-visit', (_, id) => {
  if (homeVisit) homeVisit(id)
  else pendingHomeVisit = id
})
const terminal = async (action, payload) => ipcRenderer.invoke('garden:terminal',await active,action,payload)
contextBridge.exposeInMainWorld('gardenDesktop', {
  terminal: {
    assets: () => terminal('assets'),
    list: () => terminal('list'),
    create: ({folder,cols,rows}) => terminal('create',{folder,cols,rows}),
    attach: (id) => terminal('attach',{id}),
    input: (id,data) => terminal('input',{id,data}),
    resize: (id,cols,rows) => terminal('resize',{id,cols,rows}),
    ack: (id,count) => terminal('ack',{id,count}),
    close: (id) => terminal('close',{id}),
    links: () => terminal('links'),
    subscribe: (notify) => {
      if (typeof notify !== 'function') return
      ipcRenderer.on('garden:terminal-data',async (_event,page,data) => {
        if (!resting && page && page === await active) notify(data)
      })
    },
  },
  platform: process.platform,
  onResting(callback) {
    if (typeof callback !== 'function') return
    listeners.add(callback)
    if (resting) callback(true)
    return () => listeners.delete(callback)
  },
  setGlass: (enabled) => ipcRenderer.invoke('garden:glass', enabled === true),
  setCompanion: async (on) => {
    return ipcRenderer.invoke('garden:companion', await active, on)
  },
  setListening: async (enabled) => {
    if (typeof enabled !== 'boolean') return false
    return ipcRenderer.invoke('garden:listening', await active, enabled)
  },
  attention: async (rows, muted) => {
    return ipcRenderer.invoke('garden:attention', await active, rows, muted)
  },
  chooseProject: () => ipcRenderer.invoke('garden:choose'),
  chooseWorkspace: async (remember = false) => {
    if (typeof remember !== 'boolean') return { status: 'invalid' }
    return ipcRenderer.invoke('garden:choose-workspace', await active, remember)
  },
  gatherFolders: async (kind) => {
    if (!['folders', 'file'].includes(kind)) return { status: 'invalid' }
    return ipcRenderer.invoke('garden:gather-folders', await active, kind)
  },
  disconnectWorkspace: async (id) => {
    if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) return { status: 'invalid' }
    return ipcRenderer.invoke('garden:disconnect-workspace', await active, id)
  },
  office: async () => ipcRenderer.invoke('garden:office', await active),
  intake: async (request) => ipcRenderer.invoke('garden:intake', await active, request),
  intakeAdvice: async (rows) => ipcRenderer.invoke('garden:intake-advice', await active, rows),
  nameOffice: async (name) => {
    if (typeof name !== 'string' || name.length > 160) return { status: 'invalid' }
    return ipcRenderer.invoke('garden:name-office', await active, name)
  },
  folderAccess: async (id, kind, on) => {
    if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id) || !['git', 'activity'].includes(kind))
      return { status: 'invalid' }
    return ipcRenderer.invoke('garden:folder-access', await active, id, kind, on === true)
  },
  signInCodex: async () => ipcRenderer.invoke('garden:codex-sign-in', await active),
  officeView: async (ids) => {
    return ipcRenderer.invoke('garden:view', await active, ids)
  },
  projects: () => ipcRenderer.invoke('garden:projects'),
  findOffice: async (query) => ipcRenderer.invoke('garden:find-office', await active, query),
  officeDesign: async (region, floors) => {
    return ipcRenderer.invoke('garden:design', await active, region, floors)
  },
  campus: () => ipcRenderer.invoke('garden:campus'),
  looks: async () => ipcRenderer.invoke('garden:looks', await active),
  claudeCampus: async () => ipcRenderer.invoke('garden:claude-campus', await active),
  leaveClaudeCampus: async () => ipcRenderer.invoke('garden:claude-leave', await active),
  visitClaude: async (key) => ipcRenderer.invoke('garden:claude-visit', await active, key),
  claudeChoice: async () => ipcRenderer.invoke('garden:claude-choice', await active),
  rememberClaude: async (choice) => ipcRenderer.invoke('garden:claude-save', await active, choice),
  watchingClaude: async (on) => ipcRenderer.invoke('garden:claude-watching', await active, on),
  checkOffices: () => ipcRenderer.invoke('garden:check-offices'),
  visitProject: (key, approach, person) => ipcRenderer.invoke('garden:visit', key, approach === true, person),
  onHomeVisit(callback) {
    if (typeof callback !== 'function') return
    homeVisit = callback
    if (pendingHomeVisit) callback(pendingHomeVisit)
    pendingHomeVisit = undefined
  },
  onApproach(callback) {
    if (typeof callback !== 'function') return
    approach = callback
    if (pendingApproach && !resting) approach()
    pendingApproach = false
  },
  forgetProject: (key) => ipcRenderer.invoke('garden:forget', key),
  sites: async () => ipcRenderer.invoke('garden:sites', await active),
  surface: (cmd) => {
    if (['open', 'external', 'forget'].includes(cmd?.action) && !navigator.userActivation.isActive)
      return Promise.resolve(false)
    return ipcRenderer.invoke('garden:surface', cmd)
  },
  onSurface: (callback) => {
    if (typeof callback === 'function')
      ipcRenderer.on('garden:surface-state', (_event, id, state, host) => callback(id, state, host))
  },
  returnChat: (session) => ipcRenderer.invoke('garden:return-chat', session),
})

ipcRenderer.on('garden:companion', (_event, small) => {
  document.documentElement.dataset.companion = String(small)
  window.dispatchEvent(new Event('garden-companion-change'))
})

ipcRenderer.on('garden:cadence', (_event, mode) => {
  if (resting || !document.documentElement || !['normal', 'reserve', 'pause'].includes(mode)) return
  document.documentElement.dataset.cadence = mode
  window.dispatchEvent(new Event('garden-cadence'))
})

ipcRenderer.on('garden:request', (_event, { id, personId }) => {
  window.dispatchEvent(new CustomEvent('garden-request', { detail: { id, personId } }))
})

ipcRenderer.on('garden:campus-check', () => window.dispatchEvent(new Event('garden-campus-check')))
ipcRenderer.on('garden:find-office', () => window.dispatchEvent(new Event('garden-find-office')))
ipcRenderer.on('garden:claude-check', () => window.dispatchEvent(new Event('garden-claude-check')))
ipcRenderer.on('garden:sound-stop', () => window.dispatchEvent(new Event('garden-sound-stop')))

ipcRenderer.on('garden:material', (_event, enabled, requested, reduced) => {
  const state = document.documentElement.dataset
  state.glass = String(enabled)
  state.requestedGlass = String(requested)
  state.reducedTransparency = String(reduced)
  window.dispatchEvent(new Event('garden-material-change'))
})
