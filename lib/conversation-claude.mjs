import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { opendir, realpath, stat } from 'node:fs/promises'
import { isAbsolute, relative } from 'node:path'
import { lookupEnv, workEnv } from './claude-env.mjs'
import { execute } from './drive-cli.mjs'
import { promptQueue, record } from './conversation-claude-prompts.mjs'
import { assistantStream, commandOutput, compacted, userMessage } from './conversation-claude-stream.mjs'
import { validClaudeModel } from '../public/contracts-conversation.js'
import { reportedModels, validChatMode } from '../public/contracts-chat-options.js'

export { validClaudeModel }

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const failed = 'Could not connect to Claude Code. Check the installation and sign-in.'
const unexpected = 'Claude Code sent an unexpected response. Reconnect to continue.'
const offline = 'The Claude session is closed.'
const unavailable = 'Could not resume this Claude session. Check its saved history and checkout.'
const bypass = 'Claude’s permission mode cannot be used here.'
// What each desk choice asks of the CLI, which decides what it will allow.
const permissionModes = { '': 'auto', manual: 'manual', plan: 'plan' }
const control = (subtype, request_id) => ({
  type: 'control_request',
  request_id,
  request: { subtype },
})
const maxLine = 8 * 1024 * 1024
// Tools that leave something to happen later in this process.
const timers = new Set(['CronCreate', 'ScheduleWakeup'])
const count = (value) => (Array.isArray(value) ? value.length : Number.isSafeInteger(value) ? value : undefined)

// What each choice stands for in this version, such as opus for one release.
function meanings(choices) {
  const known = {}
  for (const { value, resolvedModel } of choices.filter(record).slice(0, 64))
    if ((value === 'default' || (value && validClaudeModel(value))) && resolvedModel && validClaudeModel(resolvedModel))
      known[value] = resolvedModel
  return known
}

export function supportedClaudeVersion(stdout) {
  const version = /^2\.(\d+)\.(\d+) \(Claude Code\)$/.exec(stdout.trim())
  return !!version && (Number(version[1]) > 1 || (Number(version[1]) === 1 && Number(version[2]) >= 346))
}
async function checkVersion(binary, signal, cwd) {
  const { stdout } = await execute(binary, ['--version'], cwd, signal).catch(() => {
    throw Error(failed)
  })
  if (!supportedClaudeVersion(stdout)) throw Error('Use Claude Code 2.1.346 or newer.')
}

// The separate, opt-in evaluation runner supplies one reviewed text message.
// Safe mode keeps normal account access and managed policies in force.
const textFlags = [
  '--safe-mode',
  '--restricted',
  '--disable-slash-commands',
  '--no-chrome',
  '--strict-mcp-config',
  '--tools',
  '',
  '--max-turns',
  '1',
  '--no-session-persistence',
  '--prompt-suggestions',
  'false',
  '--system-prompt',
  'Answer the supplied text directly. Use only the information in this message. No tools, file access or external actions.',
]
const emptyList = (value) => Array.isArray(value) && !value.length

async function requireEmpty(cwd) {
  if (relative(cwd, await realpath(cwd))) throw Error(failed)
  const dir = await opendir(cwd)
  try {
    if (await dir.read()) throw Error(failed)
  } finally {
    await dir.close()
  }
}

function textFrames() {
  let initialized = false,
    message,
    hasText = false
  return (frame, active) => {
    if (frame.parent_tool_use_id != null || frame.error) return false
    // 2.1.346 can announce a display refresh before the startup handshake.
    if (frame.type === 'system' && frame.subtype === 'ui_invalidate') return true
    // These track the SDK message queue. A queue update is never a result.
    if (frame.type === 'command_lifecycle') return active || initialized
    if (frame.type === 'control_response') return !initialized && frame.response?.subtype === 'success'
    if (frame.type === 'system' && frame.subtype === 'init' && !initialized) {
      initialized = true
      return (
        !!frame.cwd &&
        emptyList(frame.tools) &&
        emptyList(frame.mcp_servers) &&
        // Safe mode still advertises Claude's built-in extensions. They
        // carry no tools here. Never accept a local plugin directory.
        (frame.plugins === undefined ||
          (Array.isArray(frame.plugins) &&
            frame.plugins.every(
              (p) => typeof p?.path === 'string' && /^<?built-?in>?(?:[:/][a-z0-9_-]+)?$/i.test(p.path),
            )))
      )
    }
    if (frame.type === 'rate_limit_event') return frame.rate_limit_info?.status !== 'rejected'
    if (!initialized || !active) return false
    if (frame.type === 'assistant') {
      const m = frame.message
      if (m?.role !== 'assistant' || typeof m.id !== 'string' || !m.id || (message && message !== m.id))
        return false
      message = m.id
      if (!Array.isArray(m.content) || (m.stop_reason && m.stop_reason !== 'end_turn')) return false
      for (const block of m.content) {
        if (block?.type === 'thinking' || block?.type === 'redacted_thinking') continue
        if (block?.type !== 'text' || typeof block.text !== 'string') return false
        if (block.text.trim()) hasText = true
      }
      return true
    }
    return (
      frame.type === 'result' &&
      hasText &&
      frame.num_turns === 1 &&
      frame.is_error === false &&
      frame.subtype === 'success' &&
      typeof frame.result === 'string' &&
      (!frame.stop_reason || frame.stop_reason === 'end_turn') &&
      emptyList(frame.permission_denials) &&
      (!frame.errors || emptyList(frame.errors))
    )
  }
}

