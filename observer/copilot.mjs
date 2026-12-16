// Copilot's camelCase input omits the event name for most events. The fixed
// command arguments identify the event. Ignore message text, paths, prompts,
// tool arguments and results. No pre-tool, permission or prompt hook.
const events = {
  sessionStart: 'SessionStart',
  sessionEnd: 'SessionEnd',
  subagentStop: 'SubagentStop',
  postToolUse: 'PostToolUse',
  postToolUseFailure: 'PostToolUseFailure',
  agentStop: 'Stop',
  notification: 'Notification',
}
const tools = new Map([
  ['view', 'Read'],
  ['glob', 'Glob'],
  ['grep', 'Grep'],
  ['edit', 'Edit'],
  ['create', 'Write'],
  ['apply_patch', 'apply_patch'],
  ['web_fetch', 'WebFetch'],
  ['web_search', 'WebSearch'],
])
export function copilotConfig(exec, args) {
  return {
    version: 1,
    hooks: Object.fromEntries(
      Object.keys(events).map((event) => [
        event,
        [
          {
            type: 'command',
            exec,
            args: [...args, event],
            timeoutSec: 3,
            ...(event === 'notification' && { matcher: 'permission_prompt|elicitation_dialog' }),
          },
        ],
      ]),
    ),
  }
}

export function copilotSignal(event, input) {
  if (!Object.hasOwn(events, event) || !input) return
  // The start payload only documents a name. A child can first appear on
  // a tool event or on completion. No guessed parent for nested agents.
  if (input.parentAgentId != null || input.agent_id != null || input.parent_agent_id != null) return
  if (input.agentId != null && ['sessionStart', 'sessionEnd', 'agentStop'].includes(event)) return
  if (
    input.agentId == null &&
    (event === 'subagentStop' || input.agentType != null || input.agentName != null)
  )
    return
  if (
    event === 'notification' &&
    !['permission_prompt', 'elicitation_dialog'].includes(input.notification_type)
  )
    return
  return {
    cwd: input.cwd,
    session_id: input.sessionId,
    ...(input.agentId != null && { agent_id: input.agentId }),
    hook_event_name: events[event],
    ...(event === 'notification' && { notification_type: input.notification_type }),
    ...(event === 'postToolUse' && { tool_name: tools.get(input.toolName) }),
  }
}
