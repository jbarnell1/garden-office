import { randomUUID } from 'node:crypto'
import { conversationLimits, imageBase64Length } from '../public/contracts-conversation.js'
import { imageType } from './conversation-files.mjs'
import { identifier, record, toolName } from './conversation-claude-prompts.mjs'

function image(item) {
  const { mimeType, data } = item ?? {}
  if (
    !record(item) ||
    Object.keys(item).length !== 2 ||
    typeof mimeType !== 'string' ||
    typeof data !== 'string' ||
    data.length > imageBase64Length
  )
    throw new RangeError('Invalid Claude image.')
  const bytes = Buffer.from(data, 'base64')
  if (bytes.toString('base64') !== data || imageType(bytes) !== mimeType)
    throw new RangeError('Invalid Claude image.')
  return { type: 'image', source: { type: 'base64', media_type: mimeType, data } }
}

// Composed text is only ever read. A command the person picked for this agent
// goes as it would from a terminal, so that Claude Code runs it.
export function userMessage(text, attachments, command = false) {
  // The caller validates the typed line and text files separately before
  // formatting them together. Bound the aggregate again at the wire.
  if (
    typeof text !== 'string' ||
    /[\0\p{Cs}]/u.test(text) ||
    Buffer.byteLength(text) > conversationLimits.combinedTextBytes ||
    !Array.isArray(attachments) ||
    attachments.length > conversationLimits.files ||
    (!text.trim() && !attachments.length)
  )
    throw new RangeError('Choose a message and supported attachments.')
  let content = text
  if (attachments.length) {
    content = Array.from(attachments, image)
    if (text.trim()) content.push({ type: 'text', text })
  }
  return {
    type: 'user',
    uuid: randomUUID(),
    session_id: 'default',
    parent_tool_use_id: null,
    ...(command !== true && { client_composed: true }),
    message: { role: 'user', content },
  }
}

// What a command such as /compact printed, in place of a reply from the model.
export function commandOutput(frame) {
  if (frame.parent_tool_use_id != null || !record(frame.local_command_run)) return
  const content = frame.message?.content
  const match =
    typeof content === 'string' &&
    /^<local-command-(?:stdout|stderr)>([\s\S]*)<\/local-command-(?:stdout|stderr)>$/.exec(content.trim())
  const text = match && match[1].trim()
  // The note about the new size says it better.
  return text && text !== 'Compacted' ? text.slice(0, 16384) : undefined
}
export function compacted(sizes) {
  const [from, to] = [sizes?.pre_tokens, sizes?.post_tokens]
  const size = (n) => (n < 1000 ? String(n) : Math.round(n / 1000) + 'k')
  const known = [from, to].every((n) => Number.isSafeInteger(n) && n > 0) && to < from
  return 'Conversation compacted.' + (known ? ' ' + size(from) + ' → ' + size(to) + ' tokens.' : '')
}

// Mirror the CLI status line's total_input_tokens, including both caches.
// Never substitute cumulative model or turn totals for the latest request.
function contextSample(sample, result) {
  if (!sample || !identifier(sample.model) || !record(sample.usage)) return
  const windows = result.model_usage_since_last_result ?? result.modelUsage
  if (!record(windows) || !Object.hasOwn(windows, sample.model)) return
  const limit = windows[sample.model]?.contextWindow
  const { input_tokens, cache_read_input_tokens, cache_creation_input_tokens } = sample.usage
  const counts = [input_tokens, cache_read_input_tokens, cache_creation_input_tokens]
  if (!Number.isSafeInteger(limit) || limit <= 0 || !counts.every((n) => Number.isSafeInteger(n) && n >= 0))
    return
  const tokens = counts.reduce((a, b) => a + b, 0)
  if (tokens > 0 && tokens <= limit) return { type: 'usage', tokens, limit }
}

// Claude Code names the cause of a failed turn. Use our own words for each
// one, and never pass its message, links or account details along.
const account =
  'Claude Code can’t use this account right now. Check its plan and billing, or sign in to another account in Claude Code.'
const server = 'Claude’s service had a problem. This turn is incomplete. Try again shortly.'
const causes = new Map([
  ['authentication_failed', 'Claude Code isn’t signed in. Sign in from a terminal, then send again.'],
  ['oauth_org_not_allowed', account],
  ['account_on_hold', account],
  ['billing_error', account],
  ['model_not_found', 'Your account can’t use this model. Choose another under Model and permissions.'],
  ['overloaded', server],
  ['server_error', server],
  ['max_output_tokens', 'Claude’s reply reached its length limit. This turn is incomplete.'],
  ['cloud_credential_error', 'Claude Code couldn’t find working cloud credentials on this computer.'],
])

