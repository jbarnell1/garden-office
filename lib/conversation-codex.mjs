import { spawn } from 'node:child_process'
import { realpath } from 'node:fs/promises'
import { basename, delimiter, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { nativeCli } from '../desktop/reader.mjs'
import { digest } from '../observer/events.mjs'
import { threadId } from '../public/codex-link.js'
import { imageType } from './conversation-files.mjs'
import { codexRpc, initialize } from './conversation-codex-rpc.mjs'
import { prompts } from './conversation-codex-requests.mjs'

const win = process.platform === 'win32'
const executable = win ? 'codex.exe' : 'codex'
const absolute = (path) =>
  typeof path === 'string' &&
  isAbsolute(path) &&
  (!win || /^[a-z]:[\\/]/i.test(path)) &&
  !/[\p{Cc}\p{Bidi_Control}]/u.test(path)
const outside = (roots, path) =>
  absolute(path) &&
  roots.every((root) => {
    const part = relative(root, path)
    return isAbsolute(part) || part === '..' || part.startsWith('..' + sep)
  })

// The npm package delegates to a native target in its platform dependency.
// Resolve that file directly, without evaluating package code or .cmd shims.
async function npmTargets(path, roots) {
  const platform = { win32: 'pc-windows-msvc', darwin: 'apple-darwin', linux: 'unknown-linux-musl' }[
    process.platform
  ]
  const cpu = { arm64: 'aarch64', x64: 'x86_64' }[process.arch]
  if (!cpu || !platform) return []
  const launcher = win ? join(dirname(path), 'node_modules/@openai/codex/bin/codex.js') : path
  const script = await realpath(launcher).catch(() => null)
  if (!outside(roots, script) || !script.endsWith(sep + join('@openai/codex/bin/codex.js'))) return []
  const pkg = dirname(dirname(script))
  const target = 'codex-' + process.platform + '-' + process.arch
  return [join(pkg, 'node_modules/@openai', target), join(dirname(pkg), target), pkg].flatMap((root) =>
    ['bin', 'codex'].map((folder) => join(root, 'vendor', cpu + '-' + platform, folder, executable)),
  )
}

// A PATH entry is a candidate for user confirmation, never an authorization.
// Resolve the target and check both paths before changing the child's cwd.
export async function findCodex(paths, search, selected) {
  if (!paths?.length || !paths.every(absolute)) return
  const roots = await Promise.all(paths.map((path) => realpath(path).catch(() => null)))
  if (!roots.every(absolute)) return
  const candidates =
    selected !== undefined
      ? [selected]
      : (search ?? process.env.PATH ?? '')
          .split(delimiter)
          .filter(absolute)
          .map((dir) => join(dir, executable))
  if (selected === undefined && search === undefined && process.platform === 'darwin')
    candidates.push('/Applications/Codex.app/Contents/Resources/codex')
  const forbidden = [...paths, ...roots]
  async function inspect(path) {
    if (!outside(forbidden, path)) return
    const file = await realpath(path).catch(() => null)
    if (!outside(roots, file)) return
    const name = basename(file)
    if (
      name !== executable &&
      !(process.platform === 'darwin' && /^codex-(aarch64|x86_64)-apple-darwin$/.test(name))
    )
      return
    const candidate = await nativeCli(file, name).catch(() => null)
    if (candidate?.binary === file) return { file, stamp: digest(file, candidate.version) }
  }
  for (const path of candidates) {
    const result = await inspect(path)
    if (result) return result
  }
  if (selected !== undefined) return
  for (const path of candidates) {
    if (!outside(forbidden, path)) continue
    for (const target of await npmTargets(path, forbidden)) {
      const result = await inspect(target)
      if (result) return result
    }
  }
}

function turnInput(text, images) {
  if (
    typeof text !== 'string' ||
    /[\0\p{Cs}]/u.test(text) ||
    Buffer.byteLength(text) > 640 * 1024 ||
    !Array.isArray(images) ||
    images.length > 4 ||
    (!text.trim() && !images.length)
  )
    throw Error('Enter a message.')
  const input = text.trim() ? [{ type: 'text', text }] : []
  for (const image of images) {
    const { mimeType, data } = image ?? {}
    if (
      typeof mimeType !== 'string' ||
      typeof data !== 'string' ||
      !data ||
      data.length > 4194304 ||
      Object.keys(image).length !== 2
    )
      throw Error('Invalid Codex image.')
    const bytes = Buffer.from(data, 'base64')
    if (bytes.toString('base64') !== data || imageType(bytes) !== mimeType)
      throw Error('Invalid Codex image.')
    input.push({ type: 'image', url: 'data:' + mimeType + ';base64,' + data })
  }
  return input
}

const tools = {
  commandExecution: 'Running a command',
  fileChange: 'Editing files',
  mcpToolCall: 'Using a connected tool',
  webSearch: 'Searching the web',
  collabAgentToolCall: 'Working with another agent',
  imageGeneration: 'Creating an image',
  contextCompaction: 'Condensing the conversation',
}

function checkThread(thread, expected, cwd) {
  if (
    !threadId(thread?.id) ||
    (expected && thread.id !== expected) ||
    !absolute(thread.cwd) ||
    relative(cwd, thread.cwd) !== '' ||
    thread.ephemeral !== false ||
    !['idle', 'notLoaded'].includes(thread.status?.type)
  )
    throw Error('Expected an inactive Codex thread in this project.')
  return thread.id
}

function preview(text) {
  if (typeof text !== 'string') return
  const plain = stripVTControlCharacters(text.split('\n\nAttached files (JSON data):', 1)[0])
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\p{Bidi_Control}\p{Cs}]/gu, '')
    .trim()
  if (!plain || /data\s*:\s*image\//i.test(plain)) return
  return plain.length > 1600 ? plain.slice(0, 1599).replace(/[\ud800-\udbff]$/, '') + '…' : plain
}

