// Electron runs a sandboxed preload as a plain script, without ESM imports.
const { contextBridge, ipcRenderer } = require('electron')

// The first feed can load before the main process commits a folder switch.
// Keep this document's generation private so a delayed update can't
// change the player menu in a later project or page.
const active = new Promise((resolve) => ipcRenderer.once('garden:ready', (_event, page) => resolve(page)))

contextBridge.exposeInMainWorld('gardenDesktop', {
  platform: process.platform,
  setGlass: (enabled) => ipcRenderer.invoke('garden:glass', enabled === true),
  setCompanion: async (on) => {
    await active
    return ipcRenderer.invoke('garden:companion', on)
  },
  setListening: async (enabled) => {
    if (typeof enabled !== 'boolean') return false
    return ipcRenderer.invoke('garden:listening', await active, enabled)
  },
  attention: async (rows, muted) => {
    await active
    return ipcRenderer.invoke('garden:attention', rows, muted)
  },
  chooseProject: () => ipcRenderer.invoke('garden:choose'),
  signInCodex: async () => ipcRenderer.invoke('garden:codex-sign-in', await active),
  officeView: async (ids) => {
    await active
    return ipcRenderer.invoke('garden:view', ids)
  },
  projects: () => ipcRenderer.invoke('garden:projects'),
  officeDesign: async (region, floors) => {
    await active
    return ipcRenderer.invoke('garden:design', region, floors)
  },
  campus: () => ipcRenderer.invoke('garden:campus'),
  claudeCampus: async () => ipcRenderer.invoke('garden:claude-campus', await active),
  leaveClaudeCampus: async () => ipcRenderer.invoke('garden:claude-leave', await active),
  visitClaude: async (key) => ipcRenderer.invoke('garden:claude-visit', await active, key),
  claudeChoice: async () => ipcRenderer.invoke('garden:claude-choice', await active),
  rememberClaude: async (choice) => ipcRenderer.invoke('garden:claude-save', await active, choice),
  watchingClaude: async (on) => ipcRenderer.invoke('garden:claude-watching', await active, on),
  checkOffices: () => ipcRenderer.invoke('garden:check-offices'),
  visitProject: (key) => ipcRenderer.invoke('garden:visit', key),
  forgetProject: (key) => ipcRenderer.invoke('garden:forget', key),
  returnChat: (session) => ipcRenderer.invoke('garden:return-chat', session),
})

ipcRenderer.on('garden:companion', (_event, small) => {
  document.documentElement.dataset.companion = String(small)
  window.dispatchEvent(new Event('garden-companion-change'))
})

ipcRenderer.on('garden:cadence', (_event, mode) => {
  if (!document.documentElement || !['normal', 'reserve', 'pause'].includes(mode)) return
  document.documentElement.dataset.cadence = mode
  window.dispatchEvent(new Event('garden-cadence'))
})

ipcRenderer.on('garden:request', (_event, { id, personId }) => {
  window.dispatchEvent(new CustomEvent('garden-request', { detail: { id, personId } }))
})

ipcRenderer.on('garden:campus-check', () => window.dispatchEvent(new Event('garden-campus-check')))
ipcRenderer.on('garden:claude-check', () => window.dispatchEvent(new Event('garden-claude-check')))
ipcRenderer.on('garden:sound-stop', () => window.dispatchEvent(new Event('garden-sound-stop')))

ipcRenderer.on('garden:material', (_event, enabled, requested, reduced) => {
  const state = document.documentElement.dataset
  state.glass = String(enabled)
  state.requestedGlass = String(requested)
  state.reducedTransparency = String(reduced)
  window.dispatchEvent(new Event('garden-material-change'))
})
