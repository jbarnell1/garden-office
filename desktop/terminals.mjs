import { randomBytes } from 'node:crypto'
import { nativePty, shellEnvironment, shellProfile, terminalAssets } from './terminal-native.mjs'
import { identifyFolder, sameFolder } from './projects.mjs'
import { readEvents } from '../observer/index.mjs'
import { digest } from '../observer/events.mjs'

const token = () => randomBytes(16).toString('hex')
const bounds = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max
const fits = (cols, rows) => bounds(cols, 600) && bounds(rows, 300)
const limit = { panes: 8, pending: 128 * 1024, tail: 256 * 1024, write: 32768 }
const gap = '\x1bc\r\n[Earlier terminal output omitted]\r\n'
const cancelled = { error: 'Terminal cancelled.' }
const missing = { error: 'Check the starting folder and try again.' }
const failure = { error: 'The terminal is unavailable. Use your original terminal for now.' }

// Only the most recent owner of a live pane can be visited. A later
// unlinked event for the same session retires its previous association.
export function paneSession(events, ref, started) {
  const parent = events.filter((e) => !e.agent && e.type !== 'model' && e.at >= started)
  const event = parent.findLast((e) => e.pane === ref)
  if (
    !event ||
    event.type === 'end' ||
    event.returnUncertain ||
    parent.findLast((e) => e.session === event.session) !== event
  )
    return
  return event.session
}

// Retain a bounded tail while hidden. Never let one busy build fill Electron's
// message queue or stall a hidden shell waiting for a suspended window.
function stream(id, term) {
  let tail = '',
    omitted = false,
    queued = '',
    inFlight = 0,
    timer,
    subscriber,
    ended,
    notified = false
  const metadata = () => (ended === undefined ? {} : { exitCode: ended })
  function flush() {
    timer = undefined
    if (!subscriber || inFlight >= limit.pending) return
    const data = queued.slice(0, limit.write)
    if (data) {
      if (!subscriber({ id, data })) return
      inFlight += data.length
      queued = queued.slice(data.length)
    }
    if (queued) schedule()
    else if (ended !== undefined && !notified) notified = subscriber({ id, exitCode: ended })
  }
  function schedule() {
    if (subscriber && !timer) timer = setTimeout(flush, 12)
  }
  const reading = term.onData((data) => {
    tail += data
    if (tail.length > limit.tail) {
      omitted = true
      tail = tail.slice(-limit.tail)
    }
    if (!subscriber) return
    queued += data
    if (queued.length > limit.tail + gap.length) queued = gap + queued.slice(-limit.tail)
    schedule()
  })
  const exiting = term.onExit(({ exitCode }) => {
    ended = Number.isInteger(exitCode) ? exitCode : -1
    schedule()
  })
  function detach() {
    subscriber = undefined
    queued = ''
    inFlight = 0
    notified = false
    clearTimeout(timer)
    timer = undefined
  }
  return {
    metadata,
    schedule,
    detach,
    attach(receive) {
      detach()
      subscriber = receive
      queued = (omitted ? gap : '') + tail
      schedule()
      return true
    },
    ack(count) {
      if (!bounds(count, inFlight)) return false
      inFlight -= count
      schedule()
      return true
    },
    dispose() {
      detach()
      tail = ''
      reading.dispose()
      exiting.dispose()
      if (ended === undefined) term.kill()
    },
  }
}

async function folders(source) {
  const { folder, workspaces } = source
  if (!folder || !sameFolder(folder, await identifyFolder(folder.root))) return []
  const linked = (await workspaces?.terminalFolders?.()) ?? []
  return [{ id: '', path: folder.root }, ...linked.map(({ path, row }) => ({ id: row.id, path }))]
}

function confirm(dialog, win, message, detail, action) {
  return (
    dialog.showMessageBoxSync(win, {
      type: 'question',
      message,
      detail,
      buttons: ['Cancel', action],
      cancelId: 0,
      defaultId: 0,
      noLink: true,
    }) === 1
  )
}

