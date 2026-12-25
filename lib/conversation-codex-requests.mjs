import { randomBytes } from 'node:crypto'
import { validMessage } from '../public/contracts-conversation.js'
import { connectorQuestion } from './connector-questions.mjs'

const command = 'item/commandExecution/requestApproval'
const patch = 'item/fileChange/requestApproval'
const permission = 'item/permissions/requestApproval'
const input = 'item/tool/requestUserInput'
const elicitation = 'mcpServer/elicitation/request'
const toolCall = 'mcp_tool_call'
const kindOf = (params) => params?._meta?.codex_approval_kind
// A connector's own question changes nothing Codex may do. Anything Codex
// marks as its own approval does.
export const isQuestion = ({ method, params }) =>
  method === input || (method === elicitation && !kindOf(params))
const complete = (value) =>
  typeof value === 'string' &&
  value.trim() &&
  value.length <= 32768 &&
  !/[\p{Cf}\p{Cs}\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u.test(value)
const unsupported = { code: -32601, message: 'Unsupported Codex request.' }

function decline({ method, id, params }) {
  if (method === command || method === patch) {
    const decision =
      method === command &&
      Array.isArray(params?.availableDecisions) &&
      !params.availableDecisions.includes('decline')
        ? 'cancel'
        : 'decline'
    return { id, result: { decision } }
  }
  if (method === permission) return { id, result: { permissions: {}, scope: 'turn' } }
  if (method === elicitation) return { id, result: { action: 'decline', content: null } }
  if (method === input) return { id, result: { answers: {} } }
  return { id, error: unsupported }
}

function only(value, keys) {
  return (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).every((k) => keys.includes(k))
  )
}

function access(profile) {
  if (!only(profile, ['network', 'fileSystem'])) return
  const { network, fileSystem } = profile
  if (
    network != null &&
    (!only(network, ['enabled']) || (network.enabled != null && typeof network.enabled !== 'boolean'))
  )
    return
  if (fileSystem != null) {
    if (!only(fileSystem, ['entries', 'globScanMaxDepth', 'read', 'write'])) return
    for (const paths of [fileSystem.read, fileSystem.write]) {
      if (paths != null && (!Array.isArray(paths) || !paths.every(complete))) return
    }
    const entries = fileSystem.entries ?? []
    if (
      !Array.isArray(entries) ||
      !entries.every(
        (e) =>
          only(e, ['access', 'path']) &&
          ['read', 'write', 'deny'].includes(e.access) &&
          ['path', 'glob_pattern', 'special'].includes(e.path?.type),
      )
    )
      return
  }
  if (!fileSystem && network?.enabled !== true) return
  return JSON.stringify(profile, null, 2)
}

function approval({ method, params: p }, changes) {
  let title, detail
  if (method === command) {
    if (
      p.availableDecisions != null &&
      (!Array.isArray(p.availableDecisions) || !p.availableDecisions.includes('accept'))
    )
      return
    const network = p.networkApprovalContext
    if (network) {
      if (!complete(network.host) || !complete(network.protocol)) return
      title = 'Allow queued connections to this destination?'
      detail = JSON.stringify(network, null, 2)
    } else {
      if (
        !complete(p.command) ||
        !complete(p.cwd) ||
        ![undefined, 'command', 'writeStdin', 'humanCommand'].includes(p.kind)
      )
        return
      title = p.kind === 'writeStdin' ? 'Allow terminal input?' : 'Allow this command?'
      detail = 'Folder: ' + p.cwd + '\nCommand: ' + p.command
    }
    if (p.additionalPermissions) {
      const extra = access(p.additionalPermissions)
      if (!extra) return
      detail += '\nAdditional access:\n' + extra
    }
  } else if (method === patch) {
    // grantRoot may expand access for the rest of a session. Never offer it
    // as a single approval. The request alone doesn't contain a diff.
    if (p.grantRoot != null || !Array.isArray(changes) || !changes.length) return
    if (
      !changes.every(
        (c) =>
          complete(c?.path) &&
          ['update', 'delete', 'add'].includes(c.kind?.type) &&
          typeof c.diff === 'string' &&
          (c.diff.trim() || c.kind.type !== 'update' || c.kind.move_path),
      )
    )
      return
    title = 'Allow these file changes?'
    detail = changes
      .map(
        ({ path, kind, diff }) =>
          kind.type +
          ' ' +
          JSON.stringify(path) +
          (kind.move_path ? ' → ' + JSON.stringify(kind.move_path) : '') +
          '\n' +
          diff.replaceAll('\r\n', '\n'),
      )
      .join('\n\n')
  } else if (method === permission) {
    const requested = access(p.permissions)
    if (!requested || !complete(p.cwd)) return
    title = 'Grant this access for the rest of the turn?'
    detail = 'Folder: ' + p.cwd + '\n' + requested
  } else return
  if (p.environmentId) detail += '\nEnvironment: ' + JSON.stringify(p.environmentId)
  if (p.reason) detail += '\nReason: ' + JSON.stringify(p.reason)
  if (!complete(detail)) return
  return [
    {
      type: 'approval',
      title,
      detail,
      options: ['allow', 'deny'],
      ...(method === permission && { scope: 'turn' }),
    },
  ]
}

