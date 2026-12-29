import { spawn } from 'node:child_process'
import { reportedModels, validChatMode } from '../public/contracts-chat-options.js'
import { realpath } from 'node:fs/promises'
import { relative } from 'node:path'
import { threadId } from '../public/codex-link.js'
import { absolute, findCopilot } from './conversation-binary.mjs'
import { validModel } from '../public/contracts-conversation.js'
import { localRpc } from './conversation-rpc.mjs'

// Some Copilot CLI releases return a policy denial as a successful ACP
// prompt with an assistant error line. Keep the diagnostic out of handoffs.
const policyPrefix = 'error: you are not authorized to use this copilot feature'
const policyMessage =
  'GitHub blocked this Copilot request. Ask your organization or enterprise administrator to check Copilot CLI access for your account.'
function policyLine(text) {
  return text.trimStart().toLowerCase().startsWith(policyPrefix) && /\bpolicy\b/i.test(text)
}

const cancelled = { outcome: { outcome: 'cancelled' } }
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const titled = (v) => typeof v === 'string' && !!v.trim() && v.length <= 512 && !/[\p{Cc}\p{Cf}]/u.test(v)

// Only the one-shot options returned for this specific tool call are usable.
// ACP tool calls can be incremental. Do not guess missing arguments from a title.
function permission({ options, toolCall }) {
  if (
    !plain(toolCall) ||
    !titled(toolCall.toolCallId) ||
    !Array.isArray(options) ||
    options.length > 20 ||
    options.some((o) => !titled(o?.optionId)) ||
    new Set(options.map((o) => o.optionId)).size !== options.length
  )
    return
  const one = (kind) => {
    const matches = options.filter((o) => o.kind === kind)
    return matches.length === 1 ? matches[0].optionId : undefined
  }
  const deny = one('reject_once')
  const allow = one('allow_once')
  const { title, kind, rawInput, locations, content } = toolCall
  const detail = JSON.stringify({ title, kind, rawInput, locations, content }, null, 2)
  const complete =
    detail.length <= 32768 &&
    !/[\p{Cf}]/u.test(detail) &&
    ((plain(rawInput) && Object.keys(rawInput).length > 0) ||
      (Array.isArray(content) && content.some((c) => c?.type === 'diff' && typeof c.newText === 'string')))
  return {
    allow: complete ? allow : undefined,
    deny,
    detail: complete
      ? detail
      : 'Copilot did not provide a complete, displayable action. Decline this request.',
  }
}

function modelSelector(session) {
  if (!Array.isArray(session?.configOptions)) return
  return session.configOptions.find((o) => o?.category === 'model' && o.type === 'select')
}
function* optionsFor(selector) {
  if (!Array.isArray(selector?.options)) return
  for (const option of selector.options) {
    if (Array.isArray(option?.options)) yield* option.options
    else yield option
  }
}
function modelMenu(session) {
  const values = []
  for (const entry of optionsFor(modelSelector(session))) {
    values.push(entry?.value)
    if (values.length === 256) break
  }
  const legacy = session?.models?.availableModels
  if (Array.isArray(legacy)) values.push(...legacy.slice(0, 64).map((o) => o?.modelId))
  const models = reportedModels('copilot', values)
  return models.length ? { models } : {}
}

async function chooseModel(rpc, sessionId, session, model) {
  const option = modelSelector(session)
  const current = option?.currentValue ?? session?.models?.currentModelId
  if (!model || current === model) return current
  if (!validModel(model)) throw Error('Choose a supported Copilot model.')
  for (const value of optionsFor(option)) {
    if (value?.value !== model) continue
    const result = await rpc.call('session/set_config_option', {
      sessionId,
      configId: option.id,
      value: model,
    })
    if (result?.configOptions?.some((o) => o?.id === option.id && o.currentValue === model)) return model
    throw Error('Could not confirm that Copilot model.')
  }
  if (session?.models?.availableModels?.some((o) => o?.modelId === model)) {
    await rpc.call('session/set_model', { sessionId, modelId: model })
    return model
  }
  throw Error('Could not confirm that Copilot model.')
}

