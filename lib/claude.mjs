import { execFile } from 'node:child_process'
import { realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, resolve } from 'node:path'
import { promisify } from 'node:util'
import { digest, isOpaque, sessionKey } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { connectedPaths } from './checkout.mjs'

const run = promisify(execFile)
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const normalized = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p))

// Use the supported status command. No transcript or session-file access.
// The selected path is a connected source, never a browser-supplied path.
export async function listClaude(path, execute = run) {
  const args = ['agents', '--json']
  if (path !== undefined) {
    if (!isAbsolute(path)) throw new RangeError('Choose a local folder.')
    args.push('--cwd', path)
  }
  const { stdout } = await execute('claude', args, {
    cwd: homedir(),
    timeout: 8000,
    windowsHide: true,
    maxBuffer: 2 * 1024 * 1024,
    env: { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1' },
  })
  return JSON.parse(stdout)
}

function activity(row) {
  if (row.kind === 'background') {
    if (row.state === 'blocked') return 'waiting'
    if (row.state === 'working') return row.status === 'waiting' ? 'waiting' : 'working'
    if (row.state === 'done' && row.status === 'idle') return 'idle'
  } else if (row.kind === 'interactive') {
    if (row.status === 'waiting') return 'waiting'
    if (row.status === 'busy') return 'working'
    if (row.status === 'idle') return 'idle'
  }
}

// --cwd also includes nested projects. Check exact directories independently,
// before deriving the same opaque session key used by the observer hooks.
export function claudeSessions(rows, path, project, { names = false, limit = 50 } = {}) {
  if (!Array.isArray(rows)) throw Error('Unsupported listing')
  const result = new Map()
  const signatures = new Map()
  for (const row of rows) {
    if (typeof row?.cwd !== 'string' || !isAbsolute(row.cwd) || normalized(row.cwd) !== normalized(path))
      continue
    if (typeof row.sessionId !== 'string' || !uuid.test(row.sessionId)) continue
    const session = sessionKey(project, 'claude', row.sessionId)
    const type = activity(row)
    if (!session || result.get(session) === null) continue
    const request =
      type === 'waiting' &&
      row.status === 'waiting' &&
      (row.waitingFor === 'permission prompt'
        ? 'permission'
        : row.waitingFor === 'input needed'
          ? 'question'
          : null)
    const item = { session, type, kind: row.kind, ...(request && { request }) }
    if (names && typeof row.name === 'string') {
      const name = row.name
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
      if (name) item.name = Array.from(name).slice(0, 32).join('')
    }
    // A session can be visible twice while being attached. Never pick a winner
    // between contradictory readings or two processes sharing one identity.
    // Process metadata stays in this comparison and never enters the feed.
    const signature = JSON.stringify([type, row.kind, request, row.pid, row.startedAt, item.name])
    if (!type || (signatures.has(session) && signatures.get(session) !== signature)) {
      result.set(session, null)
      continue
    }
    signatures.set(session, signature)
    result.set(session, item)
  }
  return [...result.values()].filter(Boolean).slice(0, limit)
}

// Only the digest travels to the desktop renderer. Replacing a folder
// under the same name cannot transfer a remembered watch.
export async function folderStamp(path) {
  const info = await stat(path, { bigint: true })
  if (!info.isDirectory()) throw new RangeError('Expected a directory.')
  return digest(normalized(path), String(info.dev), String(info.ino), String(info.birthtimeNs))
}

async function source(connections, tree) {
  const [path] = await connectedPaths(connections, [tree])
  const canonical = await realpath(path)
  if (normalized(canonical) !== normalized(path)) throw new RangeError('Checkout changed')
  return canonical
}

export async function readClaude(connections, body, query = listClaude) {
  if (
    !body ||
    (body.tree !== null && !isOpaque(body.tree)) ||
    ('names' in body && typeof body.names !== 'boolean') ||
    ('match' in body && !isOpaque(body.match)) ||
    Object.keys(body).some((key) => !['tree', 'names', 'match'].includes(key))
  )
    throw new RangeError('Choose a checkout.')
  const path = await source(connections, body.tree)
  const stamp = await folderStamp(path)
  if (body.match && stamp !== body.match) return { status: 'changed' }
  const project = await projectKey(path)
  try {
    const raw = await query(path)
    if ((await source(connections, body.tree)) !== path || (await folderStamp(path)) !== stamp)
      return { status: 'changed' }
    return { status: 'ok', rows: claudeSessions(raw, path, project, { names: body.names }) }
  } catch (err) {
    return { status: err?.code === 'ENOENT' ? 'missing' : 'unavailable' }
  }
}
