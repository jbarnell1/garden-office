// Electron runs a sandboxed preload as a plain script, without ESM imports.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('gardenDesktop', {
  platform: process.platform,
  setGlass: (enabled) => ipcRenderer.invoke('garden:glass', enabled === true),
  chooseProject: () => ipcRenderer.invoke('garden:choose'),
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
