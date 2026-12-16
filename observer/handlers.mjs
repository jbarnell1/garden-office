import { copilotConfig } from './copilot.mjs'
import { fileURLToPath } from 'node:url'
import { correlated, isOpaque } from './events.mjs'
import { projectKey, scopeKeys } from './project.mjs'
import { nodePath, isNodePath } from './node-path.mjs'

export const capturePath = fileURLToPath(new URL('./capture.mjs', import.meta.url))

// A loose marker is useful for diagnostics, never sufficient to edit a hook.
export function observerCommand(entry) {
  const path = entry?.args?.[0]
  return (
    (typeof path === 'string' && /[\\/]observer[\\/]capture\.mjs$/.test(path)) ||
    (typeof entry?.command === 'string' &&
      /[\\/]observer[\\/]capture\.mjs['"]?\s+codex\s/.test(entry.command))
  )
}

// Decode only the two literal quoted arguments and fixed suffix we generate.
// The installer separately round-trips the entire handler before any edit.
export function decodeCommand(host, entry) {
  if (!observerCommand(entry)) return
  let node = host === 'copilot' ? entry.exec : entry.command
  let [path, provider, scope] = Array.isArray(entry.args) ? entry.args : []
  if (host === 'codex') {
    if (typeof node !== 'string') return
    const parts =
      process.platform === 'win32'
        ? /^"([^"%!\r\n]+)" "([^"%!\r\n]+)" (codex) ([a-z0-9-]+)$/.exec(node)
        : /^'((?:[^']|'\\'')+)' '((?:[^']|'\\'')+)' (codex) ([a-z0-9-]+)$/.exec(node)
    if (!parts) return
    ;[, node, path, provider, scope] =
      process.platform === 'win32' ? parts : parts.map((value) => value.replaceAll("'\\''", "'"))
  }
  if (
    host !== provider ||
    !isNodePath(node) ||
    typeof path !== 'string' ||
    (!isOpaque(scope) && !scopeKeys(scope))
  )
    return
  return { node, path, scope }
}

const common = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PermissionRequest',
  'PostToolUse',
  'SubagentStart',
  'SubagentStop',
  'Stop',
]
const extra = {
  claude: [
    'Notification',
    'PostModelSwitch',
    'PostToolUseFailure',
    'StopFailure',
    'SessionEnd',
    'TaskCreated',
    'TaskCompleted',
    'TeammateIdle',
  ],
  codex: ['PreModelRequest', 'Interrupt'],
}

function command(host, project, node, path) {
  if (host === 'copilot') return copilotConfig(node, [path, host, project])
  if (host === 'claude') return { command: node, args: [path, host, project] }
  const quote = (path) => {
    if (process.platform === 'win32') {
      if (/["%!\r\n]/.test(path)) throw new Error('Use installation paths without quotes, % or !.')
      return '"' + path + '"'
    }
    return "'" + path.replaceAll("'", "'\\''") + "'"
  }
  return { command: [quote(node), quote(path), host, project].join(' ') }
}

// A plain preview never opens host files.
export async function hookConfig(projectPath, host, options) {
  return generated(host, await projectKey(projectPath), options)
}

export function generated(host, scope, { interrupt = false, node = nodePath(), path = capturePath } = {}) {
  if (interrupt && host !== 'claude') throw new Error('Interrupt previews require Claude Code.')
  if (host === 'copilot') return command(host, scope, node, path)
  if (!Object.hasOwn(extra, host)) throw new Error('Choose claude, codex or copilot.')
  const handler = {
    type: 'command',
    ...command(host, scope, node, path),
    async: true,
    timeout: 3,
  }
  function handlerFor(name) {
    if (name === 'SessionEnd') return { ...handler, timeout: 1 }
    if (!interrupt || !correlated.has(name)) return handler
    const enabled = { ...handler, args: [...handler.args, '--interrupt'] }
    // Claude ignores async on Interrupt. Keep its lifetime short and
    // omit the option entirely so the preview describes actual behavior.
    if (name === 'Interrupt') {
      delete enabled.async
      enabled.timeout = 1
    }
    return enabled
  }
  return {
    // Claude's teardown is best effort. Don't increase its default exit budget.
    // Codex would run SessionEnd synchronously, so never register it there.
    hooks: Object.fromEntries(
      [...common, ...extra[host], ...(interrupt ? ['Interrupt'] : [])].map((name) => [
        name,
        [{ hooks: [handlerFor(name)] }],
      ]),
    ),
  }
}
