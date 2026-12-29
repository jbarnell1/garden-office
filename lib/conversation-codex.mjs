import { reportedServices } from './intake-tools.mjs'
import { codexTools as tools } from './conversation-activity.mjs'
import { spawn } from 'node:child_process'
import { realpath } from 'node:fs/promises'
import { relative } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { absolute, findCodex } from './conversation-binary.mjs'
import { threadId } from '../public/codex-link.js'
import { reportedModels, validChatMode } from '../public/contracts-chat-options.js'
import { conversationLimits, imageBase64Length } from '../public/contracts-conversation.js'
import { imageType } from './conversation-files.mjs'
import { codexRpc, initialize } from './conversation-codex-rpc.mjs'
import { isQuestion, prompts } from './conversation-codex-requests.mjs'

export { findCodex }

// TurnError.codexErrorInfo is an enum. A 429, a billing error or a
// notification about a different account window is not equivalent.
function turnLimit(turn) {
  if (turn.status !== 'failed') return
  switch (turn.error?.codexErrorInfo) {
    case 'usageLimitExceeded':
      return { kind: 'usage' }
    case 'rateLimitExceeded':
      return { kind: 'rate' }
  }
}

function turnInput(text, images) {
  if (
    typeof text !== 'string' ||
    /[\0\p{Cs}]/u.test(text) ||
    Buffer.byteLength(text) > conversationLimits.combinedTextBytes ||
    !Array.isArray(images) ||
    images.length > conversationLimits.files ||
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
      data.length > imageBase64Length ||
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
    .call('thread/turns/list', {
      threadId,
      itemsView: 'summary',
      sortDirection: 'desc',
      limit: 3,
    })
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
  {
    binary,
    stamp,
    cwd,
    resumeId,
    listOnly = false,
    resolveObserved,
    model,
    mode = '',
    emit,
    signal,
    team = false,
  },
  launch = spawn,
) {
  signal?.throwIfAborted()
  if (
    !absolute(binary) ||
    !absolute(cwd) ||
    !validChatMode('codex', mode) ||
    (resumeId != null && !threadId(resumeId))
  )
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
  let hostId, active, inventory
  const rpc = codexRpc(
    child,
    receive,
    (text) => {
      active?.wake?.()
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
    if (resolveObserved || listOnly) {
      const listing = await rpc.call('thread/list', {
        cwd: root,
        useStateDbOnly: true,
        archived: false,
        sortKey: 'updated_at',
        limit: 100,
      })
      if (listOnly) {
        await rpc.stop()
        return listing?.data
      }
      resumeId = await resolveObserved(listing?.data)
      if (!threadId(resumeId)) throw Error('Unknown Codex thread.')
    }
    if (resumeId) {
      const record = await rpc.call('thread/read', {
        threadId: resumeId,
        includeTurns: false,
      })
      checkThread(record.thread, resumeId, root)
    }
    const result = await rpc.call(resumeId ? 'thread/resume' : 'thread/start', {
      ...(resumeId ? { threadId: resumeId, excludeTurns: true } : { cwd: root }),
      ...(model && { model }),
      ...(mode && { sandbox: mode }),
    })
    if (mode && result.sandbox?.type !== 'readOnly') throw Error('Codex did not confirm a read-only sandbox.')
    if (rpc.ended || !absolute(result.cwd) || relative(root, result.cwd) !== '')
      throw Error('Codex opened a different working directory.')
    hostId = checkThread(result.thread, resumeId, root)
    const messages = resumeId ? await recentMessages(rpc, hostId) : []
    if (rpc.ended) throw Error('Codex closed.')
    emit({ type: 'ready', hostId, model: result.model })
    if (messages.length) emit({ type: 'history', messages })
    // A single optional request after registration. Give it no RPC
    // disconnect timer. An older server may ignore or reject it, and
    // pending requests are automatically released when the desk closes.
    listModels()
    return {
      send,
      run,
      rename,
      occupied,
      interrupt,
      respond: requests.respond,
      close: () => rpc.stop(),
      reportServices,
    }
  } catch (error) {
    await rpc.stop()
    throw error
  }

  function listModels() {
    if (!team)
      rpc
        .call('model/list', { limit: 64, includeHidden: false }, 0)
        .then((list) => {
          if (rpc.ended || !Array.isArray(list?.data)) return
          const values = list.data
            .slice(0, 64)
            .filter((entry) => !entry?.hidden)
            .map((entry) => entry?.model ?? entry?.id)
          const models = reportedModels('codex', values)
          if (models.length) emit({ type: 'ready', hostId, models })
        })
        .catch(() => {})
  }

  // Ending this process would end commands Codex left running. Older servers
  // cannot say, and then the answer stays unknown.
  async function occupied() {
    if (active) return true
    const list = await rpc.call('thread/backgroundTerminals/list', { threadId: hostId, limit: 1 }, 0)
    return Array.isArray(list?.data) ? list.data.length > 0 : undefined
  }
  function rename(name) {
    return rpc.call('thread/name/set', { threadId: hostId, name })
  }

  // At most one pending metadata read. An older host may not respond.
  // A short local deadline keeps that from blocking the user's turn.
  async function reportServices() {
    if (rpc.ended || active || team || !hostId) return []
    inventory ??= rpc
      .call('mcpServerStatus/list', { threadId: hostId, limit: 64, detail: 'toolsAndAuthOnly' }, 0)
      .then(reportedServices)
      .catch(() => [])
      .finally(() => {
        inventory = undefined
      })
    let timer
    try {
      return await Promise.race([
        inventory,
        new Promise((resolve) => {
          timer = setTimeout(() => resolve([]), 450)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
  }

  async function send(text, images = []) {
    if (rpc.ended || active) throw Error('Codex is unavailable or already working.')
    return begin('turn/start', { input: turnInput(text, images) })
  }
  // Codex has these as requests of their own. Typed text never runs them.
  async function run(name, args = '') {
    if (rpc.ended || active) throw Error('Codex is unavailable or already working.')
    if (name === 'compact') return compact()
    if (name !== 'review') throw Error('Unknown Codex command.')
    const target = args ? { type: 'custom', instructions: args } : { type: 'uncommittedChanges' }
    return begin('review/start', { target, delivery: 'inline' })
  }
  // The answer to this request has no turn in it. The next one to start is it.
  async function compact() {
    const turn = { early: [], size: 0, streamed: new Set(), compact: true }
    active = turn
    try {
      await rpc.call('thread/compact/start', { threadId: hostId })
    } catch (error) {
      if (active === turn) active = undefined
      throw error
    }
    if (active !== turn || turn.id) return
    turn.late = setTimeout(() => {
      if (active !== turn || turn.id) return
      active = undefined
      emit({ type: 'error', text: 'Codex did not start compacting this conversation. Nothing was changed.' })
    }, 20000).unref()
  }

  async function begin(method, params) {
    const turn = { early: [], size: 0, streamed: new Set() }
    active = turn
    try {
      const result = await rpc.call(method, { threadId: hostId, ...params })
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
    // A turn/start response can precede registration of the native task.
    // Wait for the matching lifecycle event before the single interrupt.
    if (!turn.started) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 5000)
        turn.wake = () => {
          clearTimeout(timer)
          resolve()
        }
      })
      delete turn.wake
      if (turn !== active) return
    }
    try {
      await rpc.call('turn/interrupt', { threadId: hostId, turnId: turn.id })
    } catch (error) {
      if (active !== turn && !rpc.ended) return
      if (active === turn) rpc.stop('Could not confirm the Codex interruption.')
      throw error
    }
  }

  function receive(frame) {
    const { method, params: p, id } = frame
    if (method === 'model/list/changed' && hostId) return listModels()
    const turn = active
    const current = hostId && p?.threadId === hostId
    if (id == null && p?.item?.type === 'userMessage') return
    // A single stdout chunk can contain the turn/start reply and events in
    // either order. Bind only to the confirmed id, never an incidental turn.
    if (turn?.compact && current && !turn.id && method === 'turn/started' && typeof p.turn?.id === 'string') {
      clearTimeout(turn.late)
      turn.id = p.turn.id
      turn.started = true
      const early = turn.early.splice(0)
      for (const other of early) receive(other)
      if (active === turn && turn.interrupt) void interrupt().catch(() => {})
      return
    }
    if (turn && current && !turn.id) {
      turn.size += JSON.stringify(frame).length
      if (turn.early.length >= 512 || turn.size > 2 * 1024 * 1024) throw Error('Codex turn overflow.')
      turn.early.push(frame)
      return
    }
    if (
      current &&
      turn &&
      (p.turnId === turn.id ||
        (['turn/started', 'turn/completed'].includes(method) && p.turn?.id === turn.id))
    ) {
      turn.started = true
      turn.wake?.()
    }
    if (id != null) {
      const live =
        current &&
        turn &&
        !turn.interrupt &&
        (p.turnId === turn.id || (method === 'mcpServer/elicitation/request' && p.turnId == null))
      // A native sandbox approval can grant access outside the sandbox.
      // Preserve user questions, but never grant escalation in this mode.
      const blocked = mode === 'read-only' && !isQuestion(frame)
      if (live && blocked)
        emit({
          type: 'note',
          text: 'Declined a tool request in read-only mode.',
        })
      return requests.receive(frame, live && !blocked)
    }
    if (!current) return
    if (method === 'thread/closed') return rpc.stop('Codex closed the thread.')
    if (method === 'serverRequest/resolved') return requests.resolve(p.requestId)
    if (!turn) return
    if (method === 'turn/completed' && p.turn?.id === turn.id) {
      active = undefined
      requests.clear()
      if (p.turn.status === 'completed') {
        emit({
          type: 'done',
          ...(turn.teamText !== undefined && { teamText: turn.teamText }),
        })
      } else if (p.turn.status === 'interrupted') {
        if (turn.interrupt) emit({ type: 'done' })
        else
          emit({
            type: 'error',
            text: 'Codex interrupted this turn before it finished. Check the desk before continuing.',
          })
      } else {
        const providerLimit = !turn.interrupt && turnLimit(p.turn)
        emit({
          type: 'error',
          ...(providerLimit && { providerLimit }),
          text: providerLimit
            ? 'Codex reported a ' + providerLimit.kind + ' limit. This turn is incomplete.'
            : 'Codex could not finish this turn. Check your sign-in, usage and model.',
        })
      }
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
      if (p.item.type === 'contextCompaction' && !team) emit({ type: 'note', text: 'Conversation compacted.' })
      // The finished review can repeat what was already streamed.
      if (p.item.type === 'exitedReviewMode' && !turn.spoke && typeof p.item.review === 'string')
        emit({ type: 'text', text: p.item.review })
      if (p.item.type === 'agentMessage') turn.spoke = true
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