// The server owns executable discovery, exact checkout trust and resume
// authorization. No browser-supplied argv, environment or shell commands.
// The separate process boundary lets tests stand in for the entire CLI.
export async function openClaude(
  { binary, cwd, resumeId, model, mode = '', emit, signal, team = false, textOnly = false },
  { launch = spawn, check = checkVersion } = {},
) {
  if (
    typeof binary !== 'string' ||
    !isAbsolute(binary) ||
    (process.platform === 'win32' && !/\.exe$/i.test(binary)) ||
    typeof cwd !== 'string' ||
    !isAbsolute(cwd) ||
    typeof emit !== 'function' ||
    typeof textOnly !== 'boolean' ||
    (textOnly && (resumeId != null || team || mode)) ||
    !validChatMode('claude', mode) ||
    (resumeId != null && (typeof resumeId !== 'string' || !uuid.test(resumeId))) ||
    (model != null && model !== '' && !validClaudeModel(model))
  )
    throw new RangeError('Invalid Claude session.')
  const hostId = resumeId ?? randomUUID()
  // 2.1.346 rejects a missing target before initialize. A successful
  // initialize has no session ID, so also require the native init frame
  // before showing any answer or authorizing a tool on a resumed desk.
  let awaitingIdentity = !!resumeId
  const args = [
    '--print',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--verbose',
    ...(textOnly ? textFlags : ['--include-partial-messages']),
    '--permission-prompts',
    'host',
    '--permission-prompt-tool',
    'stdio',
    resumeId ? '--resume' : '--session-id',
    hostId,
  ]
  if (model) args.push('--model', model)
  const permission = textOnly ? undefined : permissionModes[mode]
  if (permission) args.push('--permission-mode', permission)
  signal?.throwIfAborted()
  if (textOnly) await requireEmpty(cwd)
  await check(binary, signal, textOnly ? cwd : undefined)
  let child
  try {
    if (relative(cwd, await realpath(cwd)) || !(await stat(cwd)).isDirectory()) throw Error()
    if (textOnly) await requireEmpty(cwd)
    signal?.throwIfAborted()
    child = launch(binary, args, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
      env: textOnly ? lookupEnv() : workEnv(),
    })
  } catch {
    throw Error(failed)
  }
  const prompts = promptQueue(emit, write)
  const accepts = textOnly && textFrames()
  let submitted = false
  const init = randomUUID()
  const decoder = new TextDecoder('utf8', { fatal: true })
  let ready = false,
    placed = false,
    closed = false,
    turn,
    interruptId,
    timer,
    force,
    buffer = '',
    reportedModel = model,
    commands,
    listed,
    // Unknown until Claude says so.
    background,
    timed = false
  let resolveOpen, rejectOpen, resolveClose
  const opening = new Promise((ok, fail) => {
    resolveOpen = ok
    rejectOpen = fail
  })
  const closing = new Promise((ok) => {
    resolveClose = ok
  })
  const abort = () => shutdown()
  function shutdown(text) {
    if (closed) return
    closed = true
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
    prompts.clear()
    turn = undefined
    buffer = ''
    child.stdin.destroy()
    if (child.exitCode === null && child.signalCode === null) {
      child.kill()
      force = setTimeout(() => child.kill('SIGKILL'), 2000).unref()
    }
    if (!ready) rejectOpen(Error(text || failed))
    else emit({ type: 'exit', ...(text && { text }) })
  }

  async function write(message) {
    if (closed || !child.stdin.writable) throw Error(offline)
    try {
      const line = JSON.stringify(message) + '\n'
      await new Promise((ok, fail) => child.stdin.write(line, (err) => (err ? fail(err) : ok())))
    } catch {
      shutdown(offline)
      throw Error(offline)
    }
  }
  async function send(text, attachments = [], command = false) {
    if (!ready || closed) throw Error(offline)
    if (textOnly && (submitted || !emptyList(attachments))) throw Error(offline)
    if (turn) throw new RangeError('Claude is still working.')
    const message = userMessage(text, attachments, command && !textOnly)
    submitted = true
    turn = assistantStream((event) => {
      if (event.type === 'tool' && timers.has(event.text)) timed = true
      emit(event)
    })
    turn.naming = /^\/rename(?:\s|$)/.test(text)
    await write(message)
  }
  async function interrupt() {
    if (closed) throw Error(offline)
    if (!turn || interruptId) return
    interruptId = randomUUID()
    prompts.clear()
    timer = setTimeout(() => shutdown('Claude did not confirm interruption.'), 15000).unref()
    await write(control('interrupt', interruptId))
  }
  async function respond(key, response) {
    if (closed || !turn || interruptId) throw new RangeError('This Claude request ended.')
    await prompts.respond(key, response)
  }
  // Whether ending this process would also end something it still has running.
  const occupied = () => (background === undefined ? undefined : !!turn || timed || background > 0)
  // Commands can change while Claude runs, such as when a plugin reloads.
  function commandsNow(frame) {
    if (!commands || !Array.isArray(frame.slash_commands)) return
    const terminal = new Set(Array.isArray(frame.terminal_slash_commands) ? frame.terminal_slash_commands : [])
    const known = new Set(commands.map((c) => c?.name))
    const now = [
      ...commands,
      ...frame.slash_commands.slice(0, 512).flatMap((name) => (known.has(name) ? [] : [{ name }])),
    ].filter((c) => !terminal.has(c?.name))
    const names = JSON.stringify(now.map((c) => c?.name))
    if (names === listed) return
    listed = names
    emit({ type: 'ready', hostId, commands: now })
  }
  async function close() {
    shutdown()
    await closing
  }

  // Claude moves between its own modes as it works, such as planning before
  // a larger change. Only a desk that promised to plan first is held to it.
  const allowed = (current) =>
    current !== 'bypassPermissions' && (mode !== 'plan' || current === 'plan')

  function controlResponse(reply) {
    if (!record(reply)) return shutdown(unexpected)
    if (textOnly && (ready || reply.request_id !== init)) return shutdown(unexpected)
    if (reply.request_id === init && !ready) {
      if (reply.subtype !== 'success' || !record(reply.response)) return shutdown(failed)
      const started = reply.response.current_permission_mode
      if (!allowed(started)) return shutdown(bypass)
      if (reply.response.session_id != null && reply.response.session_id !== hostId)
        return shutdown(unexpected)
      if (reply.response.resumes_deferred_tool === true)
        return shutdown('Claude has a deferred tool request that cannot be resumed here.')
      clearTimeout(timer)
      ready = true
      const choices = reply.response.models
      const models =
        !textOnly && Array.isArray(choices)
          ? reportedModels(
              'claude',
              choices.slice(0, 256).map((entry) => entry?.value),
            )
          : []
      const is = !textOnly && Array.isArray(choices) ? meanings(choices) : {}
      if (!textOnly && Array.isArray(reply.response.commands)) {
        commands = reply.response.commands.slice(0, 512)
        listed = JSON.stringify(commands.map((c) => c?.name))
      }
      const work = reply.response.work_in_flight
      if (record(work)) {
        background = count(work.background_tasks)
        timed = count(work.session_crons) !== 0
      }
      emit({
        type: 'ready',
        hostId,
        ...(reportedModel && { model: reportedModel }),
        ...(models.length && { models }),
        ...(Object.keys(is).length && { is }),
        ...(commands && { commands }),
      })
      // An organization, plan or model can rule auto out. The CLI then falls
      // back to asking, which is always safe. Say so instead of closing.
      if (permission === 'auto' && started && started !== 'auto')
        emit({
          type: 'note',
          text: 'Auto permissions aren’t available for this account or model, so Claude will ask first.',
        })
      resolveOpen({ send, interrupt, respond, close, occupied })
    } else if (interruptId && reply.request_id === interruptId && reply.subtype !== 'success') {
      shutdown('Claude could not interrupt this turn.')
    }
  }
  function receive(frame) {
    if (!record(frame) || typeof frame.type !== 'string') return shutdown(unexpected)
    if (accepts && !accepts(frame, !!turn)) return shutdown(unexpected)
    if (frame.startup_failure_reason || (!ready && frame.type === 'result'))
      return shutdown(resumeId ? unavailable : failed)
    if (frame.session_id != null && frame.session_id !== hostId) return shutdown(unexpected)
    if (awaitingIdentity && ['assistant', 'stream_event', 'result', 'control_request'].includes(frame.type))
      return shutdown(unavailable)
    if (frame.type === 'control_response') return controlResponse(frame.response)
    if (frame.type === 'control_cancel_request') return prompts.cancel(frame.request_id)
    if (frame.type === 'control_request') {
      // Exiting plan mode would change permissions for the remaining
      // session. The desk only supports one-time decisions.
      const change = mode === 'plan' && frame.request?.tool_name === 'ExitPlanMode'
      const sent = prompts.ask(frame.request_id, frame.request, !!turn && !interruptId && !change)
      sent?.catch(() => shutdown(offline))
      return
    }
    if (frame.type === 'system' && frame.subtype === 'init') {
      // The first frame proves the session opened in the reviewed folder.
      // Later ones follow the agent's shell, which can move with cd.
      if (
        frame.session_id !== hostId ||
        (awaitingIdentity && !frame.cwd) ||
        (frame.cwd != null && (!isAbsolute(frame.cwd) || (!placed && relative(cwd, frame.cwd))))
      )
        return shutdown(unexpected)
      if (!allowed(frame.permissionMode)) return shutdown(bypass)
      awaitingIdentity = false
      placed = true
      if (validClaudeModel(frame.model) && reportedModel !== frame.model) {
        reportedModel = frame.model
        if (ready) emit({ type: 'ready', hostId, model: reportedModel })
      }
      if (ready) commandsNow(frame)
      return
    }
    if (frame.type === 'system' && frame.subtype === 'elicitation_complete')
      emit({
        type: 'note',
        text: 'The page a connector asked you to open is finished.',
      })
    if (frame.type === 'system' && frame.subtype === 'background_tasks_changed')
      background = count(frame.tasks) ?? background
    if (frame.type === 'system' && frame.subtype === 'compact_boundary') {
      turn?.resetContext()
      if (turn && !team && !textOnly) emit({ type: 'note', text: compacted(frame.compact_metadata) })
    }
    if (frame.type === 'system' && frame.subtype === 'session_title_changed' && turn?.naming)
      emit({ type: 'title', title: frame.title })
    if (frame.type === 'user' && turn && !interruptId && !textOnly) {
      const text = commandOutput(frame)
      if (text) emit({ type: 'note', text })
    }
    if (frame.type === 'rate_limit_event' && frame.session_id !== hostId) return
    if (!turn || !['stream_event', 'assistant', 'result', 'rate_limit_event'].includes(frame.type)) return
    if (!interruptId && !textOnly) turn.receive(frame)
    if (frame.type !== 'result' || frame.parent_tool_use_id != null) return
    const cancelled = !!interruptId
    const providerLimit = !cancelled && turn.failedLimit(frame)
    const failure = turn.failure()
    clearTimeout(timer)
    interruptId = undefined
    turn = undefined
    prompts.clear()
    if (!cancelled && (frame.is_error || frame.subtype !== 'success')) {
      emit({
        type: 'error',
        ...(providerLimit && { providerLimit }),
        text: providerLimit
          ? 'Claude reported a ' + providerLimit.kind + ' limit. This turn is incomplete.'
          : failure,
      })
    } else if (textOnly && !cancelled) {
      emit({ type: 'done', text: frame.result })
    } else if (team && !cancelled && typeof frame.result === 'string') {
      // The CLI result excludes interim narration around tool calls.
      emit({ type: 'done', teamText: frame.result })
    } else emit({ type: 'done' })
  }
  child.on('error', () => shutdown(failed))
  child.stdin.on('error', () => shutdown(offline))
  child.stdout.on('error', () => shutdown(offline))
  child.once('close', (code) => {
    shutdown(code === 0 ? undefined : failed)
    clearTimeout(force)
    resolveClose()
  })
  child.stdout.on('data', (chunk) => {
    if (closed) return
    try {
      buffer += decoder.decode(chunk, { stream: true })
      let split
      while (!closed && (split = buffer.indexOf('\n')) >= 0) {
        if (split > maxLine) return shutdown(unexpected)
        const line = buffer.slice(0, split)
        buffer = buffer.slice(split + 1)
        if (line.trim()) receive(JSON.parse(line))
      }
      if (buffer.length > maxLine) shutdown(unexpected)
    } catch {
      shutdown(unexpected)
    }
  })
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) shutdown()
  else {
    timer = setTimeout(() => shutdown('Claude did not complete initialization.'), 60000).unref()
    write({
      ...control('initialize', init),
      request: { subtype: 'initialize', hooks: null },
    }).catch(() => shutdown(failed))
  }
  return opening
}
