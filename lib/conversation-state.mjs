import { currentActivity } from './conversation-activity.mjs'
import { randomBytes } from 'node:crypto'
import { stripVTControlCharacters } from 'node:util'
import { sessionKey } from '../observer/events.mjs'
import { threadId } from '../public/codex-link.js'
import { conversationKey } from './conversation-history.mjs'
import { reportedModels } from '../public/contracts-chat-options.js'
import { reportedCommands } from '../public/contracts-commands.js'
import { intakeTopic, conversationLimits } from '../public/contracts-conversation.js'
import { isReception } from '../public/contracts-intake.js'
import { validMessage, validModel } from '../public/contracts-conversation.js'
import { isOpaque } from '../public/contracts-identity.js'
import { answerLimits, validRule } from '../public/contracts-answers.js'
import { webAddress } from '../public/web-address.js'

export const token = () => randomBytes(12).toString('hex')
export function checkedText(value, maximum) {
  if (!validMessage(value, maximum)) throw RangeError()
  return value
}
const clean = (text) =>
  stripVTControlCharacters(String(text ?? '')).replace(
    /[\u0000-\u0008\u000b-\u001f\u007f\p{Bidi_Control}]/gu,
    '',
  )
const maxTranscript = 256 * 1024

export function append(chat, type, value) {
  const text = clean(value)
  if (!text) return
  const last = chat.messages.at(-1)
  if (type === 'text' && last?.type === 'text') last.text += text
  else chat.messages.push({ type, text })
  chat.length += text.length
  while (chat.messages.length > 180 || (chat.messages.length > 1 && chat.length > maxTranscript)) {
    chat.length -= chat.messages.shift().text.length
    chat.trimmed = true
  }
  if (chat.length > maxTranscript) {
    chat.messages[0].text = chat.messages[0].text.slice(-maxTranscript)
    chat.length = maxTranscript
    chat.trimmed = true
  }
}

// Weak membership links a request and its response without extending the
// transcript's retention limit. No provider text is parsed as a receipt.
export function beginFollowUp(chat, revision) {
  chat.followUp = {
    ...revision,
    state: 'pending',
    items: new WeakSet([chat.messages.at(-1)]),
  }
}

export function followUpReport(chat, current) {
  const pin = chat.followUp
  if (!pin) return
  const { head, scope, state } = pin
  const match = current.digest ? current.digest === pin.digest : undefined
  const info = { head, scope, state, match }
  if (state !== 'returned') return info
  const [request, reply] = chat.messages.filter((m) => pin.items.has(m))
  if (request?.type !== 'user' || reply?.type !== 'text' || reply.text.length !== pin.length)
    return { ...info, state: 'expired' }
  const answer = chat.member ? chat.member.visibleText(reply.text) : reply.text
  return { ...info, request: request.text, answer }
}

export function finish(chat, error) {
  chat.providerLimit = undefined
  chat.prompts.clear()
  chat.state = error ? 'error' : 'idle'
  chat.turn = token()
  chat.at = Date.now()
  if (error) append(chat, 'error', error)
}

// Only a terminal provider error during this turn can establish evidence.
// Keep raw provider details, billing flags and account identifiers off the wire.
function limitEvidence(value) {
  if (value?.kind !== 'rate' && value?.kind !== 'usage') return
  const { kind, resetAt } = value
  const now = Date.now()
  return Number.isSafeInteger(resetAt) && resetAt > now && resetAt <= now + 366 * 86400000
    ? { kind, resetAt }
    : { kind }
}

export function recoveryKey(chat) {
  if (!isOpaque(chat?.checkpoint)) return
  if (chat.state === 'error' && chat.providerLimit) return chat.checkpoint
  if (chat.state === 'idle' && chat.interrupted && !chat.hasReply) return chat.checkpoint
}

