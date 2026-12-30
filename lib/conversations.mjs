import { nativeHistory, nativeRows } from './native-history.mjs'
import { observedThread } from './observed-session.mjs'
import { claimWriter, releaseWriter, claimedElsewhere } from './conversation-writers.mjs'
import { claudeResume } from './claude-resume.mjs'
import { claudeHistory } from './claude-history.mjs'
import { chatModels, validChatMode } from '../public/contracts-chat-options.js'
import { deskCommands, recognized } from '../public/contracts-commands.js'
import { bareModel, modelName, newerModel, sameFamily } from '../public/contracts-models.js'
import { providerModels } from './provider-models.mjs'
import { providerRefresh } from './provider-refresh.mjs'
import { lstat, realpath } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { digest, isOpaque } from '../observer/events.mjs'
import { conversationReview, isInspection, reviewedMessage, recordReview } from './conversation-review.mjs'
import { writerAvailable } from './writer-checkout.mjs'
import { withFolders } from './folder-round.mjs'
import { projectKey } from '../observer/project.mjs'
import { folderStamp } from './claude.mjs'
import { checkoutMarker } from './worktrees.mjs'
import { conversationPlace } from './conversation-place.mjs'
import {
  conversationLimits,
  conversationProblem,
  hosts,
  intakeTopic,
  providers,
  validTopic,
} from '../public/contracts-conversation.js'
import { findClaude } from './drive-cli.mjs'
import {
  conversationHistory,
  conversationKey,
  handoverFields,
  validDraft,
  validVoice,
} from './conversation-history.mjs'
import { completedExchange } from '../public/contracts-checkpoint.js'
import { deskPass, eligible } from './conversation-pass.mjs'
import { intakeTools } from './intake-tools.mjs'
import { toolVisibility } from './tool-visibility.mjs'
import { stageFile, submittedFiles } from './conversation-files.mjs'
import { intakeGuide, isReception } from '../public/contracts-intake.js'
import { readAnswer } from '../public/contracts-answers.js'
import { token, checkedText, append, hostEvent, overview, view } from './conversation-state.mjs'

const ok = { status: 'ok' }
const changed = { status: 'changed' }
const busy = { status: 'busy' }
const unavailable = { status: 'unavailable' }
const sameThread = (a, b) => a.provider === b.provider && a.hostId === b.hostId && a.folder === b.folder
const fields = {
  status: ['id', 'revision'],
  catalog: [],
  previewHistory: ['provider', 'tree'],
  nativeHistory: ['provider', 'tree', 'confirm', 'trusted'],
  rememberNative: ['provider', 'tree', 'id', 'name', 'topic', 'seat'],
  claudeHistory: ['tree'],
  observed: ['provider', 'name', 'seat', 'tree', 'session', 'target'],
  rememberClaude: ['tree', 'id', 'name', 'topic', 'seat'],
  voice: ['id', 'voice'],
  configure: ['id', 'turn', 'model', 'mode', 'trusted'],
  tools: ['names'],
  preview: ['provider', 'name', 'topic', 'model', 'seat', 'remember', 'tree', 'resume', 'mode'],
  open: ['confirm', 'trusted', 'released'],
  comeBack: [],
  previewPass: ['id', 'turn', 'provider', 'text', 'remember', 'useCurrentLook', 'recover'],
  withdrawPass: ['id', 'turn', 'confirm'],
  pass: ['confirm', 'trusted'],
  close: ['id'],
  forget: ['resume'],
  saveDraft: ['id', 'turn', 'draftKey', 'text'],
  readDraft: ['id', 'turn', 'draftKey'],
  clearDraft: ['id', 'turn', 'draftKey'],
  attach: ['id', 'name', 'data'],
  detach: ['id', 'file'],
  discard: ['id'],
  jot: ['id', 'turn', 'text'],
  look: ['id'],
  commands: ['id'],
  modelSeen: ['note'],
  review: ['id'],
  departure: ['id'],
  delivery: ['id'],
  bases: ['id'],
  send: ['id', 'text', 'turn', 'intake', 'attachments', 'expected', 'delivery', 'worktree'],
  interrupt: ['id', 'turn'],
  respond: ['id', 'key', 'answer', 'decision'],
}
function validate(body) {
  if (!body || typeof body.action !== 'string' || !Object.hasOwn(fields, body.action)) throw RangeError()
  const allowed = fields[body.action]
  if (Object.keys(body).some((k) => k !== 'action' && !allowed.includes(k))) throw RangeError()
  for (const key of ['id', 'key', 'resume', 'confirm', 'turn', 'file', 'recover', 'session', 'target', 'note'])
    if (key in body && !isOpaque(body[key])) throw RangeError()
  if (
    body.action === 'observed' &&
    (!isOpaque(body.session) || ('target' in body && body.provider !== 'codex'))
  )
    throw RangeError()
  if ('tree' in body && body.tree !== null && !isOpaque(body.tree)) throw RangeError()
}
async function defaultFind(provider, paths, binary) {
  if (provider === 'claude') return findClaude(paths)
  const { findCodex, findCopilot } = await import('./conversation-binary.mjs')
  if (provider === 'copilot') return findCopilot(paths)
  return findCodex(paths, undefined, binary)
}
async function defaultOpen(provider, options) {
  if (provider === 'claude') return (await import('./conversation-claude.mjs')).openClaude(options)
  if (provider === 'copilot') return (await import('./conversation-copilot.mjs')).openCopilot(options)
  return (await import('./conversation-codex.mjs')).openCodex(options)
}
export async function conversationLocation(source) {
  if (!source?.path || source.row?.missing) return
  const cwd = await realpath(source.path)
  if (relative(cwd, source.path) || /[\p{Cc}\p{Bidi_Control}]/u.test(cwd)) return
  const marker = await lstat(join(cwd, '.git'), { bigint: true }).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (marker && !marker.isDirectory() && !marker.isFile()) return
  const folder = digest(await folderStamp(cwd), marker && checkoutMarker(marker))
  return {
    folder,
    cwd,
    tree: source.row?.current ? null : (source.row?.id ?? null),
    project: await projectKey(cwd),
  }
}

