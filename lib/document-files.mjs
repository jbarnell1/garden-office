import { constants } from 'node:fs'
import { lstat, open, readdir, realpath } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { same } from '../observer/hook-file.mjs'
import { documentKind, documentLimits, documentPath } from '../public/contracts-documents.js'

const windows = process.platform === 'win32'
const reserved = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i
const problem = (status) => Object.assign(new Error(status), { status })

// Names only, from the folder down. Git's own store is never a document.
export function insideFolder(root, wanted) {
  const path = relative(root, isAbsolute(wanted) ? resolve(wanted) : resolve(root, wanted))
  if (!path || isAbsolute(path)) throw problem('outside')
  const parts = path.split(sep)
  if (parts[0] === '..') throw problem('outside')
  if (
    parts.some(
      (part) =>
        part.toLowerCase() === '.git' ||
        (windows && (reserved.test(part) || /[. ]$|:/.test(part))),
    )
  )
    throw problem('unavailable')
  return parts
}

// The physical file has to be where its name says. A link anywhere on the
// way could lead out of the folder, so it isn't followed.
export async function readInside(root, wanted, limit) {
  const parts = insideFolder(root, wanted)
  const path = join(root, ...parts)
  try {
    const before = await lstat(path, { bigint: true })
    if (!before.isFile() || !same(await realpath(path), join(await realpath(root), ...parts)))
      throw problem('unavailable')
    if (before.size > BigInt(limit)) throw problem('tooLarge')
    const file = await open(
      path,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
    )
    try {
      const actual = await file.stat({ bigint: true })
      if (!actual.isFile() || actual.ino !== before.ino || actual.dev !== before.dev) throw problem('unavailable')
      const buffer = Buffer.alloc(Number(before.size) + 1)
      let length = 0
      while (length < buffer.length) {
        const { bytesRead } = await file.read(buffer, length, buffer.length - length)
        if (!bytesRead) break
        length += bytesRead
      }
      // Still being written. The next look gets all of it.
      if (length === buffer.length) throw problem('unavailable')
      return { path: parts.join('/'), bytes: buffer.subarray(0, length), at: Number(actual.mtimeMs) }
    } finally {
      await file.close()
    }
  } catch (error) {
    if (error.status) throw error
    throw problem(['ENOENT', 'ENOTDIR'].includes(error.code) ? 'missing' : 'unavailable')
  }
}

export async function readDocument(root, wanted) {
  const path = documentPath(wanted)
  if (!path) throw problem('unsupported')
  const kind = documentKind(path)
  const file = await readInside(root, path, documentLimits[kind])
  if (kind === 'picture') return { ...file, kind }
  try {
    return { ...file, kind, text: new TextDecoder('utf-8', { fatal: true }).decode(file.bytes) }
  } catch {
    throw problem('unsupported')
  }
}

// Dependencies and build output hold thousands of pages nobody here wrote.
const passed =
  /^(?:\.(?!claude$|codex$|github$|plans?$).*|node_modules|vendor|dist|build|out|target|coverage|venv|__pycache__|site-packages|licen[cs]es?)$/i
const budget = { entries: 6000, depth: 6, time: 2500 }

/** Names and dates of the pages in a folder, newest first. Nothing is opened. */
export async function findDocuments(root, signal, bounds = budget) {
  const rows = []
  const stop = Date.now() + bounds.time
  const queue = [{ dir: root, parts: [] }]
  let seen = 0,
    partial = false
  while (queue.length) {
    if (signal?.aborted || Date.now() > stop || seen > bounds.entries) {
      partial = true
      break
    }
    const { dir, parts } = queue.shift()
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
    seen += entries.length
    const files = []
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (passed.test(entry.name)) continue
        if (parts.length < bounds.depth)
          queue.push({ dir: join(dir, entry.name), parts: [...parts, entry.name] })
        else partial = true
      } else if (entry.isFile() && ['words', 'page'].includes(documentKind(entry.name))) files.push(entry.name)
    }
    for (const name of files.slice(0, 200)) {
      const path = [...parts, name].join('/')
      const info = documentPath(path) && (await lstat(join(dir, name)).catch(() => undefined))
      if (info?.isFile()) rows.push({ path, kind: documentKind(name), at: Math.round(info.mtimeMs) })
    }
  }
  rows.sort((a, b) => b.at - a.at || a.path.localeCompare(b.path))
  if (rows.length > documentLimits.rows) partial = true
  return { rows: rows.slice(0, documentLimits.rows), partial }
}