// One CLI and one ACP session per desk. No TCP listener, workspace tools,
// client-side shell, injected credentials, MCP servers or blanket permissions.
export async function openCopilot(
  { binary, stamp, cwd, resumeId, listOnly = false, resolveObserved, model, mode = '', emit, signal, team = false },
  launch = spawn,
) {
  signal?.throwIfAborted()
  if (
    !absolute(binary) ||
    !absolute(cwd) ||
    !validChatMode('copilot', mode) ||
    (resumeId != null && !threadId(resumeId))
  )
    throw Error('Invalid Copilot session.')
  const root = await realpath(cwd)
  const cli = await findCopilot([root], undefined, binary)
  if (!cli || (stamp !== undefined && cli.stamp !== stamp))
    throw Error('Verify the native Copilot executable.')
  signal?.throwIfAborted()
  const child = launch(cli.file, ['--acp', '--stdio'], {
    cwd: root,
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  const requests = new Map(),
    history = []
  let sessionId = resumeId,
    ready = false,
    active,
    timer,
    images = false,
    offered
  const rpc = localRpc(
    child,
    receive,
    (text) => {
      clearTimeout(timer)
      requests.clear()
      active = undefined
      if (ready) emit({ type: 'exit', text })
    },
    signal,
    { name: 'Copilot', jsonRpc: true },
  )
  try {
    const init = await rpc.call('initialize', {
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: 'garden-office', version: '0.1.0' },
    })
    if (
      init?.protocolVersion !== 1 ||
      ((resumeId || resolveObserved || listOnly) && init.agentCapabilities?.loadSession !== true)
    )
      throw Error('Unsupported Copilot session.')
    if (resolveObserved || listOnly) {
      if (!init.agentCapabilities?.sessionCapabilities?.list) throw Error('Session list unavailable.')
      const listing = await rpc.call('session/list', { cwd: root })
      if (listOnly) {
        await rpc.stop()
        return listing?.sessions
      }
      resumeId = sessionId = await resolveObserved(listing?.sessions)
      if (!threadId(resumeId)) throw Error('Unknown Copilot session.')
    }
    images = init.agentCapabilities?.promptCapabilities?.image === true
    const result = await rpc.call(resumeId ? 'session/load' : 'session/new', {
      ...(resumeId && { sessionId }),
      cwd: root,
      mcpServers: [],
    })
    if (!resumeId) sessionId = result?.sessionId
    if (
      !threadId(sessionId) ||
      (result?.sessionId != null && sessionId !== result.sessionId) ||
      (result?.cwd != null && (!absolute(result.cwd) || relative(root, result.cwd)))
    )
      throw Error('Unexpected Copilot session.')
    const actual = await chooseModel(rpc, sessionId, result, model)
    if (rpc.ended) throw Error('Copilot closed.')
    ready = true
    emit({
      type: 'ready',
      hostId: sessionId,
      ...(validModel(actual) && actual && { model: actual }),
      ...modelMenu(result),
      ...(offered?.sessionId === sessionId && { commands: offered.commands }),
    })
    if (history.length) emit({ type: 'history', messages: history })
    return { send, interrupt, respond, close: () => rpc.stop(), images }
  } catch (error) {
    await rpc.stop()
    throw error
  }

  function answer(id, optionId) {
    rpc.write({ id, result: optionId ? { outcome: { outcome: 'selected', optionId } } : cancelled })
  }
  function receive({ method, params, id }) {
    if (id !== undefined) {
      if (!Number.isSafeInteger(id) && !titled(id)) throw Error()
      if (method !== 'session/request_permission') {
        rpc.write({ id, error: { code: -32601, message: 'Unsupported client method' } })
        return
      }
      if (requests.has(id)) throw Error()
      if (!active || active.interrupted || active.blocked || params?.sessionId !== sessionId)
        return answer(id)
      const p = permission(params)
      if (!p) return answer(id)
      requests.set(id, p)
      emit({
        type: 'approval',
        key: id,
        title: p.allow ? 'Allow this Copilot action once?' : 'Copilot action unavailable',
        detail: p.detail,
        options: p.allow ? ['allow', 'deny'] : ['deny'],
      })
      return
    }
    if (method !== 'session/update') return
    const u = params?.update
    // A full list each time. The first one can come before the session has
    // been confirmed, so remember which session it was for.
    if (u?.sessionUpdate === 'available_commands_update' && Array.isArray(u.availableCommands)) {
      const commands = u.availableCommands.slice(0, 512)
      if (!ready) offered = { sessionId: params.sessionId, commands }
      else if (params.sessionId === sessionId) emit({ type: 'ready', hostId: sessionId, commands })
      return
    }
    if (params?.sessionId !== sessionId || !sessionId) return
    const kind = u?.sessionUpdate
    const text = u?.content?.type === 'text' && typeof u.content.text === 'string' ? u.content.text : ''
    if (!ready && resumeId && text && ['agent_message_chunk', 'user_message_chunk'].includes(kind)) {
      const type = kind === 'agent_message_chunk' ? 'text' : 'user'
      if (history.at(-1)?.type === type) history.at(-1).text = (history.at(-1).text + text).slice(-16384)
      else history.push({ type, text: text.slice(-16384) })
      if (history.length > 32) history.shift()
      return
    }
    if (ready && kind === 'config_option_update') {
      const model = modelSelector(u)?.currentValue
      const menu = modelMenu(u)
      const known = model && validModel(model)
      if (known || menu.models) emit({ type: 'ready', hostId: sessionId, ...(known && { model }), ...menu })
      return
    }
    if (!active || active.interrupted || active.blocked) return
    if (kind === 'agent_message_chunk' && text) {
      if (u.messageId && u.messageId !== active.messageId) active.answer = ''
      active.messageId = u.messageId
      if (team && active.answer.length <= 65536) active.answer += text
      if (active.prefix === null) return emit({ type: 'text', text })
      active.prefix += text
      const normalized = active.prefix.trimStart().toLowerCase()
      if (policyLine(normalized)) {
        active.blocked = true
        active.prefix = null
        return
      }
      if (
        active.prefix.length < 512 &&
        (policyPrefix.startsWith(normalized) || normalized.startsWith(policyPrefix))
      )
        return
      emit({ type: 'text', text: active.prefix })
      active.prefix = null
    } else if (kind === 'tool_call') {
      if (active.prefix) emit({ type: 'text', text: active.prefix })
      active.prefix = ''
      active.answer = ''
      emit({ type: 'tool', text: titled(u.title) ? u.title : 'Using a Copilot tool' })
    } else if (kind === 'usage_update') emit({ type: 'usage', tokens: u.used, limit: u.size })
  }
  function clear() {
    for (const key of requests.keys()) answer(key)
    requests.clear()
    clearTimeout(timer)
  }
  async function respond(key, response) {
    const p = requests.get(key)
    const allow = response.decision === 'allow'
    if (!p || !active || active.interrupted || (allow ? !p.allow : response.decision !== 'deny'))
      throw RangeError()
    requests.delete(key)
    answer(key, allow ? p.allow : p.deny)
  }
  async function interrupt() {
    if (!active || active.interrupted) throw RangeError()
    active.interrupted = true
    clear()
    rpc.write({ method: 'session/cancel', params: { sessionId } })
    timer = setTimeout(() => rpc.stop('Copilot did not confirm interruption.'), 15000).unref()
  }
  async function send(text, attachments = []) {
    if (active || rpc.ended || (!images && attachments.length)) throw RangeError()
    const prompt = [
      { type: 'text', text },
      ...attachments.map(({ data, mimeType }) => ({ type: 'image', data, mimeType })),
    ]
    const turn = (active = { answer: '', prefix: '' })
    // ACP resolves this request after generation and all human decisions.
    rpc
      .call('session/prompt', { sessionId, prompt }, 0)
      .then((result) => {
        if (active !== turn) return
        const pending = requests.size
        clear()
        active = undefined
        if (turn.blocked) return emit({ type: 'error', reason: 'copilotPolicy', text: policyMessage })
        if (turn.prefix && !turn.interrupted) emit({ type: 'text', text: turn.prefix })
        if (turn.interrupted) emit({ type: 'done' })
        else if (result?.stopReason === 'end_turn' && !pending)
          emit({ type: 'done', ...(team && { teamText: turn.answer }) })
        else
          emit({
            type: 'error',
            text: 'Copilot stopped before completing this turn. Review the desk before continuing.',
          })
      })
      .catch(() => {
        if (active !== turn) return
        clear()
        active = undefined
        emit({ type: 'error', text: 'Copilot declined the turn. Check sign-in, model and usage.' })
      })
  }
}
