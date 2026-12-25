import { readFile, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { localPath, same } from '../observer/hook-file.mjs'
import { identifyFolder } from './projects.mjs'

// An office links at most 32 folders. A longer list needs a person to choose.
export const gatherLimit = 32
const maxBytes = 256 * 1024
const hidden = /[\p{Cc}\p{Cs}\p{Bidi_Control}\uFFFD]/u
// Mac and Linux would read //server/share as an ordinary folder at the root.
const network = /^[\\/]{2}/

// VS Code workspace files are JSON with comments and trailing commas.
// Keep text inside strings intact and let JSON.parse reject everything else.
export function parseWorkspaceJson(text) {
  let out = ''
  let comma = -1
  let last = ''
  for (let i = 0; i < text.length; ) {
    const c = text[i]
    if (c === '"') {
      let end = i + 1
      while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1
      out += text.slice(i, end + 1)
      i = end + 1
      comma = -1
      last = c
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      if (end < 0) throw SyntaxError('Unfinished comment')
      i = end + 2
      out += ' '
    } else {
      if ((c === '}' || c === ']') && comma >= 0) out = out.slice(0, comma) + ' ' + out.slice(comma + 1)
      if (c === ',') comma = '{[,'.includes(last) ? -1 : out.length
      else if (!/\s/.test(c)) comma = -1
      if (!/\s/.test(c)) last = c
      out += c
      i++
    }
  }
  return JSON.parse(out)
}

// Only the folder list is used. Settings, tasks, launch entries and extension
// recommendations never leave this function. Remote folders are counted, not followed.
export async function workspaceFile(path) {
  const file = localPath(path)
  const info = await stat(file)
  if (!info.isFile() || info.size > maxBytes) throw Error('Unexpected workspace file')
  const data = parseWorkspaceJson((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
  if (!Array.isArray(data?.folders)) throw Error('No folders in this workspace file')
  const paths = []
  let skipped = 0
  for (const item of data.folders) {
    let folder
    try {
      if (typeof item?.path !== 'string' || !item.path || item.path.length > 2048) throw RangeError()
      if (hidden.test(item.path) || network.test(item.path)) throw RangeError()
      folder = localPath(resolve(dirname(file), item.path))
    } catch {
      skipped++
      continue
    }
    if (!paths.some((other) => same(other, folder))) paths.push(folder)
  }
  return { paths, skipped }
}

// Link folders the person selected or confirmed, one verified link at a time.
// A folder that moved or fails its check is reported and never replaced.
export async function linkFolders({ paths, main, connect, current }) {
  const result = { status: 'ok', added: 0, failed: 0 }
  for (const path of paths) {
    if (!current()) return { ...result, status: 'changed' }
    const folder = await identifyFolder(localPath(path)).catch(() => undefined)
    if (folder && same(folder.root, main)) continue
    const { status } = folder ? await connect(folder.root, true, current) : { status: 'invalid' }
    if (status === 'ok') result.added++
    else if (status === 'full') return { ...result, status: 'full' }
    else result.failed++
  }
  return result
}
