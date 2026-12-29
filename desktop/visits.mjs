import { startServer } from '../server.mjs'
import { identifyFolder, sameFolder, folderAddress as address } from './projects.mjs'

// Kept on the main-process side of the bridge. The isolated desktop checker
// supplies a synthetic conversation adapter at this boundary.
export const projectServer = { start: startServer }

export function retainedVisits() {
  const parked = new Map()
  const find = (folder) => folder && parked.get(address(folder))
  const owns = (visit) => !!visit && find(visit.folder) === visit
  function remove(visit) {
    if (owns(visit)) parked.delete(address(visit.folder))
  }
  const room = (target) => parked.size < 2 || owns(target)
  function keep(visit) {
    if (!visit.folder || !room() || find(visit.folder)) throw Error('Cannot keep another office open.')
    visit.resting = true
    visit.setResting(true)
    parked.set(address(visit.folder), visit)
    const { win } = visit
    win.webContents.setAudioMuted(true)
    win.webContents.send('garden:sound-stop')
    win.webContents.send('garden:resting', true)
    win.hide()
  }
  async function prepare(visit, folder, current) {
    const valid = () =>
      owns(visit) &&
      current() &&
      !visit.win.isDestroyed() &&
      !visit.win.webContents.isCrashed() &&
      visit.allows(visit.win.webContents.getURL())
    if (
      !valid() ||
      !sameFolder(visit.folder, folder) ||
      !sameFolder(visit.folder, await identifyFolder(folder.root)) ||
      !valid()
    )
      return false
    if ((await visit.setResting(false)) === false) return false
    if (valid()) return true
    if (owns(visit)) visit.setResting(true)
    return false
  }
  function closeAll() {
    for (const visit of parked.values()) {
      if (!visit.win.isDestroyed()) visit.win.destroy()
    }
    parked.clear()
  }
  return {
    room,
    find,
    owns,
    remove,
    keep,
    prepare,
    closeAll,
    folders: () => Array.from(parked.values(), (v) => v.folder),
    all: () => Array.from(parked.values()),
    count: () => Array.from(parked.values()).reduce((n, v) => n + v.activeConversations(), 0),
  }
}