// A project server owns each live adapter. The page supplies an opaque card
// or one-shot proof of a preview, never an executable, path or native UUID.
export function conversations(
  connections,
  project,
  {
    find = defaultFind,
    workspaces,
    discover = claudeHistory,
    open = defaultOpen,
    binary,
    occupied = () => false,
    history = conversationHistory(project),
    place = conversationPlace(project),
    models = providerModels(),
    freshMs = 60000,
    settleMs = 2500,
    // How long to wait before each try at a dropped connection. After these it
    // waits for the person, who tries again just by sending a message.
    retryMs = [0, 5000, 60000, 300000],
  } = {},
) {
  const chats = new Map(),
    previews = new Map(),
    pending = new Set()
  let revision = 0,
    closed = false
  const arriving = new Set()
  const leaving = new AbortController()
  const browse = nativeHistory({ history, resolveSource, find, open, binary })
  const external = claudeResume({ discover, history, resolveSource })
  const transfer = deskPass({ chats, previews, preview, launch })
  const active = () => [...chats.values()].filter((c) => c.state !== 'closed')
  // A provider process can stop on its own, such as after sleep or a crash.
  // That's no reason to give up a desk. Whoever sat down properly stays until
  // a person ends the conversation, and the office looks for them again.
  const keepsDesk = (c) => !closed && c.settled && !c.member && !c.passPending && !c.leaving
  // Whether this conversation will be back at its desk after a restart.
  const returns = (c) => !!(c.settled && !c.member && !c.unkept && c.remember && c.hostId && (c.bookmarked || (c.resume && !c.observed)))
  let returning, looking
  const saveLook = () => {
    const c = chats.get(looking)
    return place.open(c && c.state !== 'closed' && returns(c) ? conversationKey(c) : undefined)
  }
  // The exact model a conversation is on. A family name such as opus is
  // resolved by the version of the provider that this conversation runs in.
  const resolved = (c) => c.is?.get(c.model || 'default') ?? c.is?.get(c.model + '[1m]')
  const exactModel = (c) => c.pin ?? resolved(c) ?? c.actualModel ?? c.model
  const follows = (c) => !c.model || (c.provider === 'claude' && !c.model.startsWith('claude-'))
  // A later version of the model someone is on. Their person decides.
  function newerFor(c, news) {
    const exact = !c.member && c.settled && c.state !== 'closed' && exactModel(c)
    if (!exact) return
    const item = news.find((n) => n.provider === c.provider && newerModel(n.model, exact))
    if (!item) return
    const now = c.pin && resolved(c)
    return { note: item.id, model: now && bareModel(now) === bareModel(item.model) ? c.model : item.model }
  }
  const withNewer = (c, news) => {
    const newer = news.length && newerFor(c, news)
    return newer && { newer }
  }
  function notify() {
    revision++
    for (const finish of pending) finish()
  }
  function wait(signal) {
    if (pending.size >= 16 || signal.aborted) return
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer)
        pending.delete(done)
        signal.removeEventListener('abort', done)
        resolve()
      }
      const timer = setTimeout(done, 14000)
      pending.add(done)
      signal.addEventListener('abort', done, { once: true })
    })
  }
  function snapshot(id) {
    const selected = chats.get(id)
    const news = models.news()
    return {
      ...ok,
      revision,
      ...transfer.notices(),
      ...(news.length && { models: news }),
      rows: [...chats.values()].map((c) => ({ ...overview(c), ...withNewer(c, news) })),
      ...(selected && { view: { ...view(selected), ...withNewer(selected, news) } }),
    }
  }
  function end(c, reason) {
    if (c.state === 'closed') return
    c.state = 'closed'
    clearTimeout(c.retry)
    c.lost = undefined
    transfer.lost(c)
    c.usage = c.providerLimit = c.checkpoint = c.checkpointNote = undefined
    for (const [key, plan] of previews) if (plan.pass?.id === c.id) previews.delete(key)
    c.reason = reason
    c.member?.end()
    c.messages.length = 0
    c.prompts.clear()
    c.files.clear()
    c.job.abort()
    const handle = c.handle
    c.handle = undefined
    c.closing = Promise.resolve()
      .then(async () => {
        // Cancellation can arrive before a native handle exists. Wait for
        // startup to settle, then close exactly once before releasing a slot.
        const session = handle ?? (await c.opening?.catch(() => undefined))
        await session?.close()
        if (c.old !== session) await c.old?.close()
      })
      .then(
        () => {
          if (!c.closeFailed) releaseWriter(c)
          c.member?.closed(true)
        },
        () => c.member?.closed(false),
      )
    notify()
  }
  // Only a person ends a conversation for good. Quitting the app, a crash or
  // a project change leaves the mark, so the desk fills again next time.
  function keep(c, value) {
    if (!c.member && c.confirmed && (c.bookmarked || (c.resume && c.remember))) void history.keep(conversationKey(c), value).catch(() => {})
  }
  function remember(c) {
    if (c.remember && c.confirmed && c.hostId && c.sent && !c.bookmarked) {
      c.bookmarked = true
      history
        .remember({ ...c, kept: c.state !== 'closed', at: Date.now() })
        .then((draftKey) => {
          if (c.state !== 'closed' && !c.member) {
            // A new conversation can only be kept from its first message on.
            if (c.id === looking) void saveLook()
            c.draftKey = draftKey
            notify()
          }
        })
        .catch(() => {
          c.unkept = true
          if (c.state !== 'closed') {
            append(c, 'note', 'This conversation could not be added to Recent. It is still open here.')
            notify()
          }
        })
    }
  }
  function receive(c, event) {
    if (closed || c.state === 'closed') return
    if (event.type === 'exit') {
      const reason = String(event.text || 'The provider session ended.').slice(0, 1200)
      return lose(c, reason)
    }
    try {
      if (
        event.type === 'ready' &&
        event.hostId &&
        active().some(
          (other) => other !== c && other.provider === c.provider && other.hostId === event.hostId,
        )
      )
        throw Error()
      if (event.type === 'ready' && c.observed && !c.hostId) throw Error()
      hostEvent(c, event)
      if (event.type === 'ready' && c.observed) c.session = c.observed.session
      if (event.type === 'ready' && !claimWriter(c)) throw Error()
      // One bounded checkpoint, kept only in the live service. A new completed
      // exchange supersedes it even when the new text is unsafe to prefill.
      const quiet = c.command && c.messages.at(-1)?.type !== 'text'
      if (event.type === 'done' && c.hasReply && !quiet && !c.member && c.confirmed) {
        c.checkpointNote = completedExchange(c)
        c.checkpoint = c.checkpointNote ? c.turn : undefined
      }
      if (event.type === 'ready' && event.models)
        void models.report(c.provider, event.models, event.is).then((news) => news && !closed && notify())
      if (event.type === 'title') void nameSaved(c)
      if (event.type === 'done') {
        c.tries = 0
        refresher.works(c)
      }
      c.member?.receive(event)
      if (event.type === 'ready' && event.hostId) c.confirmed = true
      remember(c)
      if (event.type === 'done') noteModel(c)
    } catch {
      return lose(c, 'The provider sent a request the office could not safely present.', true)
    }
    notify()
  }
  // Which exact model a family name meant for this conversation, so that it can
  // stay there when the office opens again on a newer provider.
  function noteModel(c) {
    if (!returns(c)) return
    const exact = follows(c) ? exactModel(c) : undefined
    const value = exact && /\d/.test(exact) ? exact : undefined
    if (value === c.modelNoted) return
    c.modelNoted = value
    void place.model(conversationKey(c), value)
  }
  const nameSaved = (c) =>
    returns(c) ? history.updateTopic(conversationKey(c), c.topic ?? '').catch(() => {}) : undefined
  async function resolveSource(id, allowWorkspace = true) {
    const sources = await connections.sources()
    const primary =
      id === null ? sources.find((s) => !s.row || s.row.current) : sources.find((s) => s.row?.id === id)
    const match = primary ?? (allowWorkspace && workspaces ? await workspaces.resolve(id) : undefined)
    const target = await conversationLocation(match)
    if (!target || (match.row?.workspace && match.folder !== target.folder)) return
    const paths = sources.map((s) => s.path).filter(Boolean)
    if (match.row?.workspace)
      return {
        ...target,
        workspace: match.row.label,
        paths: [...paths, target.cwd],
      }
    return { ...target, paths }
  }
  // An added folder shows a patch only while its own Git review is agreed.
  // Commits, branches and worktrees stay with the main project.
  const readable = async (id) => !!(await workspaces?.granted('git'))?.some((s) => s.path && s.row.id === id)
  const reviews = conversationReview(withFolders(connections, workspaces, 'git'), async (id) =>
    resolveSource(id, id !== null && (await readable(id))),
  )
  async function locationsFor(sources) {
    const locations = await Promise.all(sources.map((s) => conversationLocation(s).catch(() => undefined)))
    return locations.filter(Boolean)
  }
  async function savedCard(id) {
    return (await history.list()).find((row) => row.id === id && conversationKey(row) === id)
  }
  // A desk link needs the project's saved identity and a connected physical
  // checkout. It never asks an adapter to discover or open a conversation.
  async function canDiscuss(id) {
    if (closed || !isOpaque(id)) return false
    const locations = await locationsFor(await connections.sources())
    const saved = await savedCard(id)
    return !closed && !!saved && locations.some((t) => t.folder === saved.folder)
  }
  async function catalog() {
    const sources = await connections.sources()
    const paths = sources.map((s) => s.path).filter(Boolean)
    const installed = await Promise.all(
      providers.map(async (p) => {
        try {
          return (await find(p, paths, binary))?.file ? p : null
        } catch {
          return null
        }
      }),
    )
    const locations = await locationsFor(sources)
    const folders = await workspaces?.catalog()
    for (const source of folders?.length ? await workspaces.sources() : []) {
      const target = await conversationLocation(source).catch(() => undefined)
      if (target && target.folder === source.folder)
        locations.push({ ...target, workspace: source.row.label })
    }
    const saved = await history.list().catch(() => null)
    const recent = (saved || []).map((card) => {
      const { id, name, topic, seat, provider, model, at, folder } = card
      const target = locations.find((t) => t.folder === folder)
      return {
        id,
        name,
        topic,
        provider,
        model,
        at,
        seat,
        ...handoverFields(card),
        ...(card.imported && { imported: true }),
        ...(card.mode && { mode: card.mode }),
        ...(target?.workspace && { workspace: target.workspace }),
        ...(card.draftKey && { savedDraft: true }),
        tree: target?.tree ?? null,
        missing: !target,
        ...(claimedElsewhere(provider, card.hostId) &&
          !active().some((c) => sameThread(c, card)) && { elsewhere: true }),
        open: target && active().find((c) => ((c.confirmed && c.handle) || c.settled) && sameThread(c, card))?.id,
      }
    })
    return {
      ...ok,
      installed: installed.filter(Boolean),
      ...(folders && { workspaces: folders }),
      recent,
      historyUnavailable: !saved,
      ...transfer.notices(),
      rows: active().map(overview),
      models: models.lists(),
    }
  }
  async function preview(body, signal, allowWorkspace = true) {
    const { provider, name, topic = '', seat, model = '', remember, tree, resume } = body
    const mode = body.mode === undefined ? '' : body.mode
    if (conversationProblem(body) || !validChatMode(provider, mode)) throw RangeError()
    const source = await resolveSource(tree, allowWorkspace)
    if (!source) return changed
    const card = resume ? await savedCard(resume) : undefined
    if (resume && (!card || card.provider !== provider || card.folder !== source.folder)) return changed
    // Keep provider-specific recovery actions (including Claude's recheck)
    // ahead of the general cross-project lease signal.
    const checked = card?.imported && provider === 'claude' && (await external.check(source, card, signal))
    if (checked && checked.status !== 'ok') return checked
    if (card && claimedElsewhere(provider, card.hostId) && !active().some((c) => sameThread(c, card)))
      return busy
    const exe = await find(provider, source.paths, binary)
    if (closed || signal.aborted) return changed
    if (!exe) return { status: 'missing' }
    const confirm = token()
    if (previews.size >= 16) previews.delete(previews.keys().next().value)
    previews.set(confirm, {
      provider,
      name,
      topic,
      seat,
      model,
      remember,
      mode,
      tree: source.tree,
      ...(source.workspace && { workspace: source.workspace }),
      ...(card?.imported && { imported: true, importStamp: checked?.stamp }),
      ...(body.action === 'observed' && {
        observed: { session: body.session, target: body.target },
      }),
      folder: source.folder,
      resume,
      ...handoverFields(card),
      hostId: card?.hostId,
      stamp: exe.stamp,
      expires: Date.now() + conversationLimits.previewMs,
    })
    return {
      status: 'preview',
      confirm,
      provider,
      folder: source.cwd,
      ...(card?.imported && { imported: true }),
      ...(body.action === 'observed' && { observed: true }),
      binary: exe.file,
      ...(card?.previousProvider && {
        previousProvider: card.previousProvider,
      }),
    }
  }
  async function start(body, signal) {
    const plan = previews.get(body.confirm)
    previews.delete(body.confirm)
    if (!plan || body.trusted !== true || plan.expires <= Date.now()) return { status: 'expired' }
    if (!!plan.pass !== (body.action === 'pass')) return { status: 'expired' }
    if ((plan.imported || plan.observed) && body.released !== true) return { status: 'externalBusy' }
    if (plan.pass) {
      if (chats.get(plan.pass.id)?.leaving) return busy
      return transfer.accept(plan, signal)
    }
    return launch(plan, signal)
  }

  async function connect(c, target, exe, changing = false) {
    const generation = Symbol()
    let met = false
    c.generation = generation
    c.opening = Promise.resolve().then(() => {
      c.job.signal.throwIfAborted()
      return open(c.provider, {
        binary: exe.file,
        stamp: exe.stamp,
        cwd: target.cwd,
        team: !!c.member,
        resumeId: c.hostId,
        ...(c.imported &&
          c.provider !== 'claude' && {
            resolveObserved: async (rows) => {
              const row = nativeRows(c.provider, rows, target, c).find((r) => r.link.hostId === c.hostId)
              if (!row || row.readOnly || (await resolveSource(c.tree))?.folder !== c.folder) throw Error()
              c.job.signal.throwIfAborted()
              return c.hostId
            },
          }),
        ...(c.observed &&
          !c.hostId && {
            resolveObserved: async (rows) => {
              const hostId = observedThread(c.provider, rows, target, c.observed)
              if (!hostId || (await resolveSource(c.tree, false))?.folder !== c.folder) throw Error()
              c.job.signal.throwIfAborted()
              if (
                c.hostId ||
                active().some((other) => other.provider === c.provider && other.hostId === hostId)
              )
                throw Error()
              c.hostId = hostId
              if (!claimWriter(c)) throw Error()
              return hostId
            },
          }),
        model: c.pin || c.model || undefined,
        ...(c.mode && { mode: c.mode }),
        emit: (event) => {
          if (event.type === 'ready' && event.hostId) met = true
          if (generation === c.generation && !(changing && event.type === 'history')) receive(c, event)
        },
        signal: c.job.signal,
      })
    })
    const handle = await c.opening
    if (c.state === 'closed') return false
    c.opening = undefined
    c.handle = handle
    if (!c.confirmed || !met) {
      if (changing) throw Error()
      end(c, 'The provider did not identify this session.')
      return false
    }
    return true
  }

  // The connection is gone, and the person isn't. Say what happened, then try
  // again after a while. A session that keeps breaking waits for its person.
  function lose(c, reason, told = false) {
    if (c.state === 'closed') return
    if (!keepsDesk(c)) return end(c, reason)
    // A failure while reconnecting belongs to that attempt.
    if (c.reconnecting) {
      c.fell = true
      return
    }
    if (told) append(c, 'note', reason)
    if (Date.now() - (c.connectedAt ?? 0) > 600000) c.tries = 0
    drop(c, reason)
    const pause = retryMs[c.tries ?? 0]
    if (pause === 0) void reconnect(c)
    else rest(c)
  }
  function drop(c, reason) {
    clearTimeout(c.retry)
    c.unfinished ||= ['working', 'waiting'].includes(c.state)
    c.lost = true
    c.reason = reason
    c.old = c.handle ?? c.old
    c.generation = c.handle = undefined
    c.state = 'error'
    c.turn = token()
    c.at = Date.now()
    c.prompts.clear()
    c.usage = c.providerLimit = undefined
    if (c.unfinished) c.hasReply = false
    if (c.followUp?.state === 'pending') c.followUp.state = 'incomplete'
  }
  // Away from the provider, still at the desk.
  function rest(c) {
    const pause = retryMs[c.tries ?? 0]
    if (pause !== undefined) c.retry = setTimeout(() => void reconnect(c), pause).unref()
    if (!c.told) {
      c.told = true
      append(c, 'note', 'The connection dropped. ' + c.reason + ' This desk is kept. Send a message to reconnect.')
    }
    notify()
  }
  // Reopen the same thread at the same desk. Nothing is sent, replayed or
  // approved. The folder, application and thread are verified again.
  function reconnect(c) {
    return (c.reconnecting ??= attempt(c).finally(() => {
      c.reconnecting = undefined
      if (c.state !== 'closed' && !c.handle) rest(c)
    }))
  }
  async function attempt(c) {
    clearTimeout(c.retry)
    c.tries = (c.tries ?? 0) + 1
    c.fell = false
    c.state = 'starting'
    const was = exactModel(c)
    notify()
    try {
      let target, exe
      c.opening = Promise.resolve().then(async () => {
        await c.old?.close()
        c.old = undefined
        c.closeFailed = false
        target = await resolveSource(c.tree)
        if (!target || target.folder !== c.folder) throw Error()
        exe = await find(c.provider, target.paths, binary)
        if (!exe) throw Error()
        // Nothing was said yet, so there is no thread to look for.
        if (!c.sent && !c.resume && !c.observed) {
          releaseWriter(c)
          c.hostId = undefined
        }
        if (
          c.imported &&
          c.provider === 'claude' &&
          (await external.check(target, c, c.job.signal, undefined, c)).status !== 'ok'
        )
          throw Error()
        c.job.signal.throwIfAborted()
      })
      await c.opening
      c.stamp = exe.stamp
      c.confirmed = false
      if (!(await connect(c, target, exe, true))) return false
      if (c.fell || !(await keepModel(c, target, exe, was))) throw Error()
      if (c.state === 'starting') c.state = 'idle'
      append(
        c,
        'note',
        c.unfinished
          ? 'The connection dropped and is back. The last reply may be incomplete. Check what was done before asking again.'
          : 'The connection dropped and is back.',
      )
      c.connectedAt = Date.now()
      c.lost = c.reason = c.unfinished = c.told = undefined
      notify()
      return true
    } catch {
      if (c.state === 'closed') return false
      c.old = c.handle ?? c.old
      c.opening = c.generation = c.handle = undefined
      // The thread was verified before. Only this attempt at it failed.
      c.confirmed = !!c.hostId
      c.state = 'error'
      await c.old?.close().then(
        () => (c.old = undefined),
        () => {},
      )
      return false
    }
  }

  // Conversations that were open when the office closed return to their desks,
  // one at a time. Each came from a link the person kept, and passes the same
  // folder, application and ownership checks as opening it by hand. Whoever
  // can't be verified stays away until someone welcomes them back.
  async function reopen(body, card, target, signal) {
    try {
      // Nobody is here to confirm it was closed elsewhere, so ask Claude.
      if (card.provider === 'claude' && (await external.check(target, card, signal)).status === 'externalBusy')
        return { status: 'externalBusy' }
      const result = await preview(body, signal)
      const plan = result.status === 'preview' && previews.get(result.confirm)
      if (!plan) return result
      previews.delete(result.confirm)
      return await launch(plan, signal)
    } catch {
      return unavailable
    }
  }
  function comeBack() {
    returning ??= (async () => {
      const cards = (await history.list().catch(() => [])).filter((card) => card.kept)
      if (!cards.length) return
      const { signal } = leaving
      const { open: left } = await place.read()
      const locations = [
        ...(await locationsFor(await connections.sources())),
        ...(await locationsFor((await workspaces?.sources()) ?? [])),
      ]
      for (const card of cards.reverse()) {
        if (closed || signal.aborted) return
        const target = locations.find((t) => t.folder === card.folder)
        if (!target || active().some((c) => c.seat === card.seat || sameThread(c, card))) continue
        const { provider, name, topic, seat, model, mode } = card
        const wanted = { provider, name, topic, seat, model, tree: target.tree, resume: card.id, remember: true }
        // An app that just closed can take a moment to let go of a thread.
        for (let tries = 0; tries < 3; tries++) {
          const result = await reopen({ ...wanted, ...(mode && { mode }) }, card, target, signal)
          const c = result.status === 'ok' && chats.get(result.id)
          if (c && card.id === left) {
            c.wasOpen = true
            notify()
          }
          if (!['busy', 'externalBusy'].includes(result.status)) break
          await pause(settleMs, undefined, { signal })
        }
      }
    })().catch(() => {})
    return ok
  }

  // Close one provider process and open the same thread in another. The old
  // one always ends first. Nothing is sent and no message is replayed.
  async function swap(c, target, exe, signal) {
    const old = c.handle
    c.generation = c.handle = undefined
    c.opening = Promise.resolve().then(async () => {
      try {
        await old?.close()
      } catch (error) {
        c.closeFailed = true
        c.old = old
        throw error
      }
      if (c.job.signal.aborted || signal?.aborted || (await resolveSource(c.tree))?.folder !== c.folder)
        throw Error()
      // Nothing was said yet, so there is no thread to come back to.
      if (!c.sent && !c.resume && !c.observed) {
        releaseWriter(c)
        c.hostId = undefined
      }
      if (
        c.imported &&
        c.provider === 'claude' &&
        (await external.check(target, c, signal ?? c.job.signal, undefined, c)).status !== 'ok'
      )
        throw Error()
    })
    await c.opening
    if (c.job.signal.aborted || signal?.aborted) throw Error()
    if (!(await connect(c, target, exe, true))) return false
    c.stamp = exe.stamp
    return true
  }

  // After an update, a family name can point at a newer model. Stay on the
  // one this conversation was using until its person moves it. Following a
  // different default is fine when that model was already there to choose.
  async function keepModel(c, target, exe, was) {
    const now = c.provider === 'claude' ? resolved(c) : c.actualModel
    if (c.member || c.pin || !follows(c) || !was || !now || !/\d/.test(was) || bareModel(was) === bareModel(now))
      return true
    await models.ready()
    // Somebody chose another default. That model was already there to choose.
    const chosen = !c.model && (sameFamily(was, now) ? models.familiar : (...a) => !models.arrived(...a))(c.provider, now)
    const offered = [...(c.is?.values() ?? []), ...(c.models ?? [])].map(bareModel)
    const gone = offered.length && !offered.includes(bareModel(was))
    if (chosen || gone) {
      append(c, 'note', (gone ? modelName(was) + ' is no longer offered. ' : '') + 'This conversation is now on ' + modelName(now) + '.')
      return true
    }
    const wide = (c.model.endsWith('[1m]') || resolved(c)?.endsWith('[1m]')) && !was.endsWith('[1m]')
    c.pin = c.actualModel = was + (wide ? '[1m]' : '')
    return swap(c, target, exe)
  }

  // Somebody who is resting carries on in the updated provider. The person at
  // the desk sees no change, and a message sent meanwhile waits its turn.
  const resting = (c) =>
    !!(
      c.handle &&
      c.settled &&
      c.confirmed &&
      !c.member &&
      c.state === 'idle' &&
      (c.hasReply || c.resume) &&
      !c.lock &&
      !c.leaving &&
      !c.interrupting &&
      !c.reconnecting &&
      !c.freshening &&
      !c.passPending &&
      !c.prompts.size
    )
  async function freshen(c, exe) {
    const was = exactModel(c)
    const work = (async () => {
      try {
        const target = await resolveSource(c.tree)
        if (!target || target.folder !== c.folder) throw Error()
        if (!(await swap(c, target, exe)) || !(await keepModel(c, target, exe, was))) return false
        c.renewed = true
        return true
      } catch {
        if (c.state !== 'closed') lose(c, 'The updated ' + hosts[c.provider] + ' did not start.')
        return false
      } finally {
        c.freshening = undefined
        notify()
      }
    })()
    c.freshening = work
    return work
  }
  const refresher = providerRefresh({
    people: () => (closed ? [] : active().filter(resting)),
    find: async (c) => {
      const target = await resolveSource(c.tree)
      return target && find(c.provider, target.paths, binary)
    },
    move: freshen,
    everyMs: freshMs,
  })

  // An empty conversation at the same desk, as /clear does in a terminal. The
  // earlier one keeps its place in Recent.
  async function startOver(c, name, target, signal) {
    const exe = await find(c.provider, target.paths, binary)
    if (signal.aborted || closed || !c.handle) return changed
    if (!exe) return { status: 'missing' }
    const saved = returns(c)
    const key = conversationKey(c)
    c.state = 'starting'
    c.turn = token()
    notify()
    try {
      const old = c.handle
      c.generation = c.handle = undefined
      await old.close().catch((error) => {
        c.closeFailed = true
        c.old = old
        throw error
      })
      keep(c, false)
      if (saved) void place.forget(key)
      Object.assign(c, {
        messages: [],
        length: 0,
        sent: false,
        hasReply: false,
        bookmarked: false,
        draftKey: undefined,
        previousCharacter: c.previousCharacter ?? key,
      })
      for (const field of ['resume', 'imported', 'observed', 'trimmed', 'checkpoint', 'checkpointNote', 'followUp', 'usage', 'providerLimit', 'typed', 'modelNoted', 'interrupted'])
        c[field] = undefined
      if (name) c.topic = name
      if (!(await swap(c, target, exe, signal))) return unavailable
      c.state = 'idle'
      append(c, 'note', saved ? 'Started over. The earlier conversation is in Recent.' : 'Started over.')
      notify()
      return ok
    } catch {
      lose(c, 'The new conversation did not open.')
      return unavailable
    }
  }

  // All three adapters can start with selected options. Never run two
  // writers, synthesize a user turn, or replay a provider's message log.
  async function configure(c, body, target, signal) {
    const { model, mode, trusted, turn } = body
    if (
      trusted !== true ||
      typeof model !== 'string' ||
      !validChatMode(c.provider, mode) ||
      conversationProblem({ ...c, model })
    )
      throw RangeError()
    const ready = () =>
      !closed &&
      !signal.aborted &&
      c.handle &&
      c.confirmed &&
      c.turn === turn &&
      !c.member &&
      c.state === 'idle' &&
      (c.hasReply || c.resume || !c.sent) &&
      !c.files.size &&
      !c.prompts.size
    if (!ready()) return busy
    if (c.model === model && c.mode === mode && !c.pin) return ok
    const exe = await find(c.provider, target.paths, binary)
    if (!ready()) return changed
    if (!exe) return { status: 'missing' }
    const before = { model: c.model, mode: c.mode, pin: c.pin, actualModel: c.actualModel }
    c.state = 'starting'
    c.turn = token()
    notify()
    try {
      c.model = model
      c.mode = mode
      c.pin = c.actualModel = c.usage = undefined
      if (!(await swap(c, target, exe, signal))) return unavailable
      c.state = 'idle'
      append(c, 'note', 'Reconnected with the selected provider settings.')
      noteModel(c)
      if (c.remember && (c.bookmarked || c.resume)) {
        const saved = await savedCard(conversationKey(c)).catch(() => null)
        if (saved)
          await history
            .updateOptions(saved.id, model, mode)
            .catch(() => append(c, 'note', 'The new settings could not be saved in Recent.'))
      }
      notify()
      return ok
    } catch {
      // Go back to the settings that worked, at the same desk.
      Object.assign(c, before)
      lose(c, 'Could not verify the new settings. The earlier ones still apply.', true)
      return { status: 'resumeFailed' }
    }
  }
  async function launch(plan, signal, member, handover) {
    const target = await resolveSource(plan.tree, !plan.observed && (!member || !!plan.workspace))
    if (!target || target.folder !== plan.folder || (member && target.workspace !== plan.workspace))
      return changed
    const exe = await find(plan.provider, target.paths, binary)
    if (!exe || exe.stamp !== plan.stamp) return changed
    if (plan.autoTree && !(await checkFolders([plan]))) return changed
    if (plan.resume) {
      const card = await savedCard(plan.resume)
      if (
        !card ||
        !sameThread(plan, card) ||
        card.previousProvider !== plan.previousProvider ||
        card.previousCharacter !== plan.previousCharacter
      )
        return changed
      if (!!plan.imported !== !!card.imported) return changed
      if (plan.imported && plan.provider === 'claude') {
        const result = await external.check(target, card, signal, plan.importStamp, undefined, true)
        if (result.status !== 'ok') return result
        if (result.messages) plan.excerpt = result.messages
      } else if (!member && plan.provider === 'claude') {
        // Recent text is a courtesy here. The thread resumes without it.
        const result = await external
          .check(target, card, signal, undefined, undefined, true)
          .catch(() => undefined)
        if (result?.messages) plan.excerpt = result.messages
      }
      if (!member && card.voice) plan.voice = card.voice
      if (!member) plan.draftKey = card.draftKey ?? null
    }
    if (plan.observed) {
      if (plan.provider === 'claude') {
        const result = await external.observed(target, plan.observed.session, signal)
        if (result.status !== 'ok') return { status: result.status }
        plan.hostId = result.hostId
        plan.imported = true
      }
    }
    if (plan.workspace && (await resolveSource(plan.tree))?.folder !== plan.folder) return changed
    if (closed || signal.aborted) return changed
    if (!member && plan.expires <= Date.now()) return { status: 'expired' }
    const source = handover?.source
    if (source && !eligible(source, handover.turn, handover.recover)) return changed
    if (
      (!source && active().length >= conversationLimits.active) ||
      active().some(
        (c) =>
          (c !== source && c.seat === plan.seat) ||
          (c.provider === plan.provider && c.hostId && c.hostId === plan.hostId),
      )
    )
      return busy
    for (const c of chats.values()) if (c.state === 'closed') chats.delete(c.id)
    const id = token()
    const c = {
      ...plan,
      localLease: open === defaultOpen,
      ...(plan.observed && { resume: true }),
      member,
      id,
      session: id,
      project: target.project,
      state: 'starting',
      at: Date.now(),
      messages: [],
      length: 0,
      prompts: new Map(),
      files: new Map(),
      job: new AbortController(),
      turn: token(),
    }
    if (!claimWriter(c)) return busy
    // Open offstage. A failed startup leaves the original provider available.
    if (source) arriving.add(c)
    else {
      chats.set(id, c)
      notify()
    }
    const cancel = () => end(c, 'Opening cancelled.')
    signal.addEventListener('abort', cancel, { once: true })
    source?.job.signal.addEventListener('abort', cancel, { once: true })
    try {
      if (!(await connect(c, target, exe))) return unavailable
      if (source) {
        const current = await resolveSource(plan.tree)
        if (
          closed ||
          signal.aborted ||
          c.state !== 'starting' ||
          c.prompts.size ||
          !eligible(source, handover.turn, handover.recover) ||
          current?.folder !== plan.folder ||
          active().some((other) => other.provider === c.provider && other.hostId === c.hostId)
        ) {
          end(c)
          return changed
        }
        if (plan.expires <= Date.now()) {
          end(c)
          return { status: 'expired' }
        }
        // No await between the final stale check and the seat change. After
        // this point a lost acknowledgement must never dispatch a retry.
        source.job.signal.removeEventListener('abort', cancel)
        signal.removeEventListener('abort', cancel)
        keep(source, false)
        end(source)
        arriving.delete(c)
        chats.set(id, c)
        c.state = 'idle'
        c.passPending = true
        const result = await operation(c, { action: 'send', turn: c.turn, text: handover.text }, signal)
        if (result.status !== 'ok' || c.state === 'closed') {
          end(c, 'Handover delivery unconfirmed. Check provider history before continuing.')
          return { status: 'uncertain', id }
        }
        delete c.passPending
        c.settled = true
        c.connectedAt = Date.now()
        notify()
        return { ...ok, id }
      }
      // Before they look ready, so nobody types over what they had left.
      const left = c.resume && !member ? await place.read() : undefined
      if (c.state === 'closed') return unavailable
      if (left) {
        c.modelNoted = left.models.get(conversationKey(c))
        if (!(await keepModel(c, target, exe, c.modelNoted))) return unavailable
      }
      if (c.excerpt) {
        if (!c.messages.length) hostEvent(c, { type: 'history', messages: c.excerpt })
        delete c.excerpt
      }
      if (c.resume)
        append(
          c,
          'note',
          c.messages.length
            ? 'Resumed with recent messages from the provider.'
            : 'Resumed with provider context. Only messages from this visit are shown.',
        )
      if (left) {
        const key = conversationKey(c)
        const { drafts, cut } = left
        c.typed = drafts.get(key)
        c.jotted = !!c.typed
        if (cut.has(key)) {
          append(c, 'note', 'The office closed before the last reply finished. Check what was done before asking again.')
          void place.cut([key], false)
        }
      }
      if (c.state === 'starting') c.state = 'idle'
      c.settled = true
      c.connectedAt = Date.now()
      if (c.resume && c.remember) keep(c, true)
      notify()
      return { ...ok, id }
    } catch {
      end(c, 'Could not connect to the provider. Check its installation, account and project access.')
      return plan.resume || plan.observed ? { status: 'resumeFailed' } : unavailable
    } finally {
      signal.removeEventListener('abort', cancel)
      source?.job.signal.removeEventListener('abort', cancel)
      arriving.delete(c)
    }
  }

  // A draft is a user-selected copy in a personal, remembered thread.
  // The adapter must already have identified the thread. Never take its
  // native ID, provider, folder or saved-card ID from the caller.
  async function draftOperation(c, b, signal) {
    if (!isOpaque(b.draftKey) && !(b.action === 'saveDraft' && b.draftKey === null)) throw RangeError()
    const current = () =>
      !closed &&
      !signal.aborted &&
      c.handle &&
      c.confirmed &&
      !c.member &&
      !c.leaving &&
      c.state !== 'closed' &&
      c.turn === b.turn &&
      c.draftKey === b.draftKey
    if (!current()) return changed
    const id = conversationKey(c)
    if (b.action === 'readDraft') {
      const text = await history.readDraft(id, b.draftKey)
      const target = await resolveSource(c.tree)
      return current() && target?.folder === c.folder && text !== undefined ? { ...ok, text } : changed
    }
    if (b.action === 'saveDraft' && !validDraft(b.text)) return { status: 'draftSize' }
    const key = await history.updateDraft(id, b.draftKey, b.action === 'saveDraft' ? b.text : null, current)
    if (key === undefined) return changed
    c.draftKey = key
    notify()
    return ok
  }

  async function operation(c, b, signal, delivery) {
    if (b.action === 'close') {
      keep(c, false)
      if (returns(c)) void place.forget(conversationKey(c))
      end(c)
      chats.delete(c.id)
      await c.closing
      return ok
    }
    if (c.state === 'closed') return changed
    // Unsent text, kept so that closing the office loses nothing.
    if (b.action === 'jot') {
      if (typeof b.text !== 'string' || b.text.length > conversationLimits.message) throw RangeError()
      if (c.member || b.turn !== c.turn) return changed
      c.typed = b.text
      c.jotted = false
      if (returns(c)) {
        const saved = await place.draft(conversationKey(c), b.text)
        if (c.typed === b.text) c.jotted = saved
      }
      return { ...ok, saved: c.jotted }
    }
    if (b.action === 'commands') return { ...ok, commands: c.member ? [] : deskCommands(c.provider, c.commands) }
    // Moving to an updated provider takes a moment. Whatever comes waits.
    if (c.freshening) {
      await c.freshening
      if (signal.aborted || closed || c.state === 'closed') return changed
    }
    // Writing to somebody whose connection dropped is reason enough to look
    // for them again. The message goes once, and only if they're back.
    if (!c.handle && c.lost && b.action === 'send') {
      if (b.turn !== c.turn) return changed
      const { turn } = c
      await reconnect(c)
      if (signal.aborted || closed || c.state === 'closed' || c.turn !== turn) return changed
      if (!c.handle) return { status: 'lost' }
    }
    if (!c.handle && !(c.lost && ['attach', 'detach', 'discard'].includes(b.action))) return changed
    if (c.leaving || (c.lock && ['attach', 'detach', 'discard'].includes(b.action))) return busy
    if (b.action === 'voice') {
      if (c.member || !c.confirmed || !validVoice(b.voice)) throw RangeError()
      c.voice = b.voice
      const saved = await history.updateVoice(conversationKey(c), b.voice)
      notify()
      return { ...ok, saved: !!saved }
    }
    if (b.action === 'interrupt') {
      if (b.turn !== c.turn || !['working', 'waiting'].includes(c.state) || c.interrupting) return changed
      c.member?.interrupt()
      // The UI turn key rotates when switching projects, even if the
      // provider is still processing this interruption.
      c.interrupted = true
      c.interrupting = true
      try {
        await c.handle.interrupt()
        return ok
      } catch {
        lose(c, 'The provider did not confirm interruption. Check the project before retrying.', true)
        return unavailable
      } finally {
        c.interrupting = false
      }
    }
    if (b.action === 'detach' || b.action === 'discard') {
      if (b.action === 'discard') c.files.clear()
      else c.files.delete(b.file)
      notify()
      return ok
    }
    if (b.action === 'attach') {
      const file = stageFile(c.files, b)
      notify()
      return { ...ok, file }
    }
    const patch = b.action === 'review' || b.expected
    if (
      c.workspace &&
      (isInspection(b.action) || b.expected || b.delivery || b.worktree) &&
      !(patch && !b.delivery && !b.worktree && (await readable(c.tree)))
    )
      return unavailable
    if (isInspection(b.action)) return reviews.inspect(c, b.action, signal)
    if (c.lock) return busy
    c.lock = true
    try {
      const target = await resolveSource(c.tree)
      if (!target || target.folder !== c.folder) {
        end(c, 'The checkout changed. Reopen the conversation in its original folder.')
        return changed
      }
      if (signal.aborted || closed || !c.handle || c.interrupting) return changed
      if (b.action === 'configure') return await configure(c, b, target, signal)
      if (['saveDraft', 'readDraft', 'clearDraft'].includes(b.action))
        return await draftOperation(c, b, signal)
      if (b.action === 'respond') {
        const request = c.prompts.get(b.key)
        if (!request || c.state !== 'waiting') return changed
        const { data, native } = request
        let response
        const passed = b.decision === 'deny' || (b.decision === 'skip' && data.optional)
        if (data.type === 'question' && passed && !('answer' in b)) {
          response = { decision: b.decision }
        } else if (data.type === 'approval') {
          if ('answer' in b || !data.options.includes(b.decision)) throw RangeError()
          response = { decision: b.decision }
        } else {
          if ('decision' in b) throw RangeError()
          response = { answer: checkedText(b.answer) }
          if (data.rule && readAnswer(data.rule, b.answer, data.choices).problem) throw RangeError()
        }
        const choice = response.answer
          ? 'Answered'
          : response.decision === 'deny'
            ? 'Declined'
            : response.decision === 'skip'
              ? 'Skipped'
              : data.scope === 'connector'
                ? 'Agreed'
                : data.scope === 'turn'
                  ? 'Allowed for this turn'
                  : 'Allowed once'
        append(c, 'note', choice + ' · ' + data.title + (response.answer ? '\n' + response.answer : ''))
        c.prompts.delete(b.key)
        if (!c.prompts.size) c.state = 'working'
        notify()
        try {
          await c.handle.respond(native, response)
        } catch {
          lose(c, 'Could not confirm that response. It was not sent again.', true)
          return unavailable
        }
        return ok
      }
      if (b.action !== 'send' || c.turn !== b.turn) return changed
      if (!['idle', 'error'].includes(c.state) || c.prompts.size) return busy
      if (
        'intake' in b &&
        (b.intake !== true || !isReception(c) || delivery || b.expected || b.delivery || b.worktree)
      )
        throw RangeError()
      let valid
      if (b.expected || b.delivery || b.worktree) {
        valid = await reviews.verify(c, b, signal)
        if (signal.aborted || closed || !c.handle || c.turn !== b.turn || c.interrupting) return changed
        if (!valid) return { status: 'staleReview' }
        if (!['idle', 'error'].includes(c.state) || c.prompts.size) return busy
      }
      const text = checkedText(b.text)
      const plain = !c.member && !delivery && !b.expected && !b.delivery && !b.worktree
      const command = plain ? recognized(deskCommands(c.provider, c.commands), text) : undefined
      const done = command && (await officeCommand(c, command, b, target, signal))
      if (done?.status === 'ok' && c.typed) {
        c.typed = undefined
        if (returns(c)) void place.draft(conversationKey(c), '')
      }
      if (done?.status) return { ...done, command: true }
      const { names, images, appendix } = submittedFiles(c.files, b.attachments)
      if (done && names.length) return { status: 'commandFiles' }
      if (images.length && c.handle.images === false) return { status: 'noImages' }
      const planned = b.intake && !command
      const hints = planned ? await intakeTools(text, c.handle, signal) : ''
      if (
        b.intake &&
        (signal.aborted ||
          closed ||
          !c.handle ||
          c.turn !== b.turn ||
          c.interrupting ||
          c.leaving ||
          !['idle', 'error'].includes(c.state))
      )
        return changed
      const message = (planned ? intakeGuide + hints : '') + text + appendix
      if (Buffer.byteLength(message) > conversationLimits.combinedTextBytes) throw RangeError()
      if (c.member && !(delivery ? c.member.authorized(delivery.job) : c.member.manual()))
        return { status: 'limited' }
      c.turn = token()
      c.at = Date.now()
      c.state = 'working'
      c.interrupted = false
      c.command = command && { name: command.command.name, replied: c.hasReply }
      c.hasReply = false
      c.sent = true
      c.usage = c.providerLimit = undefined
      if (c.renewed) append(c, 'note', 'Now on the updated ' + hosts[c.provider] + '.')
      c.renewed = undefined
      append(c, 'user', (delivery?.label ?? text) + (names.length ? '\n📎 ' + names.join(', ') : ''))
      if (valid) recordReview(c, valid)
      for (const id of b.attachments || []) c.files.delete(id)
      notify()
      try {
        await (done?.run ? c.handle.run(done.run, command.args) : c.handle.send(message, images, ...(command ? [true] : [])))
      } catch {
        lose(c, 'The provider did not confirm this message. It was not retried.', true)
        return unavailable
      }
      if (c.typed) {
        c.typed = undefined
        if (returns(c)) void place.draft(conversationKey(c), '')
      }
      // Persist an accepted first send even if the client has not emitted a delta.
      if (!closed && c.state !== 'closed') remember(c)
      // Failure to tidy a saved copy must never make an accepted send
      // look like it failed, or delete a newer edit from another window.
      if (c.draftKey && !c.member) {
        const id = conversationKey(c)
        const key = c.draftKey
        try {
          if (
            (await history.readDraft(id, key)) === text &&
            (await history.updateDraft(id, key, null, () => c.draftKey === key)) === null
          ) {
            c.draftKey = null
            notify()
          }
        } catch {
          append(c, 'note', 'Message sent. Check the saved local draft before restoring it.')
          notify()
        }
      }
      return command ? { ...ok, command: true } : ok
    } finally {
      c.lock = false
    }
  }

  // Commands the office carries out, because the provider would only read them
  // as text or because they change what this desk is connected to. A status is
  // the whole answer. Otherwise the message goes on to the provider.
  async function officeCommand(c, { command, args }, b, target, signal) {
    const has = (c.commands ?? []).some((other) => other.name === command.name)
    if (command.name === 'clear') {
      const name = args.replace(/\s+/g, ' ')
      if (!validTopic(name) || name === intakeTopic) return { status: 'badName' }
      if (c.state !== 'idle' || b.attachments?.length || c.files.size) return { status: 'commandFiles' }
      return startOver(c, name, target, signal)
    }
    if (command.name === 'model') {
      const wanted = args.toLowerCase()
      const known = [...(c.models ?? []), ...(c.is?.keys() ?? []), ...chatModels(c.provider).map((m) => m.value)]
      if (!wanted || !(known.includes(wanted) || [...(c.is?.values() ?? [])].includes(wanted)))
        return { status: 'unknownModel' }
      return configure(c, { model: wanted, mode: c.mode ?? '', trusted: true, turn: b.turn }, target, signal)
    }
    if (command.name === 'rename' && !(has && (c.provider === 'claude' || !args))) {
      const name = args.replace(/\s+/g, ' ')
      if (!name || !validTopic(name) || name === intakeTopic || isReception(c)) return { status: 'badName' }
      // The provider's own list shows the same name where it takes one.
      if (!has) await c.handle.rename?.(name)?.catch(() => {})
      c.topic = name
      await nameSaved(c)
      if (has) return
      append(c, 'note', 'Renamed to ' + name + '.')
      notify()
      return ok
    }
    if (!has && c.handle.run) return { run: command.name }
  }

  async function request(body, signal = new AbortController().signal) {
    validate(body)
    body = reviewedMessage(body) ?? body
    if (closed || signal.aborted) return changed
    try {
      switch (body.action) {
        case 'status':
          if (body.revision === revision) await wait(signal)
          return snapshot(body.id)
        case 'catalog':
          return await catalog()
        case 'previewHistory':
        case 'nativeHistory':
        case 'rememberNative':
          return await browse(body, signal)
        case 'claudeHistory':
        case 'rememberClaude':
          return await external.request(body, signal)
        case 'tools': {
          const visible = await toolVisibility(body.names, signal)
          return closed || signal.aborted ? changed : { ...ok, visible }
        }
        case 'observed':
          return await preview({ ...body, remember: true }, signal, false)
        case 'preview':
          return await preview(body, signal)
        case 'comeBack':
          return comeBack()
        case 'modelSeen':
          await models.seen(body.note)
          notify()
          return ok
        // Which desk is open, so the office can open it again next time.
        case 'look': {
          for (const c of active()) c.wasOpen = undefined
          looking = body.id
          await saveLook()
          return ok
        }
        case 'previewPass':
          return await transfer.prepare(body, signal)
        case 'withdrawPass':
          return transfer.withdraw(body)
        case 'pass':
        case 'open':
          return await start(body, signal)
        case 'forget':
          if (!body.resume) throw RangeError()
          await history.forget(body.resume)
          void place.forget(body.resume)
          for (const c of active()) if (c.confirmed && conversationKey(c) === body.resume) delete c.draftKey
          notify()
          return ok
      }
      const c = chats.get(body.id)
      return c ? await operation(c, body, signal) : changed
    } catch (error) {
      if (error instanceof RangeError) throw RangeError()
      return unavailable
    }
  }
  // On a project switch, keep the native prompt but retire the old UI's
  // authority. A resumed page must fetch fresh turn and decision keys.
  function suspend() {
    previews.clear()
    for (const c of arriving) end(c)
    for (const c of active()) {
      c.turn = token()
      const entries = [...c.prompts.values()]
      c.prompts.clear()
      for (const item of entries) {
        const key = token()
        item.data = { ...item.data, key }
        item.attentionId = token()
        c.prompts.set(key, item)
      }
    }
    notify()
  }

  async function recheck() {
    for (const c of active()) {
      // A slow disk or a busy Git is no reason to send someone home. Every
      // message verifies the folder again before it reaches the provider.
      const source = await resolveSource(c.tree).catch((error) => (error?.code === 'ENOENT' ? null : c))
      if (source?.folder !== c.folder) end(c, 'This checkout was disconnected.')
    }
  }
  // What closing now would really lose. A saved conversation that is resting
  // comes back with its unsent text, so it isn't here.
  function leavingBehind() {
    const count = { working: 0, waiting: 0, unsaved: 0 }
    for (const c of active()) {
      if (c.state === 'waiting') count.waiting++
      else if (c.state === 'working' || c.passPending) count.working++
      else if (c.member || c.files.size || (c.typed && !c.jotted) || (c.sent && !returns(c))) count.unsaved++
    }
    return count
  }
  async function close() {
    const cut = active().filter((c) => returns(c) && (c.unfinished || ['working', 'waiting'].includes(c.state)))
    if (cut.length) void place.cut(cut.map(conversationKey))
    closed = true
    refresher.stop()
    leaving.abort()
    previews.clear()
    for (const c of arriving) end(c)
    for (const c of active()) end(c)
    notify()
    await Promise.allSettled([...chats.values(), ...arriving].map((c) => c.closing))
    chats.clear()
    await Promise.all([history.flush(), place.flush(), models.flush()])
  }
  // Team grants never cross the HTTP boundary. Each one is built using
  // the ordinary preview and rechecked at launch, even for delayed tasks.
  async function checkFolders(grants) {
    const automatic = grants.filter((g) => g.autoTree)
    for (const g of automatic) {
      if (!(await writerAvailable(connections, g)) || (await resolveSource(g.tree))?.folder !== g.folder)
        return false
    }
    for (const g of grants) {
      if (!g.workspace) continue
      const current = await resolveSource(g.tree).catch(() => undefined)
      if (g.autoTree || current?.workspace !== g.workspace || current.folder !== g.folder) return false
    }
    return !automatic.some((g) => occupied(g.tree) || active().some((c) => c.folder === g.folder))
  }
  async function prepareMember(
    { name, seat, provider, tree, workspace, autoTree, autoHead, autoBranch },
    signal,
  ) {
    const linked = workspace === true && !autoTree
    const result = await preview({ name, seat, provider, tree, remember: false }, signal, linked)
    if (result.status !== 'preview') return result
    const grant = previews.get(result.confirm)
    previews.delete(result.confirm)
    if (!grant || active().some((c) => c.seat === seat)) return busy
    if (linked !== !!grant.workspace) return changed
    if (autoTree) {
      if (!grant.tree) return { status: 'folderChanged' }
      Object.assign(grant, { autoTree, autoHead, autoBranch })
      if (!(await checkFolders([grant]))) return { status: 'folderChanged' }
    }
    return {
      grant,
      location: {
        folder: result.folder,
        binary: result.binary,
        ...(linked && { workspace: true }),
      },
    }
  }
  async function openMember(grant, binding, signal) {
    const result = await launch(grant, signal, binding).catch(() => unavailable)
    return result.id && chats.get(result.id)
  }
  function sendMember(chat, text, job, label, signal) {
    return operation(chat, { action: 'send', text, turn: chat.turn }, signal, {
      job,
      label,
    }).catch(() => unavailable)
  }
  // The folder an open desk works in, checked again on every use.
  async function folderOf(id) {
    const c = chats.get(id)
    if (!c || closed || c.state === 'closed') return
    const source = await resolveSource(c.tree).catch(() => undefined)
    return source && source.folder === c.folder && chats.get(id) === c ? source.cwd : undefined
  }
  return {
    request,
    folderOf,
    canDiscuss,
    recheck,
    suspend,
    close,
    leaving: leavingBehind,
    count: (tree) => (tree === undefined ? active().length : active().filter((c) => c.tree === tree).length),
    matchesDesk: (matches) =>
      active().some((c) => c.confirmed && matches(c.name, c.topic, conversationKey(c), c.previousCharacter)),
    // Private desktop intake only. The native id, messages, prompts and
    // drafts stay with their existing owner.
    intakeDesks: () =>
      active()
        .filter((c) => c.confirmed && !c.member && isOpaque(c.session))
        .map(({ session, provider, folder, tree, name, topic }) => ({ session, provider, folder, tree, name, topic })),
    // Native-only snapshot. A desk and its observed hook share an opaque
    // session key. No decision keys, names, prompts or messages leave here.
    campusDesks: () =>
      active()
        .filter((c) => c.confirmed && isOpaque(c.session))
        .map(({ session, tree, state, prompts }) => ({
          session,
          tree,
          working: state === 'working',
          attention: state === 'waiting' ? prompts.values().next().value?.data.type : undefined,
        })),
    prepareMember,
    checkFolders,
    openMember,
    sendMember,
    memberChanged: notify,
    receipt(chat, senders, kind) {
      if (!senders.length || chat.state === 'closed') return
      chat.receipts = senders
        .filter((c) => c.state !== 'closed' && c.member?.id === chat.member?.id)
        .map((c) => ({
          id: token(),
          from: c.session,
          kind,
          at: Date.now(),
        }))
      notify()
    },
    endMember: (c) => end(c),
  }
}