export function terminalBroker({ dialog, driver = nativePty, profile = shellProfile }) {
  const sessions = new Map()
  const owned = (win) => [...sessions.values()].filter((s) => s.win === win)
  const live = (s) => s.io.metadata().exitCode === undefined
  const view = (s) => ({ id: s.id, folder: s.folder, path: s.path, ...s.io.metadata() })
  const opening = new Set()

  async function create(source, request, current) {
    const { win } = source
    if (opening.has(win)) return cancelled
    const { folder, cols, rows } = request ?? {}
    if (typeof folder !== 'string' || folder.length > 24 || !fits(cols, rows)) return missing
    if (owned(win).length >= limit.panes)
      return { error: 'Close a tab or split before adding another terminal.' }
    opening.add(win)
    try {
      const shell = profile()
      const native = driver()
      if (!native) return failure
      const locate = async () => (await folders(source)).find((entry) => entry.id === folder)?.path
      const path = await locate()
      if (!path || !current()) return missing
      const before = await identifyFolder(path)
      if (!current() || !win.isFocused()) return cancelled
      if (
        !confirm(
          dialog,
          win,
          'Start a local terminal?',
          [
            path,
            shell.executable,
            '',
            'This shell runs your startup profile as you. It can work outside this folder and is independent of agent permissions.',
          ].join('\n'),
          'Start terminal',
        )
      )
        return cancelled
      if ((await locate()) !== path || !sameFolder(before, await identifyFolder(path)) || !current())
        return missing
      const id = token(),
        ref = token()
      const term = native.spawn(shell.executable, shell.args, {
        name: 'xterm-256color',
        cwd: path,
        cols,
        rows,
        env: shellEnvironment(process.env, ref),
        ...(process.platform === 'win32' && { useConpty: true, useConptyDll: true }),
      })
      const s = { win, id, ref, path, folder, term, io: stream(id, term), started: Date.now() }
      sessions.set(id, s)
      return { pane: view(s) }
    } catch {
      return failure
    } finally {
      opening.delete(win)
    }
  }

  function remove(s) {
    sessions.delete(s.id)
    try {
      s.io.dispose()
    } catch {
      /* The shell may already have exited. */
    }
  }

  return {
    async handle(source, action, request, current) {
      if (!source?.folder || !current()) return false
      const { win } = source
      if (action === 'links') {
        const alive = owned(win).filter(live)
        if (!alive.length) return []
        const linked = (await source.workspaces?.catalog?.()) ?? []
        const roots = await folders(source)
        const result = []
        for (const root of roots) {
          if (root.id && !linked.some((l) => l.id === root.id && l.activity && !l.missing)) continue
          const panes = alive.filter((p) => p.path === root.path && p.folder === root.id)
          if (!panes.length || !current()) continue
          const events = await readEvents(root.path, { targets: true, prune: false }).catch(() => [])
          for (const p of panes) {
            const ref = digest('garden-pane', p.ref)
            const session = paneSession(events, ref, p.started)
            if (session && live(p) && sessions.get(p.id) === p) result.push({ session, pane: p.id })
          }
        }
        return current()
          ? result.filter((r) => result.filter((o) => o.session === r.session).length === 1)
          : []
      }
      if (action === 'assets') return driver() ? terminalAssets : undefined
      if (action === 'list') {
        const roots = await folders(source).catch(() => [])
        return current() && { available: !!driver(), folders: roots, panes: owned(win).map(view) }
      }
      if (action === 'create') return create(source, request, current)
      const s = sessions.get(request?.id)
      if (!s || s.win !== win) return false
      try {
        switch (action) {
          case 'attach':
            return s.io.attach((event) => {
              if (
                source.resting ||
                !source.studio ||
                win.isDestroyed() ||
                !source.allows(win.webContents.getURL())
              )
                return false
              try {
                win.webContents.send('garden:terminal-data', source.studio, event)
              } catch {
                return false
              }
              return true
            })
          case 'ack':
            return s.io.ack(request.count)
          case 'resize':
            if (!live(s) || !fits(request.cols, request.rows)) return false
            s.term.resize(request.cols, request.rows)
            return true
          case 'input':
            if (
              !live(s) ||
              !win.isFocused() ||
              typeof request.data !== 'string' ||
              !bounds(request.data.length, limit.write)
            )
              return false
            s.term.write(request.data)
            return true
          case 'close':
            if (
              live(s) &&
              !confirm(
                dialog,
                win,
                'End this terminal?',
                'The shell and any running job will stop.\n' + s.path,
                'End terminal',
              )
            )
              return false
            if (!current()) return false
            remove(s)
            return true
        }
      } catch {
        return false
      }
      return false
    },
    count: (win, folder) =>
      owned(win).filter((s) => live(s) && (folder === undefined || folder === s.folder)).length,
    lookup(win, ref) {
      const s = owned(win).find((pane) => pane.ref === ref && live(pane))
      if (s) return view(s)
    },
    detach(win) {
      for (const s of owned(win)) s.io.detach()
    },
    resume(win) {
      for (const s of owned(win)) s.io.schedule()
    },
    dispose(win) {
      for (const s of owned(win)) remove(s)
    },
  }
}
