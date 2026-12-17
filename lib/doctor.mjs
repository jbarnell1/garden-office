import { lstat, realpath } from 'node:fs/promises'
import { resolve, isAbsolute } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { observerCommand, decodeCommand, generated } from '../observer/handlers.mjs'
import { settingsLocation, readSettings } from '../observer/hook-file.mjs'
import { executable } from '../observer/node-path.mjs'
import { pinId, pinState, snapshot } from '../observer/pinned.mjs'
import { scopeKeys, projectKey } from '../observer/project.mjs'
import { correlated, digest, isOpaque } from '../observer/events.mjs'
import { readEvents } from '../observer/index.mjs'
import { hookFiles } from '../public/host-files.js'
import { hosts } from '../public/core.js'
import { signalHealth } from '../public/signal-health.js'
import { worktrees } from './worktrees.mjs'

// Only diagnose a different key if replacing it restores the entire preview
// entry, including filters. Use the generated Codex prefix as a literal.
function differsOnlyByCheckout(candidate, preview) {
  const entry = preview.hooks ? candidate.hooks[0] : candidate
  const expected = preview.hooks?.[0] ?? preview
  let corrected
  if (expected.args) {
    if (!Array.isArray(entry.args) || !isOpaque(entry.args[2])) return false
    corrected = { ...entry, args: entry.args.with(2, expected.args[2]) }
  } else {
    const prefix = expected.command.slice(0, expected.command.lastIndexOf(' ') + 1)
    const value = entry.command
    if (typeof value !== 'string' || !value.startsWith(prefix) || !isOpaque(value.slice(prefix.length)))
      return false
    corrected = { ...entry, command: expected.command }
  }
  return isDeepStrictEqual(preview.hooks ? { ...candidate, hooks: [corrected] } : corrected, preview)
}

function compare(actual, expected) {
  if (!actual || typeof actual !== 'object' || Array.isArray(actual)) return { state: 'invalid' }
  const { hooks = {} } = actual
  if (!hooks || typeof hooks !== 'object' || Array.isArray(hooks)) return { state: 'invalid' }
  if (expected.version && actual.version !== expected.version) return { state: 'version' }
  const missing = [],
    changed = [],
    duplicates = []
  const names = Object.keys(expected.hooks)
  let matched = 0,
    otherCheckout = false
  for (const name of names) {
    const groups = Object.hasOwn(hooks, name) ? hooks[name] : []
    if (!Array.isArray(groups)) return { state: 'invalid' }
    let count = 0,
      exact = false
    for (const group of groups) {
      const entries = expected.version ? [group] : group?.hooks
      if (!Array.isArray(entries)) return { state: 'invalid' }
      for (const entry of entries) {
        if (!observerCommand(entry)) continue
        count++
        const candidate = expected.version ? entry : { ...group, hooks: [entry] }
        const preview = expected.hooks[name][0]
        if (isDeepStrictEqual(candidate, preview)) exact = true
        else {
          otherCheckout ||= differsOnlyByCheckout(candidate, preview)
          if (!changed.includes(name)) changed.push(name)
        }
      }
    }
    if (exact) matched++
    if (!count) missing.push(name)
    if (count > 1) duplicates.push(name)
  }
  return {
    state: changed.length || duplicates.length ? 'review' : missing.length ? 'partial' : 'match',
    expected: names.length,
    matched,
    missing,
    changed,
    duplicates,
    ...(otherCheckout && { otherCheckout }),
  }
}

// Never spawn a host or a command. Only stat literal local Node executables
// in recognizable generated entries and check fixed files under Garden home.
async function runtimeDetails(file, host, path, user) {
  const details = user ? { user: true } : {}
  const commands = []
  const nodes = new Set()
  for (const groups of Object.values(file?.hooks ?? {})) {
    if (!Array.isArray(groups)) continue
    for (const group of groups) {
      const entries = host === 'copilot' ? [group] : group?.hooks
      if (!Array.isArray(entries)) continue
      for (const entry of entries) {
        const command = decodeCommand(host, entry)
        if (!command) continue
        commands.push(command)
        if (nodes.size < 8) nodes.add(command.node)
      }
    }
  }
  if ([...nodes].some((node) => !executable(node))) details.executable = 'missing'
  const key = await projectKey(path)
  let scope = key
  let capture
  if (user && commands.length) {
    const selected = commands[0].scope
    if (scopeKeys(selected)) {
      scope = selected
      details.allowed = commands.every((command) => scopeKeys(command.scope)?.includes(key))
    } else details.allowed = false
  }
  const pinned = commands.find((command) => pinId(command.path))
  if (pinned) {
    capture = pinned.path
    details.pinned = commands.every((command) => command.path === capture)
      ? await pinState(pinId(capture), await snapshot())
      : 'mixed'
  }
  return { details, scope, capture }
}

async function inspectFile(path, host, user) {
  const file = await readSettings(settingsLocation(path, host, user))
  if (file.state) return file
  // A partially replaced preview still needs a clear diagnosis, even if
  // the user added only the Interrupt entry or omitted it by accident.
  const interrupt =
    host === 'claude' &&
    [...correlated].some((name) => {
      const groups = file.value?.hooks?.[name]
      return (
        Array.isArray(groups) &&
        groups.some(
          (group) =>
            Array.isArray(group?.hooks) &&
            group.hooks.some(
              (entry) =>
                observerCommand(entry) &&
                (name === 'Interrupt' || (Array.isArray(entry.args) && entry.args.at(-1) === '--interrupt')),
            ),
        )
      )
    })
  const { details, scope, capture } = await runtimeDetails(file.value, host, path, user)
  let preview
  try {
    preview = generated(host, scope, { interrupt, path: capture })
  } catch {
    return { state: 'preview', ...details }
  }
  const result = { ...compare(file.value, preview), ...details }
  if (
    result.state !== 'invalid' &&
    result.state !== 'version' &&
    (details.executable ||
      (details.pinned && details.pinned !== 'current') ||
      details.allowed === false ||
      (user && !details.pinned && result.matched))
  )
    result.state = 'review'
  if (interrupt) {
    const partial =
      result.state === 'invalid' ||
      ['changed', 'missing', 'duplicates'].some((field) =>
        result[field]?.some((name) => correlated.has(name)),
      )
    result.interrupt = partial ? 'partial' : 'match'
  }
  return result
}

