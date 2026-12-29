import { isOpaque } from '../public/contracts-identity.js'
import { hookFiles } from '../public/host-files.js'
import { createHash, randomUUID } from 'node:crypto'

// Only one way in. The viewer never receives the original event, even on parse failure.
export const digest = (...parts) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24)
export { isOpaque }
const supported = (host) => typeof host === 'string' && Object.hasOwn(hookFiles, host)
const isIdentifier = (value) => typeof value === 'string' && value.trim() && value.length <= 512
export const sessionKey = (project, host, id) =>
  isOpaque(project) && supported(host) && isIdentifier(id) ? digest(project, host, id) : undefined
export const isModel = (value) =>
  typeof value === 'string' &&
  value.length <= 64 &&
  /^(?:claude-(?:opus|sonnet|haiku|fable)(?:-\d+)*(?:\[1m\])?|gpt-\d+(?:\.\d+)?(?:-(?:codex|mini|nano|pro|max|\d+))*|o[134](?:-mini)?|codex-mini-latest)$/.test(
    value,
  )
const isClaudeModel = (value) => isModel(value) && value.startsWith('claude-')

const activity = new Map([
  ['SessionStart', 'start'],
  ['SubagentStart', 'start'],
  ['SubagentStop', 'end'],
  ['UserPromptSubmit', 'working'],
  ['PreModelRequest', 'working'],
  ['Stop', 'idle'],
  ['StopFailure', 'error'],
  ['PermissionRequest', 'waiting'],
  ['PostToolUseFailure', 'error'],
])

// Only these hooks can describe ongoing work or pending input in the
// main Claude conversation. Opt-in correlation never reaches helpers.
export const correlated = new Set([
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PermissionRequest',
  'Notification',
  'Interrupt',
])
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

// These Claude events run before the host has accepted a task change.
// Never record the task ID, title, body, team name or teammate name.
const tasks = new Map([
  ['TaskCreated', 'create'],
  ['TaskCompleted', 'complete'],
])

function toolCategory(name) {
  if (typeof name !== 'string') return 'working'
  if (/^mcp__(?:github|github-mcp-server)__/.test(name)) return 'github'
  if (/^mcp__(?:teams|microsoft_teams|microsoft-teams)__/.test(name)) return 'teams'
  if (/^(?:Read|Glob|Grep|LS|WebFetch|WebSearch|read_file|list_dir|grep_files)$/.test(name)) return 'read'
  if (/^(?:Edit|Write|MultiEdit|NotebookEdit|apply_patch)$/.test(name)) return 'write'
  if (/^(?:EnterPlanMode|TodoWrite|update_plan|TaskCreate)$/.test(name)) return 'plan'
  if (/^(?:run_tests|RunTests)$/.test(name)) return 'test'
  // Do not inspect shell text or arguments to guess what the user is doing.
  return 'working'
}

