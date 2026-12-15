import { randomUUID } from 'node:crypto'
import { realpath, stat } from 'node:fs/promises'
import { basename } from 'node:path'

// Session-only addresses. No history file, directory watching or background reads.
export async function identifyFolder(path) {
  const root = await realpath(path)
  const info = await stat(root, { bigint: true })
  if (!info.isDirectory()) throw new Error('Expected a folder.')
  return { root, device: info.dev, file: info.ino }
}

const same = (a, b) => a.root === b.root && a.device === b.device && a.file === b.file
const commonName = (name) => name.normalize('NFC').toLowerCase()
export function projectShelf() {
  let entries = [],
    next = 0
  function visit(folder) {
    const previous = entries.find((e) => same(e.folder, folder))
    const name =
      basename(folder.root)
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '')
        .trim() || 'Project'
    entries = entries.filter((e) => e.folder.root !== folder.root)
    const others = entries.filter((e) => commonName(e.name) === commonName(name))
    let number = 1
    while (others.some((e) => e.number === number)) number++
    const entry = previous ?? { key: randomUUID(), name, number, folder, art: next++ % 3 }
    entries = [entry, ...entries].slice(0, 6)
  }
  function list() {
    return entries.map(({ key, name, number, art }, i) => ({
      key,
      name,
      number,
      art,
      active: i === 0,
      duplicate: entries.some((e) => e.key !== key && commonName(e.name) === commonName(name)),
    }))
  }
  function forget(key) {
    const index = entries.findIndex((e) => e.key === key)
    if (index <= 0) return false
    entries.splice(index, 1)
    return true
  }
  async function reopen(key, confirm) {
    const entry = entries.find((e) => e.key === key)
    if (!entry || entry === entries[0]) return
    if (
      entries.some((e) => e !== entry && commonName(e.name) === commonName(entry.name)) &&
      !(await confirm(entry.folder.root))
    )
      return
    const folder = await identifyFolder(entry.folder.root)
    if (!entries.includes(entry) || entry === entries[0]) return
    if (!same(folder, entry.folder)) throw new Error('This folder changed. Choose it again.')
    return folder
  }
  return { visit, list, forget, reopen }
}
