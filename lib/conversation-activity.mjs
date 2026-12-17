// Only exact, known event titles map to more specific ambient activities.
// Never use the contents of arguments, paths, answers or command lines.
export const codexTools = {
  commandExecution: 'Running a command',
  fileChange: 'Editing files',
  mcpToolCall: 'Using a connected tool',
  webSearch: 'Searching the web',
  collabAgentToolCall: 'Working with another agent',
  imageGeneration: 'Creating an image',
  contextCompaction: 'Condensing the conversation',
}

const codex = new Map([
  [codexTools.fileChange, 'write'],
  [codexTools.webSearch, 'search'],
  [codexTools.collabAgentToolCall, 'collab'],
  [codexTools.imageGeneration, 'image'],
  [codexTools.contextCompaction, 'compact'],
  [codexTools.commandExecution, 'command'],
])
const claude = new Map([
  ['Read', 'read'],
  ['Glob', 'read'],
  ['Grep', 'read'],
  ['Edit', 'write'],
  ['Write', 'write'],
  ['MultiEdit', 'write'],
  ['WebSearch', 'search'],
  ['Agent', 'collab'],
  ['Bash', 'command'],
])

export function currentActivity(chat) {
  if (chat.state !== 'working' || chat.interrupted) return
  const message = chat.messages.at(-1)
  if (message?.type === 'text') return 'reply'
  if (message?.type !== 'tool') return
  const known = chat.provider === 'claude' ? claude : chat.provider === 'codex' ? codex : undefined
  return known?.get(message.text) ?? 'tool'
}
