import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { folderStamp } from '../lib/claude.mjs'
import { identifyFolder, sameFolder } from './projects.mjs'

// The only path kept is the last office, and only when the native menu
// item is checked. Watch choices are separate, keyed by opaque project ID.
export function startupChoices(directory) {
  const file = join(directory, 'garden-startup.json')
  function read() {
    try {
      const stat = lstatSync(file)
      if (!stat.isFile() || stat.size > 256 * 1024) throw Error('Unexpected startup file')
      const { last, watches } = JSON.parse(readFileSync(file, 'utf8'))
      return {
        last:
          typeof last?.root === 'string' && isAbsolute(last.root) && isOpaque(last.match) ? last : undefined,
        watches: Array.isArray(watches) ? watches : [],
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      return { watches: [] }
    }
  }
  function save(prefs) {
    const tmp = file + '.' + randomUUID()
    writeFileSync(tmp, JSON.stringify(prefs), { flag: 'wx', mode: 0o600 })
    try {
      renameSync(tmp, file)
    } catch (error) {
      unlinkSync(tmp)
      throw error
    }
  }
  function reopening() {
    try {
      return !!read().last
    } catch {
      return false
    }
  }
  async function resolveLast(launch) {
    if (launch.projectPath) return
    try {
      const { last } = read()
      if (!last) return
      const folder = await identifyFolder(last.root)
      if (folder.root === last.root && (await folderStamp(last.root)) === last.match) return folder
    } catch {
      // An unavailable or changed location always opens the welcome studio.
    }
  }
  async function reopen(folder) {
    const last = folder && { root: folder.root, match: await folderStamp(folder.root) }
    if (folder && !sameFolder(folder, await identifyFolder(folder.root))) throw Error('Project changed')
    save({ ...read(), last })
  }
  // A null tree means the project itself, even when linking worktrees
  // changes its displayed ID. A link must still be in the current feed.
  async function source(active, tree) {
    const { folder } = active
    if (!sameFolder(folder, await identifyFolder(folder.root))) return
    const path = tree === null ? folder.root : active.loadedCheckouts()?.find((row) => row.id === tree)?.path
    if (!path) return
    const candidate = await identifyFolder(path)
    if (candidate.root !== path) return
    return { root: await folderStamp(folder.root), match: await folderStamp(path) }
  }
  async function watch(active) {
    const item = read().watches.find((row) => row?.project === digest(active.folder.root))
    if (!item || (item.tree !== null && !isOpaque(item.tree))) return
    const stamps = await source(active, item.tree)
    if (!stamps || stamps.root !== item.root || stamps.match !== item.match) return { unavailable: true }
    return { tree: item.tree, names: item.names === true, match: item.match }
  }
  async function remember(active, choice, current) {
    const project = digest(active.folder.root)
    let next
    if (choice !== null) {
      if (
        !choice ||
        (choice.tree !== null && !isOpaque(choice.tree)) ||
        typeof choice.names !== 'boolean' ||
        Object.keys(choice).length !== 2
      )
        return false
      const { tree, names } = choice
      const stamps = await source(active, tree)
      if (!stamps) return false
      next = { project, tree, names, ...stamps }
    }
    if (!current()) return false
    const prefs = read()
    prefs.watches = prefs.watches.filter((row) => row?.project !== project)
    if (next) prefs.watches.push(next)
    save(prefs)
    return next ? { match: next.match } : true
  }
  return { reopening, resolveLast, reopen, watch, remember }
}