async function recentMessages(rpc, threadId) {
  // Ask for display summaries only. Older thread stores can lack pagination.
  const page = await rpc
    .call('thread/turns/list', { threadId, itemsView: 'summary', sortDirection: 'desc', limit: 3 })
    .catch(() => undefined)
  if (!Array.isArray(page?.data)) return []
  const messages = []
  for (const turn of page.data.slice(0, 3).reverse()) {
    if (turn?.status !== 'completed' || !Array.isArray(turn.items)) continue
    const user = turn.items.find((item) => item?.type === 'userMessage')
    const reply = turn.items.findLast(
      (item) =>
        item?.type === 'agentMessage' &&
        (item.phase == null || item.phase === 'final_answer') &&
        !item.moderation?.moderated,
    )
    const question =
      Array.isArray(user?.content) && preview(user.content.find((c) => c?.type === 'text')?.text)
    const answer = preview(reply?.text)
    if (question) messages.push({ type: 'user', text: question })
    if (answer) messages.push({ type: 'text', text: answer })
  }
  return messages
}

export async function openCodex(
  { binary, stamp, cwd, resumeId, model, emit, signal, team = false },
  launch = spawn,
) {
  signal?.throwIfAborted()
  if (!absolute(binary) || !absolute(cwd) || (resumeId != null && !threadId(resumeId)))
    throw Error('Invalid Codex session.')
  const root = await realpath(cwd)
  const cli = await findCodex([root], undefined, binary)
  if (!cli || (stamp !== undefined && stamp !== cli.stamp)) throw Error('Verify the native Codex executable.')
  signal?.throwIfAborted()
  const child = launch(cli.file, ['app-server', '--stdio'], {
    cwd: root,
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  let hostId, active
  const rpc = codexRpc(
    child,
    receive,
    (text) => {
      active = undefined
      if (hostId) {
        requests.clear()
        emit({ type: 'exit', ...(text && { text }) })
      }
    },
    signal,
  )
  const requests = prompts(rpc.write, emit)
  try {
    await initialize(rpc)
    if (resumeId) {
      const record = await rpc.call('thread/read', { threadId: resumeId, includeTurns: false })
      checkThread(record.thread, resumeId, root)
    }
    const result = await rpc.call(resumeId ? 'thread/resume' : 'thread/start', {
      ...(resumeId ? { threadId: resumeId, excludeTurns: true } : { cwd: root }),
      ...(model && { model }),
    })
    if (rpc.ended || !absolute(result.cwd) || relative(root, result.cwd) !== '')
      throw Error('Codex opened a different working directory.')
    hostId = checkThread(result.thread, resumeId, root)
    const messages = resumeId ? await recentMessages(rpc, hostId) : []
    if (rpc.ended) throw Error('Codex closed.')
    emit({ type: 'ready', hostId, model: result.model })
    if (messages.length) emit({ type: 'history', messages })
    return { send, interrupt, respond: requests.respond, close: () => rpc.stop() }
  } catch (error) {
    await rpc.stop()
    throw error
  }

  async function send(text, images = []) {
    if (rpc.ended || active) throw Error('Codex is unavailable or already working.')
    const input = turnInput(text, images)
    const turn = { early: [], size: 0, streamed: new Set() }
    active = turn
    try {
      const result = await rpc.call('turn/start', { threadId: hostId, input })
      if (typeof result.turn?.id !== 'string' || !result.turn.id || rpc.ended) {
        rpc.stop('Could not confirm the Codex turn.')
        throw Error('Codex turn unavailable.')
      }
      turn.id = result.turn.id
      for (const frame of turn.early) receive(frame)
      turn.early.length = 0
      if (active === turn && turn.interrupt) await interrupt()
    } catch (error) {
      if (active === turn) {
        active = undefined
        requests.clear()
      }
      throw error
    }
  }

  async function interrupt() {
    const turn = active
    if (!turn || turn.stopping) return
    turn.interrupt = true
    if (!turn.id) return
    turn.stopping = true
    requests.clear()
    try {
      await rpc.call('turn/interrupt', { threadId: hostId, turnId: turn.id })
    } catch (error) {
      if (active === turn) rpc.stop('Could not confirm the Codex interruption.')
      throw error
    }
  }

  function receive(frame) {
    const { method, params: p, id } = frame
    const turn = active
    const current = hostId && p?.threadId === hostId
    if (id == null && p?.item?.type === 'userMessage') return
    // A single stdout chunk can contain the turn/start reply and events in
    // either order. Bind only to the confirmed id, never an incidental turn.
    if (turn && current && !turn.id) {
      turn.size += JSON.stringify(frame).length
      if (turn.early.length >= 512 || turn.size > 2 * 1024 * 1024) throw Error('Codex turn overflow.')
      turn.early.push(frame)
      return
    }
    if (id != null) return requests.receive(frame, current && turn && !turn.interrupt && p.turnId === turn.id)
    if (!current) return
    if (method === 'thread/closed') return rpc.stop('Codex closed the thread.')
    if (method === 'serverRequest/resolved') return requests.resolve(p.requestId)
    if (!turn) return
    if (method === 'turn/completed' && p.turn?.id === turn.id) {
      active = undefined
      requests.clear()
      if (p.turn.status === 'completed') {
        emit({ type: 'done', ...(turn.teamText !== undefined && { teamText: turn.teamText }) })
      } else if (p.turn.status === 'interrupted') {
        if (turn.interrupt) emit({ type: 'done' })
        else
          emit({
            type: 'error',
            text: 'Codex interrupted this turn before it finished. Check the desk before continuing.',
          })
      } else
        emit({
          type: 'error',
          text: 'Codex could not finish this turn. Check your sign-in, usage and model.',
        })
      return
    }
    if (p.turnId !== turn.id || turn.interrupt) return
    if (method === 'thread/tokenUsage/updated') {
      const usage = p.tokenUsage
      const tokens = usage?.last?.totalTokens,
        limit = usage?.modelContextWindow
      if (Number.isSafeInteger(tokens) && tokens > 0 && Number.isSafeInteger(limit) && limit >= tokens)
        emit({ type: 'usage', tokens, limit })
      return
    }
    if (method === 'item/agentMessage/delta' && typeof p.delta === 'string' && p.delta) {
      turn.streamed.add(p.itemId)
      emit({ type: 'text', text: p.delta })
    } else if (method === 'item/started' && p.item) {
      if (p.item.type === 'fileChange') requests.updateFiles(p.item.id, p.item.changes)
      if (Object.hasOwn(tools, p.item.type)) emit({ type: 'tool', text: tools[p.item.type] })
    } else if (method === 'item/fileChange/patchUpdated') {
      requests.updateFiles(p.itemId, p.changes)
    } else if (method === 'item/completed' && p.item) {
      if (p.item.type === 'fileChange') requests.updateFiles(p.item.id)
      // Keep progress visible at this desk. On versions that label a
      // response, only a completed final answer can speak for a teammate.
      if (team && p.item.type === 'agentMessage' && p.item.phase != null) {
        turn.teamText = p.item.phase === 'final_answer' && typeof p.item.text === 'string' ? p.item.text : ''
      }
      if (
        p.item.type === 'agentMessage' &&
        !turn.streamed.delete(p.item.id) &&
        typeof p.item.text === 'string'
      )
        emit({ type: 'text', text: p.item.text })
    }
  }
}