function questions({ questions }) {
  if (!Array.isArray(questions) || !questions.length || questions.length > 3) return
  const ids = new Set()
  const prompts = []
  for (const question of questions) {
    if (
      !question ||
      question.isSecret ||
      !complete(question.id) ||
      ids.has(question.id) ||
      !complete(question.header) ||
      question.header.length > 2048 ||
      !complete(question.question)
    )
      return
    ids.add(question.id)
    const options = question.options ?? []
    if (
      !Array.isArray(options) ||
      options.length > 16 ||
      !options.every((o) => complete(o?.label) && o.label.length <= 2048 && typeof o.description === 'string')
    )
      return
    const choices = options.map((o) => o.label)
    const detail = [question.question, ...options.map((o) => o.label + ' — ' + o.description)].join('\n')
    if (!complete(detail) || new Set(choices).size !== choices.length) return
    prompts.push({
      type: 'question',
      title: question.header,
      detail,
      ...(questions.length > 1 && {
        step: prompts.length + 1,
        total: questions.length,
      }),
      ...(choices.length && { choices }),
    })
  }
  return prompts
}

// Codex asks before it uses a connector's tool with an empty form. Show the
// whole request. Its offers to remember the choice are never taken up.
function connector(p) {
  const kind = kindOf(p)
  if (!complete(p?.serverName) || (kind && kind !== toolCall)) return
  const asked = connectorQuestion({
    server: p.serverName,
    message: p.message,
    mode: p.mode === 'url' ? 'url' : 'form',
    url: p.url,
    schema: p.requestedSchema,
  })
  if (!asked || !kind) return asked
  const { tool_name, tool_params, connector_name } = p._meta
  if (asked.steps[0].type !== 'approval' || p.mode === 'url' || !complete(tool_name)) return
  const detail =
    p.message +
    '\n\nConnector: ' +
    JSON.stringify(connector_name || p.serverName) +
    '\nTool: ' +
    tool_name +
    '\n' +
    (tool_params === undefined
      ? 'Codex did not report the inputs.'
      : 'Inputs:\n' + JSON.stringify(tool_params, null, 2))
  if (!complete(detail)) return
  return {
    ...asked,
    steps: [
      {
        type: 'approval',
        title: 'Allow this connector tool once?',
        detail,
        options: ['allow', 'deny'],
      },
    ],
  }
}

// Keep a native id private. A short-lived random key represents exactly one
// decision, including each step of a grouped request_user_input prompt.
export function prompts(write, emit) {
  const pending = new Map()
  const files = new Map()
  function resolve(id) {
    const entry = pending.get(id)
    if (!entry) return
    pending.delete(id)
    emit({ type: 'resolved', key: entry.key })
  }
  function clear() {
    for (const id of pending.keys()) resolve(id)
    files.clear()
  }
  function show(entry) {
    entry.key = randomBytes(12).toString('hex')
    pending.set(entry.frame.id, entry)
    emit({ ...entry.steps[entry.index], key: entry.key })
  }
  function receive(frame, active) {
    const { id, method, params } = frame
    if (pending.has(id) || !(Number.isSafeInteger(id) || (complete(id) && id.length <= 512)))
      throw Error('Invalid Codex request.')
    if (!active) return write(decline(frame))
    const asked = method === elicitation ? connector(params) : undefined
    const steps =
      asked?.steps ??
      (complete(params?.itemId) &&
        (method === input ? questions(params) : approval(frame, files.get(params.itemId))))
    if (!steps || pending.size >= 12) {
      write(decline(frame))
      emit({
        type: 'note',
        text: 'Declined a Codex request that could not be shown safely in full.',
      })
      return
    }
    show({
      frame,
      steps,
      content: asked?.content,
      index: 0,
      answers: asked ? [] : Object.create(null),
    })
  }
  async function respond(key, response) {
    const entry = [...pending.values()].find((e) => e.key === key)
    if (!entry) throw Error('This Codex request has ended.')
    if (!response || typeof response !== 'object' || Object.keys(response).length !== 1)
      throw Error('Choose a single Codex response.')
    const { frame, answers } = entry
    const { id, method, params } = frame
    if (response.decision === 'deny') {
      resolve(id)
      return write(decline(frame))
    }
    if (method === elicitation) {
      const step = entry.steps[entry.index]
      const { answer, decision } = response
      if (
        step.type === 'approval'
          ? decision !== 'allow'
          : decision
            ? decision !== 'skip' || !step.optional
            : !validMessage(answer)
      )
        throw Error('Choose a valid answer.')
      answers[entry.index] = answer
      const more = entry.index + 1 < entry.steps.length
      const content = more ? undefined : entry.content(answers)
      resolve(id)
      if (more) {
        entry.index++
        return show(entry)
      }
      return write({
        id,
        result: { action: 'accept', content: content ?? null },
      })
    }
    if (method === input) {
      const answer = response?.answer
      if (!validMessage(answer)) throw Error('Enter an answer.')
      answers[params.questions[entry.index].id] = { answers: [answer] }
      resolve(id)
      if (++entry.index < entry.steps.length) return show(entry)
      return write({ id, result: { answers } })
    }
    if (response.decision !== 'allow') throw Error('Choose allow or deny.')
    resolve(id)
    const result =
      method === permission ? { permissions: params.permissions, scope: 'turn' } : { decision: 'accept' }
    write({ id, result })
  }
  function updateFiles(itemId, changes) {
    // Never let a button tied to a previous diff authorize a replacement.
    for (const { frame } of pending.values()) {
      if (frame.method === patch && frame.params.itemId === itemId) {
        resolve(frame.id)
        write(decline(frame))
      }
    }
    files.delete(itemId)
    if (Array.isArray(changes) && files.size < 32 && JSON.stringify(changes).length <= 65536)
      files.set(itemId, changes)
  }
  return { updateFiles, receive, resolve, clear, respond }
}
