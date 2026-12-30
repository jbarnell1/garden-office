import { workspaceFolders } from './lib/workspace-folders.mjs'
import { createServer } from 'node:http'
import { readFile, realpath, stat, lstat } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { basename, extname, resolve, join } from 'node:path'
import { recommend, sampleSummary } from './lib/staffing.mjs'
import { workflowHistory } from './lib/workflow-history.mjs'
import { hookConfig, readEvents, clearEvents } from './observer/index.mjs'
import { clearUpdates, publishUpdate, readUpdates } from './observer/status.mjs'
import { digest, isOpaque } from './observer/events.mjs'
import { terminalReturns } from './observer/return.mjs'

import { workflowMemory } from './lib/workflow.mjs'
import { checkIn } from './lib/checkin.mjs'
import { sendHome, settleRequests } from './lib/settle.mjs'
import { chatKey } from './public/codex-link.js'
import { preferences, chatLabel } from './lib/preferences.mjs'
import { passPreference } from './lib/pass-preference.mjs'
import { leavingWorktrees } from './lib/worktree-requests.mjs'
import { worktrees } from './lib/worktrees.mjs'
import { projectOptions } from './lib/launch.mjs'
import { codexReader } from './lib/codex.mjs'
import { readClaude } from './lib/claude.mjs'
import { createDrive } from './lib/drive.mjs'
import { teams } from './lib/team.mjs'
import { experimentCheckout } from './lib/experiment-checkout.mjs'
import { releaseWatch } from './lib/release-watch.mjs'
import { projectInbox } from './lib/project-inbox.mjs'
import { practice } from './lib/practice.mjs'
import { projectDuty } from './lib/project-duty.mjs'
import { projectVisit } from './lib/project-visit.mjs'
import { conversations } from './lib/conversations.mjs'
import { pullFiles } from './lib/pull-files.mjs'
import { readPull } from './lib/github.mjs'
import { readChanges } from './lib/changes.mjs'
import { readWorktreeOverview } from './lib/worktree-overview.mjs'
import { readActivity } from './lib/activity.mjs'
import { folderRound, withFolders } from './lib/folder-round.mjs'
import { cloudSessions } from './lib/cloud-sessions.mjs'
import { findClaude } from './lib/drive-cli.mjs'
import { documents } from './lib/documents.mjs'

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

async function readJson(req, limit, visit) {
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > limit) throw Object.assign(new RangeError('Too large'), { code: 'BODY_TOO_LARGE' })
    chunks.push(chunk)
  }
  visit?.throwIfAborted()
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  } catch {
    throw new RangeError('Invalid JSON')
  }
}

