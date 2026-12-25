import { execFile } from 'node:child_process'
import { access, constants, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify, stripVTControlCharacters } from 'node:util'
import { digest } from '../observer/events.mjs'
import { lookupEnv, workEnv } from './claude-env.mjs'

const run = promisify(execFile)
const inside = (root, file) => {
  const part = relative(root, file)
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep)
}

// Resolve before setting the child cwd. In particular, never let Windows
// search a checkout for a same-named executable, or launch a .cmd via a shell.
export async function findClaude(paths, search = process.env.PATH) {
  const binary = process.platform === 'win32' ? 'claude.exe' : 'claude'
  for (const dir of (search || '').split(delimiter)) {
    if (!isAbsolute(dir) || dir.startsWith('\\\\') || paths.some((path) => inside(path, dir))) continue
    const file = await realpath(join(dir, binary)).catch(() => null)
    if (!file || file.startsWith('\\\\') || paths.some((path) => inside(path, file))) continue
    if (process.platform === 'win32' && !/\.exe$/i.test(file)) continue
    const info = await stat(file, { bigint: true }).catch(() => null)
    if (
      !info?.isFile() ||
      !(await access(file, constants.X_OK).then(
        () => true,
        () => false,
      ))
    )
      continue
    const stamp = digest(file, ...[info.dev, info.ino, info.size, info.mtimeNs].map(String))
    return { file, stamp, run: (args, cwd, signal) => execute(file, args, cwd, signal) }
  }
}

// Tests exercise this exact subprocess boundary with a disposable stand-in.
export function execute(file, args, cwd = homedir(), signal) {
  signal?.throwIfAborted()
  const task = run(file, args, {
    cwd,
    signal,
    shell: false,
    windowsHide: true,
    timeout: 15000,
    maxBuffer: 2 * 1024 * 1024,
    env: args.includes('--bg') ? workEnv() : lookupEnv(),
  })
  task.child.stdin?.end()
  return task
}

export async function listBackground(cli, path, signal) {
  const { stdout } = await cli.run(['agents', '--json', '--all', '--cwd', path], undefined, signal)
  const rows = JSON.parse(stdout)
  if (!Array.isArray(rows)) throw Error('Unsupported session list')
  return rows
}

export function backgroundId({ stdout, stderr = '' }) {
  const output = stripVTControlCharacters(stdout + '\n' + stderr).trim()
  if (/^\s*note:/im.test(output)) return 'copy'
  if (/^[a-f0-9]{8}$/.test(output)) return output
  const lines = [...output.matchAll(/^[ \t]*backgrounded · ([a-f0-9]{8})(?: · .*)?[ \t]*\r?$/gm)]
  return lines.length === 1 ? lines[0][1] : undefined
}

export function identify(rows, id) {
  const matches = rows.filter((row) => row?.id === id)
  const [row] = matches
  if (
    matches.length !== 1 ||
    row.kind !== 'background' ||
    typeof row.cwd !== 'string' ||
    !isAbsolute(row.cwd) ||
    /[\p{Cc}\p{Bidi_Control}\uFFFD]/u.test(row.cwd) ||
    typeof row.sessionId !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row.sessionId) ||
    !Number.isSafeInteger(row.startedAt) ||
    row.startedAt < 1 ||
    row.startedAt > Date.now() + 2000 ||
    rows.some(
      (other) =>
        other !== row &&
        typeof other?.sessionId === 'string' &&
        other.sessionId.toLowerCase() === row.sessionId,
    )
  )
    return
  let type
  if (row.state === 'blocked' || row.status === 'waiting' || row.waitingFor) type = 'waiting'
  else if (row.state === 'working' || row.status === 'busy') type = 'working'
  else if (row.state === 'done' && (!('status' in row) || row.status === 'idle')) type = 'idle'
  else if (['stopped', 'failed'].includes(row.state)) type = 'end'
  if (type) return { id, uuid: row.sessionId, startedAt: row.startedAt, cwd: resolve(row.cwd), type }
}

// logs is terminal output, never a trusted assistant message or HTML.
export function tail(stdout) {
  const lines = stripVTControlCharacters(stdout)
    .split(/[\r\n]+/)
    .map((line) => line.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim())
    .filter(Boolean)
  return Array.from(lines.slice(-3).join('\n')).slice(-360).join('')
}
