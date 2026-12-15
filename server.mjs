import { createServer } from 'node:http'
import { readFile, realpath, stat } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { basename, extname, resolve } from 'node:path'
import { analyzeRepo, recommend, sampleSummary } from './lib/staffing.mjs'
import { hookConfig, readEvents, clearEvents } from './observer/index.mjs'
import { clearUpdates, publishUpdate, readUpdates } from './observer/status.mjs'
import { digest, isOpaque } from './observer/events.mjs'
import { returnSessions, selectSession } from './observer/return.mjs'

import { workflowMemory } from './lib/workflow.mjs'
import { checkIn } from './lib/checkin.mjs'
import { preferences } from './lib/preferences.mjs'

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

export async function startServer({ projectPath, port = 0, rehearsal } = {}) {
  const explicit = Boolean(projectPath)
  const root = await realpath(resolve(projectPath || '.'))
  if (!(await stat(root)).isDirectory()) throw new Error('Choose a project folder.')
  const prefix = '/' + randomBytes(24).toString('hex') + '/'
  const local = {
    windows: process.platform === 'win32',
    id: digest(root),
    name: basename(root) || 'Local project',
    explicit,
  }
  if (rehearsal) local.simulation = true
  let advancing = false
  const prefs = preferences(local.id)
  const memory = workflowMemory(local.id)
  const review = checkIn(local.id)
  let summary
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port
    const origin = 'http://' + host
    const send = (code, data, mime = 'text/plain') => {
      res.writeHead(code, {
        'Content-Type': mime,
        'Cache-Control':
          mime.startsWith('image/') || mime === 'font/woff2' ? 'private, max-age=3600' : 'no-store',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'",
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
      })
      res.end(data)
    }
    const json = (data) => send(200, JSON.stringify(data), 'application/json')
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== origin) ||
      !req.url.startsWith(prefix)
    )
      return send(403, 'Use the private address printed by Garden Office.')
    const [file, query] = req.url.slice(prefix.length).split('?')
    const params = new URLSearchParams(query)
    try {
      if (rehearsal && file === 'api/advance') {
        if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-garden'] !== 'advance')
          return send(403, 'Denied')
        if (advancing || params.get('from') !== String(rehearsal.status().index))
          return send(409, 'Already advanced')
        advancing = true
        try {
          await rehearsal.advance()
          return json(rehearsal.status())
        } finally {
          advancing = false
        }
      }
      if (file === 'api/memory') {
        if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-garden'] !== 'memory')
          return send(403, 'Denied')
        const enable = params.get('enable')
        if (!['0', '1'].includes(enable)) return send(400, 'Choose a preference')
        return json(await memory.setEnabled(enable === '1'))
      }
      if (file === 'api/review') {
        if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-garden'] !== 'review')
          return send(403, 'Denied')
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 21000) return send(413, 'Too large')
        }
        let ids
        try {
          ids = JSON.parse(body)
        } catch {
          return send(400, 'Invalid snapshot')
        }
        return json(
          await review.mark(ids, async () => {
            const [events, notes] = await Promise.all([readEvents(root), readUpdates(root)])
            return [...events, ...notes].map((item) => item.id)
          }),
        )
      }
      if (file === 'api/return') {
        if (req.method === 'GET') {
          return json({ sessions: await returnSessions(await readEvents(root, { targets: true })) })
        }
        if (req.method !== 'POST') return send(405, 'List or select a local pane.')
        if (req.headers.origin !== origin || req.headers['x-garden'] !== 'return') return send(403, 'Denied')
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 128) return send(413, 'Too large')
        }
        let request
        try {
          request = JSON.parse(body)
        } catch {
          return send(400, 'Invalid session')
        }
        if (!isOpaque(request?.session) || Object.keys(request).length !== 1)
          return send(400, 'Invalid session')
        const events = await readEvents(root, { targets: true })
        return json({ selected: await selectSession(events, request.session) })
      }
      if (file === 'api/updates') {
        if (req.method === 'GET') return json(await readUpdates(root))
        if (req.method !== 'POST') return send(405, 'Read or post a local update.')
        if (req.headers.origin !== origin || req.headers['x-garden'] !== 'update') return send(403, 'Denied')
        const chunks = []
        let bytes = 0
        for await (const chunk of req) {
          bytes += chunk.length
          if (bytes > 4096) return send(413, 'Too large')
          chunks.push(chunk)
        }
        let body
        try {
          body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
        } catch {
          return send(400, 'Invalid update')
        }
        if (body?.enabled !== true) return send(403, 'Enable this update explicitly.')
        const { enabled, ...input } = body
        if (!['request', 'reply'].includes(input.kind)) return send(400, 'Choose a request or reply.')
        return json(await publishUpdate(root, input, { enabled }))
      }
      if (file === 'api/preferences' || file === 'api/studio') {
        if (req.method === 'GET') return json(await prefs.load())
        if (
          req.method !== 'POST' ||
          req.headers.origin !== origin ||
          req.headers['x-garden'] !== 'preferences'
        )
          return send(403, 'Denied')
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 131072) return send(413, 'Too large')
        }
        await prefs.save(JSON.parse(body), file === 'api/studio')
        return json({ saved: true })
      }
      if (
        req.method === 'POST' &&
        file === 'api/clear' &&
        req.headers.origin === origin &&
        req.headers['x-garden'] === 'clear'
      ) {
        await Promise.all([clearEvents(root), clearUpdates(root), memory.clear(), review.clear()])
        return json({ cleared: true })
      }
      if (req.method !== 'GET') return send(405, 'Read only')
      if (file === 'api/project') return json(local)
      if (file === 'api/events' || file === 'api/activity') {
        const events = await readEvents(root)
        memory.observe(events).catch(() => {})
        if (file === 'api/events') return json(events)
        const [notes, reviewed] = await Promise.all([
          readUpdates(root).catch(() => null),
          review.load().catch(() => null),
        ])
        return json({ events, notes, reviewed, simulation: rehearsal?.status() })
      }
      if (file === 'api/hooks') return json(await hookConfig(root, params.get('host')))
      if (file === 'api/plan') {
        const sample = params.get('sample') === '1'
        if (!sample && !rehearsal && (!summary || params.has('refresh'))) summary = analyzeRepo(root)
        const data = sample || rehearsal ? sampleSummary : await summary
        const size = params.get('size') || 'auto'
        return json({
          ...recommend(
            data,
            size === 'auto' ? 'auto' : Number(size),
            sample ? undefined : await memory.report(await readEvents(root)),
          ),
          summary: data,
        })
      }
      const name = file || 'studio.html'
      const type = types[extname(name)]
      if (!/^(assets\/)?[\w-]+\.[a-z0-9]+$/.test(name) || !type) return send(404, 'Missing')
      return send(200, await readFile(new URL('./public/' + name, import.meta.url)), type)
    } catch (err) {
      if (err.code === 'ENOENT') return send(404, 'Missing')
      send(err instanceof RangeError ? 400 : 500, 'Could not read local data.')
    }
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok))
  return {
    url: 'http://127.0.0.1:' + server.address().port + prefix,
    close: () => new Promise((done) => server.close(done)),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const flag = (key) => {
    const i = process.argv.indexOf(key)
    return i < 0 ? undefined : process.argv[i + 1]
  }
  const projectPath = flag('--project')
  const app = await startServer({ projectPath, port: Number(flag('--port') || 4173) })
  console.log(
    '\n  Garden Office  ·  ' +
      (projectPath ? basename(resolve(projectPath)) : 'Example + local viewer') +
      '\n\n  ' +
      app.url +
      '\n\n  Keep this local link private. Press Ctrl+C to stop.\n',
  )
}