export async function startServer({
  projectPath,
  exampleRoot,
  port = 0,
  rehearsal,
  codex,
  native = false,
  terminalAsset,
  conversationAdapters,
  cloudAdapters,
  residentRead,
} = {}) {
  const explicit = Boolean(projectPath)
  // Finder can set cwd to the filesystem root. A packaged welcome window
  // gets a private empty folder, without granting explicit project access.
  const root = await realpath(resolve(projectPath || exampleRoot || '.'))
  if (!(await stat(root)).isDirectory()) throw new Error('Choose a project folder.')
  const prefix = '/' + randomBytes(24).toString('hex') + '/'
  const local = {
    windows: process.platform === 'win32',
    id: digest(root),
    name: basename(root) || 'Local project',
    explicit,
  }
  if (rehearsal) local.simulation = true
  if (explicit && !rehearsal) {
    const marker = await lstat(join(root, '.git')).catch(() => undefined)
    if (marker?.isDirectory() || marker?.isFile()) local.git = true
  }
  let advancing = false,
    intakeWatch,
    checkingClaude = false,
    checkingPull = false,
    checkingTracking = false,
    rounding = false,
    scanning = false
  const prefs = preferences(local.id)
  const memory = workflowMemory(local.id)
  const review = checkIn(local.id)
  const connections = worktrees(root, local.id, !!rehearsal)
  const reviews = native && local.git ? pullFiles((body) => readPull(connections, body)) : undefined
  const drive = explicit && !rehearsal ? createDrive(connections) : undefined
  const workspaces = native && drive ? workspaceFolders({ root, project: local.id }) : undefined
  // Each purpose has its own list. Neither one can manage worktrees.
  const watched = withFolders(connections, workspaces, 'activity')
  const reviewed = withFolders(connections, workspaces, 'git')
  const chats =
    drive &&
    conversations(connections, local.id, {
      binary: codex?.binary,
      occupied: drive.occupied,
      workspaces,
      ...conversationAdapters,
    })
  const team =
    chats &&
    teams(chats, undefined, { root, project: local.id }, local.git && experimentCheckout(connections))
  // Reading a page needs a desk that works in its folder, or a folder this
  // office already shows changes for.
  const pages =
    chats &&
    documents(async ({ chat, tree }) => {
      if (chat) return chats.folderOf(chat)
      const all = await reviewed.sources()
      const found = all.filter((s) => (tree === null ? !s.row || s.row.current : s.row?.id === tree))
      return found.length === 1 && !found[0].row?.missing ? found[0].path : undefined
    })
  const clouds =
    chats &&
    cloudSessions(local.id, {
      find: async () => {
        const all = await connections.sources()
        return (await findClaude(all.map((s) => s.path).filter(Boolean)))?.file
      },
      ...cloudAdapters,
    })
  const inbox = chats && projectInbox(root, local.id)
  const terminals = terminalReturns(async () => {
    if (rehearsal) return []
    const { events, worktrees } = await readActivity(connections, { targets: true })
    return worktrees?.some((tree) => tree.missing) ? [] : events
  })
  if (codex && (!explicit || rehearsal)) throw new RangeError('Codex requires an explicit local project.')
  const reader = codex && codexReader(codex, connections)
  if (reader) local.codex = true
  let labels = reader ? ((await prefs.load()).chatLabels ?? {}) : {}
  // Keep private labels out of the ordinary settings API. Only attach one
  // to a current, verified directory match for this exact conversation.
  async function directory(refresh = false) {
    const view = await reader?.snapshot(refresh)
    if (!view || !Object.keys(labels).length) return view
    return {
      ...view,
      hasLabels: true,
      ...(view.threads && {
        threads: view.threads.map((item) => {
          const label = labels[chatKey(item)]
          return label ? { ...item, label } : item
        }),
      }),
    }
  }
  const visit = native && chats ? await projectVisit(root, { chats, reader, drive }) : undefined
  const shutdown = new AbortController()
  const personnel = chats && practice(root, local.id)
  const duty = local.git && chats ? projectDuty(root, local.id) : undefined
  // A read of the active office drives the clock. No resident timers run
  // after the window closes. Never stall the activity feed on a Git read.
  let nextTick = 0,
    ticking = false
  function pollDuty(signal) {
    if (!duty || ticking || signal.aborted || Date.now() < nextTick) return
    nextTick = Date.now() + 60000
    ticking = true
    duty
      .request({ action: 'tick' }, signal)
      .catch(() => {})
      .finally(() => {
        ticking = false
      })
  }
  let iris
  const history = workflowHistory(root, workspaces)
  let loadedCheckouts
  const server = createServer(async (req, res) => {
    // During a project switch the old listener can close just before Node
    // dispatches a request from an already accepted connection.
    const address = server.address()
    if (!address) return res.destroy()
    const host = '127.0.0.1:' + address.port
    const origin = 'http://' + host
    const epoch = visit?.signal
    const jsonBody = (request, limit) => readJson(request, limit, epoch)
    const send = (code, data, mime = 'text/plain') => {
      if (epoch?.aborted) {
        code = 423
        data = 'Office suspended'
        mime = 'text/plain'
      }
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
    // A page from the project has its own address and rules. It never learns
    // the office's address, and only a frame in the office can show it.
    if (pages && req.headers.host === host && pages.holds(req.url)) {
      if (req.method !== 'GET' || req.headers.origin || epoch?.aborted) return send(403, 'Denied')
      const page = await pages.serve(req.url, origin).catch(() => undefined)
      if (!page) return send(404, 'Missing')
      res.writeHead(200, { 'Content-Type': page.type, ...page.headers })
      return res.end(page.data)
    }
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== origin) ||
      !req.url.startsWith(prefix)
    )
      return send(403, 'Use the private address printed by Garden Office.')
    if (epoch?.aborted) return send(423, 'Office suspended')
    const [file, query] = req.url.slice(prefix.length).split('?')
    const params = new URLSearchParams(query)
    const allows = (action) =>
      req.method === 'POST' && req.headers.origin === origin && req.headers['x-garden'] === action
    try {
      if (rehearsal && file === 'api/advance') {
        if (!allows('advance')) return send(403, 'Denied')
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
      if (file === 'api/inbox') {
        if (!inbox || !allows('inbox') || query !== undefined) return send(403, 'Denied')
        const body = await jsonBody(req, 512)
        if (res.destroyed) return
        return json(await inbox.request(body, epoch ?? shutdown.signal))
      }
      if (file === 'api/practice') {
        if (!personnel || !allows('practice') || query !== undefined) return send(403, 'Denied')
        const body = await jsonBody(req, 1024)
        if (res.destroyed) return
        const signal = epoch ?? shutdown.signal
        const current = await team.request({ action: 'status' }, signal)
        return json(await personnel.request(body, { team: current.team, signal }))
      }
      if (file === 'api/project-duty') {
        if (!duty || !allows('project-duty') || query !== undefined) return send(403, 'Denied')
        const body = await jsonBody(req, 512)
        if (res.destroyed) return
        if (body?.action === 'tick') return send(400, 'Invalid request')
        return json(await duty.request(body, epoch ?? shutdown.signal))
      }
      if (file === 'api/resident' || file === 'api/bulletin') {
        if (!chats || !allows('resident') || query !== undefined) return send(403, 'Denied')
        const bulletin = file === 'api/bulletin'
        const body = await jsonBody(req, bulletin ? 40000 : 1024)
        if (res.destroyed) return
        if (bulletin !== ['pair', 'syncWorker'].includes(body?.action)) return send(400, 'Invalid request')
        return json(iris ? await iris.request(body) : { status: 'unavailable', watch: null })
      }
      if (file === 'api/memory') {
        if (!allows('memory')) return send(403, 'Denied')
        const enable = params.get('enable')
        if (!['0', '1'].includes(enable)) return send(400, 'Choose a preference')
        return json(await memory.setEnabled(enable === '1'))
      }
      if (['api/drive', 'api/conversations', 'api/attachment', 'api/team'].includes(file)) {
        if (!drive || !allows(file.slice(4)) || query !== undefined) return send(403, 'Denied')
        const upload = file === 'api/attachment'
        const body = await jsonBody(req, upload ? 4200000 : file === 'api/drive' ? 16384 : 100000)
        if ((body?.action === 'attach') !== upload) return send(400, 'Invalid request')
        if (res.destroyed) return
        const job = new AbortController()
        const cancel = () => job.abort()
        res.once('close', cancel)
        try {
          const signal = epoch ? AbortSignal.any([epoch, job.signal]) : job.signal
          const handler = file === 'api/drive' ? drive : file === 'api/team' ? team : chats
          const response = await handler.request(body, signal)
          if (!res.destroyed) return json(response)
          return
        } finally {
          res.off('close', cancel)
        }
      }
      if (file === 'api/claude' && explicit && !rehearsal) {
        if (!allows('claude')) return send(403, 'Denied')
        const body = await jsonBody(req, 96)
        if (checkingClaude) return send(409, 'Already checking Claude Code')
        checkingClaude = true
        try {
          const report = await readClaude(connections, body)
          // Intake may reuse a fresh, already authorized watch. It never
          // starts a CLI, asks for titles or reads other Claude projects.
          if (native) {
            intakeWatch = report.status === 'ok'
              ? { tree: body.tree, at: Date.now(), rows: report.rows.map(({ session }) => session) }
              : undefined
          }
          return json(report)
        } finally {
          checkingClaude = false
        }
      }
      if (file === 'api/pull' && local.git) {
        if (!allows('pull')) return send(403, 'Denied')
        const body = await jsonBody(req, 160)
        if (checkingPull) return send(409, 'Already checking a pull request')
        checkingPull = true
        const job = new AbortController()
        const cancel = () => job.abort()
        res.once('close', cancel)
        try {
          const result = await readPull(connections, body, undefined, job.signal)
          if (reviews && result.status === 'matched' && !job.signal.aborted) {
            const origin = await readPull(connections, { tree: body.tree }, undefined, job.signal)
            return json(reviews.offer(body, result, origin))
          }
          return json(result)
        } finally {
          res.off('close', cancel)
          checkingPull = false
        }
      }
      if (file === 'api/documents') {
        if (!pages || !allows('documents') || query !== undefined) return send(403, 'Denied')
        const body = await jsonBody(req, 400000)
        const job = new AbortController()
        const cancel = () => job.abort()
        res.once('close', cancel)
        try {
          return json(await pages.request(body, epoch ? AbortSignal.any([epoch, job.signal]) : job.signal))
        } finally {
          res.off('close', cancel)
        }
      }
      if (file === 'api/cloud') {
        if (!clouds || !allows('cloud') || query !== undefined) return send(403, 'Denied')
        const body = await jsonBody(req, 80000)
        if (res.destroyed) return
        return json(await clouds.request(body, epoch ?? shutdown.signal))
      }
      if (file === 'api/folder-round') {
        if (!workspaces || !allows('folder-round') || query !== undefined) return send(403, 'Denied')
        const body = await jsonBody(req, 32)
        if (rounding) return send(409, 'Already looking around')
        rounding = true
        const job = new AbortController()
        const cancel = () => job.abort()
        res.once('close', cancel)
        try {
          return json(await folderRound(reviewed.sources, body, job.signal))
        } finally {
          res.off('close', cancel)
          rounding = false
        }
      }
      if (
        (file === 'api/changes' && (local.git || workspaces)) ||
        (file === 'api/worktree-overview' && local.git)
      ) {
        const overview = file === 'api/worktree-overview'
        if (!allows(overview ? 'worktree-overview' : 'changes')) return send(403, 'Denied')
        const body = await jsonBody(req, overview ? 32 : 160)
        if (body?.planning && (!chats || !overview)) return send(403, 'Denied')
        const tracking = overview && body?.tracking === true
        if (tracking ? checkingTracking : scanning) return send(409, 'Already checking Git')
        if (tracking) checkingTracking = true
        else scanning = true
        const job = new AbortController()
        const cancel = () => job.abort()
        res.once('close', cancel)
        try {
          if (overview) return json(await readWorktreeOverview(connections, body, job.signal))
          return json(await readChanges(reviewed, body))
        } finally {
          res.off('close', cancel)
          if (tracking) checkingTracking = false
          else scanning = false
        }
      }
      if (file === 'api/worktree-departure') {
        if (!local.git || !chats || !allows('worktree-departure') || query !== undefined)
          return send(403, 'Denied')
        const body = await jsonBody(req, 2048)
        if (res.destroyed) return
        if (scanning) return send(409, 'Already checking worktrees')
        scanning = true
        const job = new AbortController()
        const cancel = () => job.abort()
        res.once('close', cancel)
        try {
          return json(
            await leavingWorktrees(
              connections,
              { count: (tree) => chats.count(tree) + team.pendingIn(tree) + Number(drive.occupied(tree)) },
              body,
              epoch ? AbortSignal.any([epoch, job.signal]) : job.signal,
            ),
          )
        } finally {
          res.off('close', cancel)
          scanning = false
        }
      }
      if (file === 'api/worktrees') {
        if (req.method === 'GET') return json(await connections.picker())
        if (!allows('worktrees')) return send(403, 'Denied')
        const result = await connections.picker(await jsonBody(req, 2048))
        reader?.reset()
        await chats?.recheck()
        return json(result)
      }
      if (file === 'api/chat-label' && reader) {
        if (!allows('chat-label')) return send(403, 'Denied')
        const body = await jsonBody(req, 384)
        if (body?.clear === true && Object.keys(body).length === 1) {
          labels = await prefs.save({ clear: true }, 'chatLabels')
        } else {
          const { key, label } = body ?? {}
          if (
            !isOpaque(key) ||
            typeof label !== 'string' ||
            chatLabel(label) !== label ||
            Object.keys(body).length !== 2
          )
            return send(400, 'Invalid label')
          const view = await reader.snapshot()
          if (!view.threads?.some((t) => chatKey(t) === key)) return send(409, 'Refresh chats')
          labels = await prefs.save({ key, label }, 'chatLabels')
        }
        return json(await directory())
      }
      if (file === 'api/codex' && reader) {
        if (!allows('codex')) return send(403, 'Denied')
        const body = await jsonBody(req, 128)
        if (!body || typeof body !== 'object' || Array.isArray(body)) return send(400, 'Invalid request')
        if (!Object.keys(body).length) return json(await directory(true))
        // In the shell, only the main process may resolve a thread URL.
        if (native) return send(403, 'Use the native shortcut.')
        if (!isOpaque(body.session) || Object.keys(body).length !== 1) return send(400, 'Invalid session')
        const url = await reader.link(body.session)
        return url ? json({ url }) : send(409, 'Check the original session.')
      }
      if (file === 'api/review') {
        if (!allows('review')) return send(403, 'Denied')
        const ids = await jsonBody(req, 21000)
        return json(
          await review.mark(ids, async () => {
            const { events, notes } = await readActivity(watched)
            if (!notes) throw new Error('Notes unavailable.')
            return [...events, ...notes].map((item) => item.id)
          }),
        )
      }
      if (file === 'api/handled') {
        if (!allows('handled')) return send(403, 'Denied')
        return json({ settled: await settleRequests(watched, await jsonBody(req, 2048)) })
      }
      if (file === 'api/farewell') {
        if (!allows('farewell')) return send(403, 'Denied')
        return json({ home: await sendHome(watched, await jsonBody(req, 256)) })
      }
      if (file === 'api/return') {
        if (req.method === 'GET') return json(await terminals.list())
        if (req.method !== 'POST') return send(405, 'List or select a local pane.')
        if (!allows('return')) return send(403, 'Denied')
        const request = await jsonBody(req, 128)
        if (!isOpaque(request?.session) || !isOpaque(request.grant) || Object.keys(request).length !== 2)
          return send(400, 'Invalid session')
        return json({ selected: await terminals.select(request.session, request.grant) })
      }
      if (file === 'api/updates') {
        if (req.method === 'GET') return json(await readUpdates(root))
        if (req.method !== 'POST') return send(405, 'Read or post a local update.')
        if (!allows('update')) return send(403, 'Denied')
        const body = await jsonBody(req, 4096)
        if (body?.enabled !== true) return send(403, 'Enable this update explicitly.')
        const { enabled, ...input } = body
        if (!['request', 'reply'].includes(input.kind)) return send(400, 'Choose a request or reply.')
        return json(await publishUpdate(root, input, { enabled }))
      }
      if (file === 'api/display') {
        if (!allows('preferences')) return send(403, 'Denied')
        await prefs.save(await jsonBody(req, 1024), 'display')
        return json({ saved: true })
      }
      if (file === 'api/pass-preference') {
        if (!chats || !allows('pass-preference') || query !== undefined) return send(403, 'Denied')
        const result = await passPreference(await jsonBody(req, 256), chats, prefs, epoch)
        return result ? json(result) : send(409, 'Check the latest conversation.')
      }
      if (file === 'api/preferences' || file === 'api/studio') {
        if (req.method === 'GET') {
          const { chatLabels, fallbacks, ...settings } = await prefs.load()
          return json(settings)
        }
        if (!allows('preferences')) return send(403, 'Denied')
        await prefs.save(await jsonBody(req, 131072), file === 'api/studio' ? 'studio' : 'preferences')
        return json({ saved: true })
      }
      if (file === 'api/clear' && allows('clear')) {
        reader?.reset()
        await Promise.all([clearEvents(root), clearUpdates(root), memory.clear(), review.clear()])
        return json({ cleared: true })
      }
      if (req.method !== 'GET') return send(405, 'Read only')
      if (file === 'api/project') return json(local)
      if (file === 'api/events') {
        const events = await readEvents(root)
        memory.observe(events).catch(() => {})
        return json(events)
      }
      if (file === 'api/activity') {
        // Retain only the native office's successfully loaded source paths.
        // They stay in this process and are never part of the HTTP response.
        let opened
        const feed =
          native && explicit && !rehearsal
            ? {
                async sources() {
                  const all = await watched.sources()
                  opened = all.filter((s) => !s.row?.workspace)
                  return all
                },
              }
            : connections
        const [{ currentEvents, ...activity }, desktop] = await Promise.all([
          readActivity(feed, { usage: !rehearsal }),
          directory(),
        ])
        if (desktop) activity.desktop = desktop
        if (iris) {
          const snapshot = await iris.request({ action: 'status' })
          if (snapshot.status === 'ok') {
            // Only the private resident controls need the Recent reference.
            if (snapshot.watch) delete snapshot.watch.discussion
            activity.resident = snapshot.watch
          }
        }
        pollDuty(epoch ?? shutdown.signal)
        memory.observe(currentEvents).catch(() => {})
        const seen = await review.load().catch(() => null)
        if (opened) {
          loadedCheckouts =
            opened.length > 1
              ? opened.map(({ row, path, gitDir, marker }, i) => ({
                  id: row?.id,
                  ...(!activity.worktrees?.[i]?.missing && { path, gitDir, marker }),
                }))
              : undefined
        }
        return json({ ...activity, reviewed: seen, simulation: rehearsal?.status() })
      }
      if (file === 'api/hooks') {
        const tree = params.get('tree')
        const added = tree && (await workspaces?.granted('activity'))?.find((s) => s.row.id === tree)
        const path = added?.path ?? (await connections.hookRoot(tree))
        return json(await hookConfig(path, params.get('host')))
      }
      if (file === 'api/plan') {
        const sample = params.get('sample') === '1'
        const data = sample || rehearsal ? sampleSummary : await history(params.has('refresh'))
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
      const name = !file || file === 'index.html' ? 'studio.html' : file
      const type = types[extname(name)]
      if (!/^(assets\/)?[\w-]+\.[a-z0-9]+$/.test(name) || !type) return send(404, 'Missing')
      if (native && terminalAsset && name.startsWith('terminal-')) {
        const asset = terminalAsset(name)
        if (asset) return send(200, await asset, type)
      }
      return send(200, await readFile(new URL('./public/' + name, import.meta.url)), type)
    } catch (err) {
      if (err.code === 'BODY_TOO_LARGE') return send(413, 'Too large')
      if (err.code === 'ENOENT') return send(404, 'Missing')
      send(err instanceof RangeError ? 400 : 500, 'Could not read local data.')
    }
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok))
  if (chats) iris = await releaseWatch(root, visit, residentRead, chats.canDiscuss)
  return {
    url: 'http://127.0.0.1:' + server.address().port + prefix,
    ...(visit && {
      setResting: (on) => {
        if (on) reviews?.clear()
        if (on) pages?.clear()
        if (on) team.suspend()
        return visit.setResting(on)
      },
    }),
    ...(reader &&
      native && { resolveChat: (...args) => (visit?.signal.aborted ? undefined : reader.link(...args)) }),
    ...(native && {
      resolvePullFiles: reviews?.resolve,
      holdsPage: (pathname) => !visit?.signal.aborted && !!pages?.holds(pathname),
      ...(workspaces && {
        workspaces: {
          catalog: workspaces.catalog,
          terminalFolders: workspaces.sources,
          connect: workspaces.connect,
          keep: workspaces.keep,
          allow: workspaces.allow,
          describe: async (id) => (await workspaces.catalog()).find((row) => row.id === id)?.path,
          disconnect: async (id, current = () => true) => {
            const busy = () => chats.count(id) || team.pendingIn(id)
            if (busy()) return { status: 'busy' }
            const result = await workspaces.disconnect(id, () => current() && !busy())
            return result.status === 'changed' && busy() ? { status: 'busy' } : result
          },
        },
      }),
      activeConversations: () => chats?.count() ?? 0,
      // A running assignment is work, even between two of its messages.
      leaving: () => {
        const left = chats?.leaving() ?? { working: 0, waiting: 0, unsaved: 0 }
        return { ...left, working: left.working || (team?.running() ? 1 : 0) }
      },
      matchesDesk: (matches) => chats?.matchesDesk(matches) ?? false,
      campusDesks: () => chats?.campusDesks() ?? [],
      intakeDesks: (watching) => {
        const rows = chats?.intakeDesks() ?? []
        const age = Date.now() - intakeWatch?.at
        if (watching && age >= 0 && age < 45000)
          for (const session of intakeWatch.rows)
            rows.push({ session, tree: intakeWatch.tree, provider: 'claude', observed: true, at: intakeWatch.at })
        return rows
      },
      loadedCheckouts: () => loadedCheckouts,
      readGlass: async () => (await prefs.load()).glass !== false,
      saveGlass: (on) => prefs.save(on, 'glass'),
    }),
    close: async () => {
      shutdown.abort()
      const teamClosed = team?.close()
      visit?.setResting(true)
      drive?.close()
      reader?.close()
      await Promise.all([
        teamClosed,
        iris?.close(),
        chats?.close(),
        new Promise((done) => server.close(done)),
      ])
      await prefs.flush()
    },
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options = projectOptions(process.argv)
  const projectPath = options.projectPath
  const pos = process.argv.indexOf('--port')
  const app = await startServer({ ...options, port: pos < 0 ? 4173 : Number(process.argv[pos + 1]) })
  console.log(
    '\n  Garden Office  ·  ' +
      (projectPath ? basename(resolve(projectPath)) : 'Example + local viewer') +
      '\n\n  ' +
      app.url +
      '\n\n  Keep this local link private. Press Ctrl+C to stop.\n',
  )
}
