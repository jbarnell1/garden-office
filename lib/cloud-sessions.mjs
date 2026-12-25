import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { isOpaque } from '../observer/events.mjs'
import { cloudId, cloudLimits, cloudList, cloudName } from '../public/contracts-cloud.js'
import { checkedText } from './conversation-state.mjs'
import { supportedClaudeVersion } from './conversation-claude.mjs'
import { workEnv } from './claude-env.mjs'

const allowed = { list: [], add: ['link', 'name'], remove: ['id'], send: ['id', 'text'] }

// The message goes in over stdin. Only a checked session ID is an argument.
function deliver(file, id, text, signal) {
  return new Promise((done) => {
    const child = execFile(
      file,
      ['--print', '--cloud', id, '--output-format', 'json'],
      {
        cwd: homedir(),
        env: workEnv(),
        shell: false,
        windowsHide: true,
        timeout: 60000,
        maxBuffer: 1024 * 1024,
        signal,
      },
      (error, stdout) => done({ code: error ? error.code : 0, stdout }),
    )
    child.stdin.on('error', () => {})
    child.stdin.end(text)
  })
}
const version = (file, signal) =>
  new Promise((done) =>
    execFile(
      file,
      ['--version'],
      { cwd: homedir(), env: workEnv(), shell: false, windowsHide: true, timeout: 15000, signal },
      (error, out) => done(!error && supportedClaudeVersion(out)),
    ),
  )

// Claude Code queues the message and leaves. Only its own "ok" counts as sent.
// Anything cut short may still have arrived, so nobody is told to try again.
export function sendResult({ code, stdout }) {
  let reply
  try {
    reply = JSON.parse(stdout)
  } catch {
    return Number.isInteger(code) && code !== 0 && !stdout.trim() ? 'refused' : 'uncertain'
  }
  if (reply?.ok === true) return 'sent'
  if (reply?.ok !== false || typeof reply.error !== 'string') return 'uncertain'
  if (/not found|invalid session/i.test(reply.error)) return 'missing'
  return /archived/i.test(reply.error) ? 'archived' : 'refused'
}

/** Cloud sessions saved for one project's office. */
export function cloudSessions(project, { find, run = deliver, check = version }) {
  if (!isOpaque(project)) throw Error('Bad project')
  const folder = join(process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'), 'cloud')
  const path = join(folder, project + '.json')
  const sending = new Set()
  let queue = Promise.resolve()

  async function load() {
    try {
      return cloudList(JSON.parse(await readFile(path, 'utf8')).sessions)
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
  }
  function change(edit) {
    const next = queue.then(async () => {
      const rows = edit(await load())
      if (!rows) return
      const temporary = path + '.' + randomUUID()
      await mkdir(folder, { recursive: true, mode: 0o700 })
      await writeFile(temporary, JSON.stringify({ sessions: rows }), { mode: 0o600, flag: 'wx' })
      await rename(temporary, path)
      return rows
    })
    queue = next.catch(() => {})
    return next
  }

  return {
    async request(body, signal) {
      const { action, ...rest } = body ?? {}
      if (typeof action !== 'string' || !Object.hasOwn(allowed, action)) throw RangeError()
      if (Object.keys(rest).some((key) => !allowed[action].includes(key))) throw RangeError()
      if (action === 'list') {
        await queue
        return { status: 'ok', rows: await load() }
      }
      if (action === 'add') {
        const id = cloudId(rest.link)
        if (!id) return { status: 'unreadable' }
        const row = { id, name: cloudName(rest.name) || 'Cloud session', at: Date.now() }
        const rows = await change((saved) => {
          const others = saved.filter((r) => r.id !== id)
          return others.length < cloudLimits.saved && [...others, row]
        })
        return rows ? { status: 'ok', rows } : { status: 'full' }
      }
      const id = cloudId(rest.id)
      if (!id || id !== rest.id) throw RangeError()
      if (action === 'remove')
        return { status: 'ok', rows: await change((saved) => saved.filter((r) => r.id !== id)) }
      const text = checkedText(rest.text, cloudLimits.text)
      if (!(await load()).some((r) => r.id === id)) return { status: 'changed' }
      if (sending.has(id)) return { status: 'busy' }
      sending.add(id)
      try {
        const file = await find()
        if (!file) return { status: 'absent' }
        if (!(await check(file, signal))) return { status: signal?.aborted ? 'changed' : 'old' }
        if (signal?.aborted) return { status: 'changed' }
        // Once it starts, closing the panel doesn't take it back.
        return { status: sendResult(await run(file, id, text)) }
      } finally {
        sending.delete(id)
      }
    },
  }
}