// Streamed content can be followed by an assembled assistant block and
// then a result summarizing that same text. Track identities, never history.
export function assistantStream(emit) {
  const tools = new Set()
  const messages = new Set()
  let rejection, assistantError
  let current,
    sample,
    emitted = false
  function text(value) {
    if (typeof value !== 'string' || !value) return
    emitted = true
    emit({ type: 'text', text: value })
  }
  function tool(block) {
    if (!identifier(block.id) || !toolName(block.name) || tools.has(block.id)) return
    if (tools.size >= 2048) throw Error('Too many tools.')
    tools.add(block.id)
    emit({ type: 'tool', text: block.name })
  }
  function chunk(event) {
    if (!record(event)) return
    if (event.type === 'message_stop') {
      sample = current
      current = undefined
    }
    if (current && event.type === 'message_delta' && record(event.usage))
      current.usage = { ...current.usage, ...event.usage }
    if (event.type === 'message_start') {
      sample = current = undefined
      if (event.message?.role !== 'assistant' || !identifier(event.message.id)) return
      current = {
        id: event.message.id,
        model: event.message.model,
        usage: event.message.usage,
        blocks: new Map(),
      }
    }
    if (!current || !Number.isSafeInteger(event.index) || event.index < 0 || event.index > 4096) return
    const i = event.index
    if (event.type === 'content_block_start') {
      const block = event.content_block
      if (!record(block) || current.blocks.has(i)) return
      current.blocks.set(i, block.type)
      if (block.type === 'tool_use') tool(block)
      if (block.type === 'text' && typeof block.text === 'string' && block.text) {
        messages.add(current.id)
        text(block.text)
      }
    } else if (
      event.type === 'content_block_delta' &&
      current.blocks.get(i) === 'text' &&
      event.delta?.type === 'text_delta' &&
      typeof event.delta.text === 'string' &&
      event.delta.text
    ) {
      messages.add(current.id)
      text(event.delta.text)
    } else if (event.type === 'content_block_stop') current.blocks.set(i, 'ended')
  }
  function receive(frame) {
    if (frame.parent_tool_use_id != null) return
    if (messages.size > 2048) throw Error('Too many messages.')
    if (frame.type === 'rate_limit_event') {
      const info = frame.rate_limit_info
      rejection = undefined
      if (info?.status === 'rejected') {
        rejection = { kind: info.errorCode === 'credits_required' ? 'usage' : 'rate' }
        const seconds = info.resetsAt
        if (Number.isSafeInteger(seconds) && seconds > 0 && seconds < 1e10) rejection.resetAt = seconds * 1000
      }
      return
    }
    if (frame.type === 'assistant') {
      assistantError = frame.error
      if (!assistantError) rejection = undefined
    }
    if (frame.type === 'stream_event') return chunk(frame.event)
    if (frame.type === 'result') {
      if (frame.subtype === 'success' && !frame.is_error) {
        if (!emitted) text(frame.result)
        const usage = contextSample(sample, frame)
        if (usage) emit(usage)
      }
      return
    }
    const message = frame.message
    if (
      frame.type !== 'assistant' ||
      frame.error ||
      message?.role !== 'assistant' ||
      !Array.isArray(message.content)
    )
      return
    const id = identifier(message.id) ? message.id : undefined
    if (!current && (!id || id !== sample?.id))
      sample = id ? { id, model: message.model, usage: message.usage } : undefined
    const shown = id ? messages.has(id) : emitted
    for (const block of message.content) {
      if (block?.type === 'tool_use') tool(block)
      else if (!shown && block?.type === 'text') text(block.text)
    }
    if (id) messages.add(id)
  }
  return {
    receive,
    // Scope evidence to this top-level response. Ignore warnings and
    // unrelated terminal conditions such as max-turn or local budget stops.
    failedLimit(result) {
      if (result.is_error !== true || !['success', 'error_during_execution'].includes(result.subtype)) return
      if (assistantError && assistantError !== 'rate_limit') return
      return rejection ?? (assistantError === 'rate_limit' ? { kind: 'rate' } : undefined)
    },
    failure: () =>
      causes.get(assistantError) ??
      'Claude could not finish this turn. Check your sign-in, usage limits and model.',
    resetContext() {
      sample = current = undefined
    },
  }
}