// Provider request identifiers are private to the process. Reuse of a
// provider key must never let yesterday's permission button answer it.
function prompt(chat, event) {
  if (
    chat.prompts.size >= 12 ||
    event.key == null ||
    [...chat.prompts.values()].some((p) => p.native === event.key)
  )
    throw Error()
  const key = token()
  const title = checkedText(event.title, 2048)
  const detail = event.detail ?? ''
  if (typeof detail !== 'string' || detail.length > 32768) throw Error()
  const data = { type: event.type, key, title, detail }
  if (event.type === 'approval') {
    if (!Array.isArray(event.options) || !event.options.includes('deny')) throw Error()
    if (event.scope === 'turn') data.scope = 'turn'
    if (event.scope === 'connector') data.scope = 'connector'
    if (event.link !== undefined) {
      data.link = webAddress(event.link)?.href
      if (!data.link) throw Error()
    }
    data.options = event.options.filter((s) => s === 'allow' || s === 'deny')
  } else if (event.choices) {
    if (!Array.isArray(event.choices) || event.choices.length > 64) throw Error()
    data.choices = event.choices.map((t) => checkedText(t, 2048))
  }
  // Who the answer goes to when it isn't the agent.
  if (event.source !== undefined) data.source = checkedText(event.source, 200)
  if (data.type === 'question') {
    if (event.rule !== undefined) {
      if (!validRule(event.rule)) throw Error()
      data.rule = event.rule
    }
    if (event.initial !== undefined) data.initial = checkedText(event.initial)
    if (event.optional === true) data.optional = true
    if (event.multiSelect === true && data.choices?.length) data.multiSelect = true
    const { step, total } = event
    if (
      Number.isInteger(step) &&
      Number.isInteger(total) &&
      step > 0 &&
      step <= total &&
      total <= answerLimits.fields
    ) {
      data.step = step
      data.total = total
    }
  }
  chat.prompts.set(key, { native: event.key, data, attentionId: token() })
  chat.state = 'waiting'
  chat.at = Date.now()
}
export function hostEvent(chat, event) {
  switch (event.type) {
    case 'ready':
      if (event.hostId) {
        if (!threadId(event.hostId) || (chat.hostId && event.hostId !== chat.hostId)) throw Error()
        chat.hostId = event.hostId
        chat.session = sessionKey(chat.project, chat.provider, chat.hostId)
      }
      if (Array.isArray(event.models)) chat.models = reportedModels(chat.provider, event.models)
      // What each family name stands for in this version of the provider.
      if (event.is && typeof event.is === 'object') {
        chat.is = new Map()
        for (const [name, model] of Object.entries(event.is).slice(0, 64))
          if (validModel(name) && model && validModel(model)) chat.is.set(name, model)
      }
      if (Array.isArray(event.commands)) {
        chat.commands = reportedCommands(event.commands)
        chat.commandsKey = token()
      }
      if (event.model && validModel(event.model)) chat.actualModel = event.model
      break
    // The name the person gave it with /rename, or asked the agent to choose.
    case 'title': {
      const title = clean(event.title).replace(/\s+/g, ' ').trim().slice(0, conversationLimits.topic).trim()
      if (title && title !== intakeTopic && !isReception(chat)) chat.topic = title
      break
    }
    case 'history':
      if (!chat.resume || chat.sent || !Array.isArray(event.messages)) return
      for (const item of event.messages.slice(-32)) {
        if (['user', 'text'].includes(item?.type) && typeof item.text === 'string')
          append(chat, item.type, item.text)
      }
      break
    case 'usage': {
      const { tokens, limit } = event
      // Only a turn in flight can establish a sample. Late transport
      // events must not rewrite an already completed desk's reminder.
      if (!['working', 'waiting'].includes(chat.state) || chat.interrupted) break
      chat.usage =
        Number.isSafeInteger(tokens) &&
        tokens >= 0 &&
        Number.isSafeInteger(limit) &&
        limit > 0 &&
        tokens <= limit
          ? { tokens, limit }
          : undefined
      break
    }
    case 'text':
    case 'tool':
    case 'note':
      append(chat, event.type, event.text)
      break
    case 'approval':
    case 'question':
      prompt(chat, event)
      break
    case 'resolved':
      for (const [key, p] of chat.prompts) if (p.native === event.key) chat.prompts.delete(key)
      if (chat.state === 'waiting' && !chat.prompts.size) chat.state = 'working'
      break
    case 'done': {
      // A provider can send narration as deltas and the actual reply only
      // at completion. Keep the text used for the handoff visible here too.
      if (chat.member && typeof event.teamText === 'string' && event.teamText.trim()) {
        const last = chat.messages.at(-1)
        const answer = clean(event.teamText).trimEnd()
        if (last?.type !== 'text' || !last.text.trimEnd().endsWith(answer))
          append(chat, 'text', (last?.type === 'text' ? '\n\n' : '') + answer)
      }
      const last = chat.messages.at(-1)
      const complete =
        chat.state === 'working' &&
        !chat.interrupted &&
        last?.type === 'text' &&
        last.text.trim() &&
        (!Object.hasOwn(event, 'teamText') || event.teamText?.trim())
      finish(chat)
      // A command such as /compact ends without an answer. The one before it
      // still stands.
      chat.hasReply = !!complete || !!chat.command?.replied
      if (!complete) chat.usage = undefined
      if (chat.followUp?.state === 'pending') {
        chat.followUp.state = complete ? 'returned' : 'incomplete'
        if (complete) {
          chat.followUp.items.add(last)
          chat.followUp.length = last.text.length
        }
      }
      break
    }
    case 'error': {
      const inFlight = ['working', 'waiting'].includes(chat.state) && !chat.interrupted
      chat.usage = undefined
      if (chat.followUp?.state === 'pending') chat.followUp.state = 'incomplete'
      finish(chat, event.text || 'The provider could not finish this turn.')
      if (inFlight) chat.providerLimit = limitEvidence(event.providerLimit)
      break
    }
  }
}

