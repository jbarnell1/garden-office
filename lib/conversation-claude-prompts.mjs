import { randomBytes } from 'node:crypto'
import { conversationLimits } from '../public/contracts-conversation.js'
import { connectorQuestion } from './connector-questions.mjs'

export const record = (value) => !!value && typeof value === 'object' && !Array.isArray(value)
export const identifier = (value) => typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,256}$/.test(value)
export const toolName = (value) => typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,160}$/.test(value)
const readable = (s, max) =>
  typeof s === 'string' && s.trim() && s.length <= max && !/[\p{Bidi_Control}\p{Cs}\0]/u.test(s)
const deny = {
  behavior: 'deny',
  message: 'Permission was denied for this request.',
}
const one = (reply) => record(reply) && Object.keys(reply).length === 1

// Review the complete requested input, not a tool's summary of its intent.
// Never return edited arguments or persist permission_suggestions.
function permission({ tool_name, input, blocked_path }) {
  const detail = JSON.stringify(blocked_path ? { blocked_path, input } : input, null, 2).replace(
    /[\p{Cf}\p{Zl}\p{Zp}]/gu,
    (ch) =>
      ch
        .split('')
        .map((c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
        .join(''),
  )
  if (detail.length > 32000) return
  return [
    {
      type: 'approval',
      title: 'Allow ' + tool_name + ' once?',
      detail,
      options: ['allow', 'deny'],
    },
  ]
}

function questions(input) {
  const list = input.questions
  if (!Array.isArray(list) || !list.length || list.length > 4) return
  const seen = new Set()
  const steps = []
  for (const item of list) {
    if (!record(item) || !readable(item.question, 8000) || seen.has(item.question)) return
    if (item.multiSelect != null && typeof item.multiSelect !== 'boolean') return
    seen.add(item.question)
    const options = item.options ?? []
    if (!Array.isArray(options) || options.length > 8) return
    const labels = []
    const lines = [item.question]
    if (item.multiSelect === true)
      lines.push('Choose any that apply or type an answer. Separate multiple answers with commas.')
    for (const option of options) {
      if (!record(option) || !readable(option.label, 256) || labels.includes(option.label)) return
      if (option.description && !readable(option.description, 4000)) return
      labels.push(option.label)
      lines.push(option.label + (option.description ? ' — ' + option.description : ''))
    }
    const detail = lines.join('\n\n')
    if (detail.length > 32000) return
    const title = readable(item.header, 100) ? item.header : 'Question from Claude'
    steps.push({
      type: 'question',
      title,
      detail,
      ...(labels.length && { choices: labels }),
      ...(item.multiSelect && { multiSelect: true }),
      ...(list.length > 1 && { step: steps.length + 1, total: list.length }),
    })
  }
  return steps
}

function control(request_id, response) {
  return {
    type: 'control_response',
    response: { subtype: 'success', request_id, response },
  }
}

export function promptQueue(emit, write) {
  const pending = new Map()
  const seen = new Set()
  function present(task) {
    task.key = randomBytes(12).toString('hex')
    emit({ ...task.steps[task.index], key: task.key })
  }
  function ask(id, request, active) {
    if (!identifier(id) || !record(request) || seen.has(id)) throw Error('Invalid Claude control request.')
    // A long turn can ask hundreds of times. Forget the oldest settled ones.
    if (seen.size >= 256) for (const old of seen) if (!pending.has(old) && seen.delete(old)) break
    seen.add(id)
    if (request.subtype === 'elicitation') {
      const asked =
        active &&
        pending.size < 12 &&
        connectorQuestion({
          server: request.mcp_server_name,
          message: request.message,
          title: request.title,
          note: request.description,
          mode: request.mode,
          url: request.url,
          schema: request.requested_schema,
          order: request.property_order,
        })
      if (!asked) {
        emit({
          type: 'note',
          text: 'Declined a question from a connector that could not be shown in full.',
        })
        return write(control(id, { action: 'decline' }))
      }
      const task = {
        id,
        steps: asked.steps,
        content: asked.content,
        index: 0,
        answers: [],
      }
      pending.set(id, task)
      return void present(task)
    }
    if (request.subtype !== 'can_use_tool')
      return write({
        type: 'control_response',
        response: {
          subtype: 'error',
          request_id: id,
          error: 'Unsupported control request.',
        },
      })
    let steps
    const { input, tool_name } = request
    if (active && record(input) && toolName(tool_name) && pending.size < 12) {
      steps = tool_name === 'AskUserQuestion' ? questions(input) : permission(request)
    }
    if (!steps) {
      emit({
        type: 'tool',
        text: 'Declined a request that could not be reviewed safely.',
      })
      return write(control(id, deny))
    }
    const task = { id, input, steps, index: 0, answers: Object.create(null) }
    pending.set(id, task)
    present(task)
  }
  function respond(key, reply) {
    const task = [...pending.values()].find((t) => t.key === key)
    if (!task || !one(reply)) throw new RangeError('Choose a current Claude prompt.')
    if (task.content) return connector(task, reply)
    const { steps, input, id, index, answers } = task
    let result
    if (reply.decision === 'deny') result = deny
    else if (steps[index].type === 'approval' && reply.decision === 'allow') {
      result = { behavior: 'allow', updatedInput: input }
    } else if (steps[index].type === 'question' && readable(reply.answer, conversationLimits.message)) {
      answers[input.questions[index].question] = reply.answer
      if (++task.index < steps.length) return present(task)
      result = {
        behavior: 'allow',
        updatedInput: { questions: input.questions, answers },
      }
    } else throw new RangeError('Choose a valid Claude response.')
    // Consume before writing. A double click cannot answer a later prompt.
    pending.delete(id)
    return write(control(id, result))
  }
  function connector(task, { decision, answer }) {
    const step = task.steps[task.index]
    let result
    if (decision === 'deny') result = { action: 'decline' }
    else if (step.type === 'approval' && decision === 'allow') {
      const content = task.content([])
      result = { action: 'accept', ...(content && { content }) }
    } else if (
      step.type === 'question' &&
      (decision === 'skip' ? step.optional : readable(answer, conversationLimits.message))
    ) {
      task.answers[task.index] = answer
      if (task.index + 1 < task.steps.length) {
        task.index++
        return present(task)
      }
      result = { action: 'accept', content: task.content(task.answers) }
    } else throw new RangeError('Choose a valid answer.')
    pending.delete(task.id)
    return write(control(task.id, result))
  }
  function cancel(id) {
    const task = pending.get(id)
    if (!task) return
    pending.delete(id)
    emit({ type: 'resolved', key: task.key })
  }
  function clear() {
    for (const id of pending.keys()) cancel(id)
    seen.clear()
  }
  return { ask, respond, cancel, clear }
}