export function fromHook(project, host, input, at = Date.now(), { interrupt = false } = {}) {
  const session = sessionKey(project, host, input?.session_id)
  if (!session) return
  const event = input.hook_event_name
  const turn =
    interrupt &&
    host === 'claude' &&
    input.agent_id == null &&
    correlated.has(event) &&
    typeof input.prompt_id === 'string' &&
    uuid.test(input.prompt_id)
      ? digest('turn', session, input.prompt_id.toLowerCase())
      : undefined
  if (event === 'Interrupt' && host === 'claude') {
    if (
      !turn ||
      !['user', 'session', 'system'].includes(input.source) ||
      !['stop', 'permission_denied', 'rewind', 'other'].includes(input.reason)
    )
      return
    return { id: digest('interrupt', turn), session, host, type: 'interrupt', at, turn }
  }
  if (event === 'PostModelSwitch') {
    if (host !== 'claude' || input.agent_id != null || !isIdentifier(input.to_model)) return
    // This is session metadata. An unrecognized replacement clears the old
    // badge without ever recording the new name, request, tokens or pricing.
    const model = isClaudeModel(input.to_model) ? input.to_model : null
    return { id: digest(randomUUID()), session, host, type: 'model', at, model }
  }
  let type = event === 'Interrupt' && host === 'codex' ? 'idle' : activity.get(event)
  const task = host === 'claude' && tasks.get(event)
  const teammateIdle = host === 'claude' && event === 'TeammateIdle'
  if (task || teammateIdle) {
    // Older hosts omit agent_id. A name alone cannot distinguish workers,
    // and a teammate's transition must never overwrite the parent session.
    if (!isIdentifier(input.agent_id) || (task && !isIdentifier(input.task_id))) return
    type = teammateIdle ? 'idle' : task === 'create' ? 'plan' : 'working'
  }
  if ((host === 'claude' || host === 'copilot') && event === 'SessionEnd' && input.agent_id == null)
    type = 'end'
  if (
    event === 'Notification' &&
    ['permission_prompt', 'agent_needs_input', 'elicitation_dialog', 'elicitation_url_dialog'].includes(
      input.notification_type,
    )
  ) {
    type = 'waiting'
  }
  if (event === 'PreToolUse' || event === 'PostToolUse') {
    type = toolCategory(input.tool_name)
    if (event === 'PreToolUse' && ['AskUserQuestion', 'request_user_input'].includes(input.tool_name))
      type = 'waiting'
  }
  if (!type || (input.agent_id != null && !isIdentifier(input.agent_id))) return
  if ((event === 'SubagentStart' || event === 'SubagentStop') && !input.agent_id) return
  // Do not retain question text, approval details or raw notification names.
  const permission =
    event === 'PermissionRequest' ||
    (event === 'Notification' && input.notification_type === 'permission_prompt')

  const agent = input.agent_id ? digest(session, input.agent_id) : undefined
  const tool = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure'].includes(event)
  const id =
    tool && isIdentifier(input.tool_use_id)
      ? digest(session, agent, event, input.tool_use_id)
      : digest(randomUUID())
  return {
    id,
    session,
    host,
    ...(turn && { turn }),
    ...(agent && { agent, parent: session }),
    ...(task && { task }),
    ...((teammateIdle || (task && isIdentifier(input.teammate_name))) && { teammate: true }),
    ...(type === 'waiting' && { request: permission ? 'permission' : 'question' }),
    ...(permission && event === 'Notification' && !agent && { reminder: true }),
    ...(isModel(input.model) && { model: input.model }),
    type,
    at,
  }
}

/** A person's word that a request the office only watches is settled. */
export function handledMark({ id, session, agent, host }, at = Date.now()) {
  return { id: digest('handled', id), session, host, ...(agent && { agent }), type: 'handled', settles: id, at }
}

/** A person's word that a quiet session the office only watches may go home. */
export function farewellMark({ session, host }, at = Date.now()) {
  return { id: digest(randomUUID()), session, host, type: 'end', at }
}

const categories = new Set([...activity.values(), 'test', 'read', 'write', 'github', 'teams', 'plan'])

// Reconstruct instead of spreading untrusted fields from disk.
export function fromDisk(value) {
  if (
    !isOpaque(value?.id) ||
    !isOpaque(value.session) ||
    !supported(value.host) ||
    !Number.isSafeInteger(value.at) ||
    (value.agent !== undefined && !isOpaque(value.agent))
  )
    return
  const { id, session, host, agent, model, type, at } = value
  if (type === 'interrupt' && host === 'claude' && !agent && isOpaque(value.turn))
    return { id, session, host, type, at }
  if (type === 'model' && host === 'claude' && !agent && (model === null || isClaudeModel(model)))
    return { id, session, host, type, at, model }
  // Somebody at the office said this request is settled. It says nothing else.
  if (type === 'handled') {
    if (!isOpaque(value.settles)) return
    return { id, session, host, ...(agent && { agent, parent: session }), type, at, settles: value.settles }
  }
  if (!categories.has(type)) return
  const task =
    host === 'claude' &&
    agent &&
    ((value.task === 'create' && type === 'plan') || (value.task === 'complete' && type === 'working'))
  return {
    id,
    session,
    host,
    ...(agent && { agent, parent: session }),
    ...(task && { task: value.task }),
    ...(host === 'claude' &&
      agent &&
      value.teammate === true &&
      (type === 'idle' || task) && { teammate: true }),
    ...(type === 'waiting' &&
      ['permission', 'question'].includes(value.request) && { request: value.request }),
    ...(type === 'waiting' && value.request === 'permission' && !agent && value.reminder === true && { reminder: true }),
    ...(!agent &&
      Number.isInteger(value.seat) &&
      value.seat >= 1 &&
      value.seat <= 50 && { seat: value.seat }),
    ...(isModel(model) && { model }),
    type,
    at,
  }
}
