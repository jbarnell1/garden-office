// Electron runs a sandboxed preload as a plain script, without ESM imports.
const { contextBridge, ipcRenderer } = require('electron')

// The first feed can load before the main process commits a folder switch.
const active = new Promise((resolve) => ipcRenderer.once('garden:ready', () => resolve()))

contextBridge.exposeInMainWorld('gardenDesktop', {
  platform: process.platform,
  setGlass: (enabled) => ipcRenderer.invoke('garden:glass', enabled === true),
  chooseProject: () => ipcRenderer.invoke('garden:choose'),
  officeView: async (ids) => {
    await active
    return ipcRenderer.invoke('garden:view', ids)
  },
  projects: () => ipcRenderer.invoke('garden:projects'),
  visitProject: (key) => ipcRenderer.invoke('garden:visit', key),
  forgetProject: (key) => ipcRenderer.invoke('garden:forget', key),
  returnChat: (session) => ipcRenderer.invoke('garden:return-chat', session),
})

ipcRenderer.on('garden:material', (_event, enabled, requested, reduced) => {
  const state = document.documentElement.dataset
  state.glass = String(enabled)
  state.requestedGlass = String(requested)
  state.reducedTransparency = String(reduced)
  window.dispatchEvent(new Event('garden-material-change'))
})
