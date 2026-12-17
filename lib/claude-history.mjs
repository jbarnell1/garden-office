import { constants } from 'node:fs'
import { lstat, open, opendir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { digest } from '../observer/events.mjs'
import { checkedDirectory, same } from '../observer/hook-file.mjs'
import { threadId } from '../public/codex-link.js'
import { folderStamp, listClaude } from './claude.mjs'

// Claude Agent SDK session discovery uses a sanitized project key and
// bounded head/tail reads. The key is lossy, so also require exact cwd
// and sessionId metadata. Never search adjacent projects or worktrees.
const block = 64 * 1024
const configHome = () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
function projectKey(cwd) {
  const key = cwd.replace(/[^a-zA-Z0-9]/g, '-')
  if (key.length <= 200) return key
  let hash = 0
  for (let i = 0; i < cwd.length; i++) hash = (31 * hash + cwd.charCodeAt(i)) | 0
  return key.slice(0, 200) + '-' + Math.abs(hash).toString(36)
}

const privateFile = (s) =>
  s.isFile() &&
  s.nlink === 1n &&
  s.size > 0n &&
  s.size <= BigInt(Number.MAX_SAFE_INTEGER) &&
  (process.platform === 'win32' || (s.uid === BigInt(process.getuid()) && !(s.mode & 0o022n)))
const stamp = (s) => digest(...[s.dev, s.ino, s.size, s.birthtimeNs, s.ctimeNs, s.mtimeNs].map(String))
async function entries(dir, requested) {
  const files = new Map()
  let count = 0
  for await (const item of await opendir(dir)) {
    if (++count > 4096) throw RangeError()
    if (!/\.jsonl$/i.test(item.name)) continue
    const id = item.name.slice(0, -6).toLowerCase()
    if (!threadId(id) || (requested !== undefined && requested !== id)) continue
    const unique = !files.has(id) && item.isFile() && item.name === id + '.jsonl'
    files.set(id, unique ? join(dir, item.name) : null)
  }
  const candidates = []
  for (const [hostId, path] of files) {
    if (!path) continue
    const info = await lstat(path, { bigint: true }).catch(() => null)
    if (info && privateFile(info))
      candidates.push({ hostId, path, at: Number(info.mtimeMs), size: Number(info.size), stamp: stamp(info) })
  }
  return candidates.sort((a, b) => b.at - a.at || a.hostId.localeCompare(b.hostId)).slice(0, 96)
}

async function windowBytes(file, offset, length) {
  const bytes = Buffer.alloc(length)
  if ((await file.read(bytes, 0, length, offset)).bytesRead !== length) throw RangeError()
  return bytes
}
async function metadataLines(file, size) {
  if (size <= 2 * block) return await windowBytes(file, 0, size)
  const head = await windowBytes(file, 0, block)
  const tail = await windowBytes(file, size - block, block)
  const end = head.lastIndexOf(10)
  const start = tail.indexOf(10)
  if (end < 0 || start < 0) throw RangeError()
  return Buffer.concat([head.subarray(0, end + 1), tail.subarray(start + 1)])
}

// Project only top-level metadata. In particular, nested copies inside
// message content, tool results or snapshots cannot supply an identity
// or title. Never open any paths referenced by a record.
function describe(bytes, cwd, hostId) {
  let identified = false
  let title = ''
  for (const line of new TextDecoder('utf-8', { fatal: true }).decode(bytes).split('\n')) {
    if (!line.trim()) continue
    const row = JSON.parse(line)
    if (!row || typeof row.type !== 'string' || row.agentId || row.isSidechain || row.type === 'relocated')
      return
    if (row.sessionId !== undefined && row.sessionId !== hostId) return
    if (row.cwd !== undefined) {
      if (typeof row.cwd !== 'string' || !isAbsolute(row.cwd) || !same(row.cwd, cwd)) return
      if (row.sessionId === hostId && ['user', 'assistant', 'system'].includes(row.type)) identified = true
    }
    if (row.type === 'custom-title' && row.sessionId === hostId) title = row.customTitle
  }
  if (
    identified &&
    typeof title === 'string' &&
    title.length <= 160 &&
    !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(title)
  )
    return title.trim()
}

async function readTitle(card, cwd) {
  const { path, size, hostId } = card
  if (!same(await realpath(path), path)) return
  const file = await open(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  )
  try {
    const actual = await file.stat({ bigint: true })
    if (!privateFile(actual) || stamp(actual) !== card.stamp) return
    const bytes = await metadataLines(file, size)
    if (stamp(await file.stat({ bigint: true })) !== card.stamp) return
    return describe(bytes, cwd, hostId)
  } finally {
    await file.close()
  }
}

async function currentIds(query, cwd) {
  try {
    const live = await query(cwd)
    if (!Array.isArray(live)) return
    const ids = new Set()
    for (const row of live) {
      const id = row?.sessionId
      if (typeof id !== 'string' || !threadId(id.toLowerCase())) return
      ids.add(id.toLowerCase())
    }
    return ids
  } catch {
    // Failed or unrecognized status cannot establish that a writer left.
  }
}

// Server-only candidates. A clear status is a snapshot, never a writer
// lease. Recheck the directory and file stamp immediately before resume.
export async function claudeHistory(cwd, { home = configHome(), query = listClaude, hostId } = {}) {
  try {
    if (hostId !== undefined && !threadId(hostId)) return []
    if (!isAbsolute(cwd) || !isAbsolute(home) || !same(cwd, resolve(cwd))) return []
    await checkedDirectory(cwd)
    const project = await folderStamp(cwd)
    const projects = join(home, 'projects')
    const dir = join(projects, projectKey(cwd))
    for (const path of [home, projects, dir]) await checkedDirectory(path, false, true)
    const folder = await folderStamp(dir)
    const verified = []
    for (const card of await entries(dir, hostId)) {
      const title = await readTitle(card, cwd).catch(() => undefined)
      if (title !== undefined) verified.push({ ...card, title })
      if (verified.length >= 32) break
    }
    if (!verified.length) return []
    const current = await currentIds(query, cwd)
    const results = []
    for (const card of verified) {
      const info = await lstat(card.path, { bigint: true }).catch(() => null)
      if (!info || !privateFile(info) || stamp(info) !== card.stamp) continue
      const { hostId, title, at } = card
      results.push({
        hostId,
        title,
        at,
        stamp: digest(project, folder, card.stamp),
        readOnly: !current || current.has(hostId),
      })
    }
    await checkedDirectory(dir, false, true)
    await checkedDirectory(cwd)
    return (await folderStamp(cwd)) === project && (await folderStamp(dir)) === folder ? results : []
  } catch {
    return []
  }
}
