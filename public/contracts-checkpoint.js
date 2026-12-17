import { conversationLimits, hosts, validMessage, validProvider } from './contracts-conversation.js'

/** @param {unknown} text */
const validNote = (text) => validMessage(text, conversationLimits.handover)

// Never substitute an earlier exchange for a missing or unsafe last reply.
// A previous handover and any attachments must be deliberately re-authored.
/** @param {{provider:unknown, messages?:Array<{type:string,text:string}>, previousProvider?:unknown, previousCharacter?:unknown}} session */
export function completedExchange(session) {
  if (!validProvider(session.provider)) return ''
  const messages = session.messages ?? []
  const index = messages.findLastIndex((m) => m.type === 'user')
  const input = messages[index]
  const reply = messages.at(-1)
  if (
    !input ||
    !validNote(input.text) ||
    input.text.includes('📎') ||
    reply?.type !== 'text' ||
    !validNote(reply.text) ||
    ((session.previousProvider || session.previousCharacter) &&
      !messages.slice(0, index).some((m) => m.type === 'user'))
  )
    return ''
  const text = `Latest request\n${input.text}\n\nReply from ${hosts[session.provider]}\n${reply.text}`
  return validNote(text) ? text : ''
}