export function overview(chat) {
  const { id, provider, seat, session, name, state, at, tree, turn, reason } = chat
  const pending = chat.prompts.values().next().value
  const waitingFor = chat.member?.waitingFor?.()
  const checkpoint = recoveryKey(chat)
  const action = state === 'working' && currentActivity(chat)
  return {
    id,
    provider,
    seat,
    session,
    name,
    state,
    at,
    tree,
    turn,
    reason,
    ...(action && { action }),
    ...(chat.lost && { lost: true }),
    ...(chat.wasOpen && { wasOpen: true }),
    ...(state === 'error' && chat.providerLimit && { providerLimit: chat.providerLimit }),
    ...(checkpoint && { checkpoint }),
    ...(state === 'idle' &&
      chat.hasReply && {
        hasReply: true,
        ...(chat.followUp?.state === 'returned' &&
          chat.followUp.items.has(chat.messages.at(-1)) &&
          chat.messages.some((m) => m.type === 'user' && chat.followUp.items.has(m)) && {
            reviewedReply: true,
          }),
      }),
    ...(chat.confirmed && { character: conversationKey(chat) }),
    ...(chat.draftKey && !chat.member && chat.state !== 'closed' && { savedDraft: true }),
    ...(chat.confirmed && chat.previousProvider && { previousProvider: chat.previousProvider }),
    ...(chat.passPending && { passPending: true }),
    ...(chat.confirmed && chat.previousCharacter && { previousCharacter: chat.previousCharacter }),
    ...(chat.member && { team: chat.member.id, receipts: chat.receipts }),
    ...(waitingFor && { waitingFor }),
    topic: chat.topic,
    model: chat.actualModel || chat.model,
    ...(chat.workspace && { workspace: chat.workspace }),
    ...(chat.mode && { mode: chat.mode }),
    attention: pending?.data.type,
    attentionId: pending?.attentionId,
  }
}
export function view(chat) {
  const row = overview(chat)
  const messages = chat.trimmed
    ? [{ type: 'note', text: 'Showing the most recent part of this visit.' }, ...chat.messages]
    : chat.messages
  return {
    ...row,
    ...(chat.voice && { voice: chat.voice }),
    ...(chat.models?.length && { models: chat.models }),
    ...((chat.handle || chat.freshening) &&
      !chat.member &&
      chat.confirmed && {
        selectedModel: chat.pin ?? chat.model,
        configurable: !!(chat.hasReply || chat.resume || !chat.sent),
        commands: chat.commandsKey ?? 'office',
      }),
    ...((chat.handle || chat.freshening) &&
      chat.confirmed &&
      !chat.member &&
      chat.state !== 'closed' && { draftKey: chat.draftKey }),
    ...(row.checkpoint && { checkpointNote: chat.checkpointNote }),
    usage: chat.usage,
    ...(chat.typed && !chat.member && { typed: chat.typed }),
    staged: chat.files.size,
    messages: chat.member
      ? messages.map((m) => (m.type === 'text' ? { ...m, text: chat.member.visibleText(m.text) } : m))
      : messages,
    prompts: [...chat.prompts.values()].map((p) => p.data),
  }
}
