import { isAbsolute } from 'node:path'
import { isOpaque } from '../observer/events.mjs'
import { folderStamp } from '../lib/claude.mjs'
import { regionKey } from '../public/climate.js'
import { officeLimits, officeName, sameOfficeName } from '../public/contracts-office.js'
import { privateFile } from './private-file.mjs'
import { identifyFolder, sameFolder } from './projects.mjs'

const valid = (row) =>
  typeof row?.root === 'string' &&
  isAbsolute(row.root) &&
  isOpaque(row.match) &&
  !!row.name &&
  officeName(row.name) === row.name
const sketch = ({ region, floors } = {}) =>
  regionKey(region) && Number.isInteger(floors) && floors > 0 && floors <= 50
    ? { region: regionKey(region), floors }
    : undefined

// The moment someone left, tied to the checkouts they could see then.
const parting = (left, now = Date.now()) =>
  isOpaque(left?.scope) && Number.isSafeInteger(left.at) && left.at > 0 && left.at <= now
    ? { left: { scope: left.scope, at: left.at } }
    : undefined

// Naming an office is what keeps it. One private file holds each name, its
// folder and a stamp of that folder. People, desks and added folders already
// live with the office. A folder that was replaced never opens under the name.
export function officeRegister(directory) {
  const file = privateFile(directory, 'garden-offices.json')
  let rows
  function load() {
    if (rows) return rows
    const saved = file.read()?.offices ?? []
    if (!Array.isArray(saved) || saved.length > officeLimits.saved || !saved.every(valid))
      throw Error('Unexpected office list')
    return (rows = saved.map(({ root, match, name, left, ...row }) => ({
      root,
      match,
      name,
      ...sketch(row),
      ...parting(left),
    })))
  }
  // A damaged list must not hide the offices visited in this session.
  function list() {
    try {
      return load()
    } catch {
      return []
    }
  }
  function commit(next) {
    file.save({ offices: next })
    rows = next
  }
  const find = (root) => list().find((row) => row.root === root)

  async function name(folder, value, current = () => true) {
    const text = officeName(value)
    if (value && !text) return 'invalid'
    const match = await folderStamp(folder.root)
    if (!sameFolder(folder, await identifyFolder(folder.root)) || !current()) return 'changed'
    const others = load().filter((row) => row.root !== folder.root)
    if (!text) {
      if (others.length < rows.length) commit(others)
      return 'ok'
    }
    if (others.some((row) => sameOfficeName(row.name) === sameOfficeName(text))) return 'taken'
    if (others.length >= officeLimits.saved) return 'full'
    const before = find(folder.root)
    commit([{ ...sketch(before), ...parting(before?.left), root: folder.root, match, name: text }, ...others])
    return 'ok'
  }
  async function resolve(root) {
    const row = find(root)
    if (!row) return
    const folder = await identifyFolder(root)
    if (folder.root !== root || (await folderStamp(root)) !== row.match || find(root) !== row) return
    return folder
  }
  function design(root, value) {
    const row = find(root)
    const next = sketch(value)
    if (!row || !next || (row.region === next.region && row.floors === next.floors)) return
    commit(list().map((item) => (item === row ? { ...row, ...next } : item)))
  }
  // Leaving is a convenience for the next morning. It never blocks a goodbye.
  function left(root, value) {
    const row = find(root)
    const next = parting(value)
    if (!row || !next) return
    try {
      commit(list().map((item) => (item === row ? { ...row, ...next } : item)))
    } catch {
      console.warn('Could not remember when this office was left.')
    }
  }
  function forget(root) {
    if (!find(root)) return false
    commit(list().filter((row) => row.root !== root))
    return true
  }
  return { list, find, name, resolve, design, left, forget }
}