async function inspectCheckout(tree, index, selected, checkFiles, user) {
  const label = index ? 'Worktree ' + index : 'Current'
  if (!tree.path || tree.row?.missing) return { label, available: false }
  // Use non-pruning reads even if a segment has expired. Do not ask for
  // return bindings, usage readings, local updates or chat information.
  const events = await readEvents(tree.path, { prune: false }).catch(() => null)
  const results = []
  for (const host of selected) {
    const { status, latest } = signalHealth(events, host, 0)
    const delivery = latest?.at < tree.since ? 'previous' : status
    results.push({
      host,
      delivery,
      ...(checkFiles && {
        file: await inspectFile(tree.path, host, user).catch(() => ({ state: 'unreadable' })),
      }),
    })
  }
  return { label, available: true, hosts: results }
}

const connected = (root) => worktrees(root, digest(root)).sources()

export async function diagnose(
  { project, host, linked = false, checkFiles = false, user = false },
  sources = connected,
) {
  if (!project || (host !== undefined && !Object.hasOwn(hookFiles, host))) throw RangeError()
  if (process.env.GARDEN_OFFICE_HOME && !isAbsolute(process.env.GARDEN_OFFICE_HOME)) throw RangeError()
  if (user && (!checkFiles || !['claude', 'codex'].includes(host))) throw RangeError()
  const root = await realpath(resolve(project))
  if (!(await lstat(root)).isDirectory()) throw RangeError()
  const trees = linked ? await sources(root) : [{ path: root }]
  const selected = host ? [host] : Object.keys(hookFiles)
  const checkouts = []
  for (const [index, tree] of trees.entries())
    checkouts.push(await inspectCheckout(tree, index, selected, checkFiles, user))
  return { version: 1, checkouts, ...(user && { user: true }) }
}

const signals = {
  recent: 'signal within 5 min',
  quiet: 'older signal',
  empty: 'no signal in retained history',
  previous: 'only before the checkout changed',
  offline: 'history unavailable',
}
const files = {
  absent: 'no local file',
  invalid: 'check JSON and hook structure',
  version: 'check Copilot version field',
  skipped: 'file skipped for safety',
  unreadable: 'file unavailable',
  preview: 'preview unavailable',
}

export function describe({ checkouts, user }) {
  const lines = [user ? 'Garden Office · User hook check' : 'Garden Office · Local hook check']
  const tips = new Set()
  for (const tree of checkouts) {
    if (!tree.available) {
      lines.push(tree.label + ' · unavailable')
      tips.add('Review missing folders in Local sessions → Worktrees.')
      continue
    }
    lines.push(tree.label)
    for (const { host, delivery, file } of tree.hosts) {
      const label = file ? (files[file.state] ?? file.matched + '/' + file.expected + ' preview matches') : ''
      lines.push('  ' + [hosts[host], label, signals[delivery]].filter(Boolean).join(' · '))
      if (file?.executable === 'missing') lines.push('    Node executable missing or not executable')
      if (file?.pinned) lines.push('    pinned capture · ' + file.pinned)
      if (file?.allowed !== undefined)
        lines.push(file.allowed ? '    on allowlist' : '    missing from some or all allowlists')
      if (file?.otherCheckout) lines.push('    different checkout key')
      if (file?.interrupt)
        lines.push(
          file.interrupt === 'match'
            ? '    Interrupt preview matches'
            : '    Interrupt preview incomplete · compare all --interrupt entries',
        )
      for (const field of ['missing', 'changed', 'duplicates']) {
        const list = file?.[field]
        if (list?.length)
          lines.push(
            '    ' + field + ' · ' + (list.length === file.expected ? 'all preview events' : list.join(', ')),
          )
      }
      if (!file) tips.add('Add --check-files to compare local project hook entries with this installation.')
      else if (user || file.pinned || file.executable) {
        if (file.state !== 'match')
          tips.add(
            'Review the installer diff in docs/HOOKS.md. Include the full allowlist for user installs.',
          )
      } else if (file.otherCheckout)
        tips.add(
          'In Connect a host, select the affected checkout and compare View JSON. Keep unrelated entries.',
        )
      else if (file.state === 'review')
        tips.add(
          'Review changed or duplicate entries. Moving Node, the checkout or Garden Office can change the preview.',
        )
      else if (file.state !== 'match')
        tips.add(
          'For hosts you use, compare Connect a host → View JSON with this checkout. Keep unrelated entries.',
        )
      if (delivery === 'offline') tips.add('Check access to your private Garden Office state folder.')
      else if (delivery !== 'recent' && (!file || file.state !== 'absent'))
        tips.add(
          'Check delivery in Connect a host during normal work. Confirm the checkout and GARDEN_OFFICE_HOME agree.',
        )
    }
  }
  if (tips.size) lines.push('', ...tips)
  lines.push('Host permissions and registration were not checked.')
  return lines.join('\n')
}
