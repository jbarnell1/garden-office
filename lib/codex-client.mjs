import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'

// One short-lived stdio reader. Never attach to a running turn or forward a
// server request. Only the fixed calls below are supported, with no browser RPC.
export function inspectCodex(binary, paths, limits = false, signal) {
  if (!isAbsolute(binary) || !paths.length || !paths.every(isAbsolute))
    throw new RangeError('Specify the absolute Codex executable and checkout paths.')
  return new Promise((resolve, reject) => {
    const child = spawn(binary, ['app-server', '--stdio'], {
      cwd: paths[0],
      shell: false,
      signal,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    const timer = setTimeout(() => finish(), 18000)
    let buffer = '',
      pending = new Set([1]),
      done = false
    const report = {}
    function finish(result) {
      if (done) return
      done = true
      clearTimeout(timer)
      child.stdin.end()
      if (!result) {
        child.kill()
        reject(new Error('Codex metadata unavailable.'))
      } else {
        // Give the server time for an orderly shutdown on EOF.
        const reap = setTimeout(() => child.kill(), 3000)
        child.once('close', () => clearTimeout(reap))
        reap.unref()
        resolve(result)
      }
    }
    const write = (method, id, params) => {
      if (id) pending.add(id)
      child.stdin.write(JSON.stringify({ method, id, params }) + '\n')
    }
    function receive({ id, method, result }) {
      if (method || !pending.delete(id)) return
      if (id === 1) {
        if (!result) return finish()
        write('initialized')
        write('thread/list', 2, {
          cwd: paths.length === 1 ? paths[0] : paths,
          useStateDbOnly: true,
          archived: false,
          sortKey: 'updated_at',
          limit: 24,
        })
        write('hooks/list', 3, { cwds: paths })
        if (limits) write('account/rateLimits/read', 4)
        return
      }
      if (id === 2) {
        if (!Array.isArray(result?.data)) return finish()
        // Drop names, previews, reasoning settings, Git details and log paths here.
        report.threads = result.data.map(({ id, sessionId, source, cwd, updatedAt, model, ephemeral }) => ({
          id,
          sessionId,
          source,
          cwd,
          updatedAt,
          model,
          ephemeral,
        }))
      }
      if (id === 3) report.hooks = result?.data
      if (id === 4) report.limits = result
      if (!pending.size) finish(report)
    }
    child.once('error', () => finish())
    child.once('close', () => finish())
    child.stdin.on('error', () => finish())
    child.stdout.on('error', () => finish())
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      if (done) return
      buffer += chunk
      if (buffer.length > 4 * 1024 * 1024) return finish()
      let end
      while (!done && (end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 1)
        try {
          receive(JSON.parse(line))
        } catch {
          finish()
        }
      }
    })
    write('initialize', 1, {
      clientInfo: { name: 'garden_office', title: 'Garden Office', version: '0.1.0' },
      capabilities: { experimentalApi: true },
    })
  })
}
