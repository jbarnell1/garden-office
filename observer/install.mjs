import { createHash } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { capturePath, decodeCommand, generated, observerCommand } from './handlers.mjs'
import { allowScope, projectKey, scopeKeys } from './project.mjs'
import { localPath, maxSize, readSettings, replaceSettings, same, settingsLocation } from './hook-file.mjs'
import { installPin, pinId, pinState, snapshot } from './pinned.mjs'

const object = (value) => value && typeof value === 'object' && !Array.isArray(value)
const manual = 'Cannot safely merge these settings. Review the file manually. No settings changed.'
const refuse = () => {
  throw Error(manual)
}

// Detect duplicate object properties (including escaped names), and numeric
// conversions that JSON.parse + stringify would otherwise silently discard.
function checkJson(source, value) {
  if (!object(value) || (Object.hasOwn(value, 'hooks') && !object(value.hooks))) refuse()
  const tokens = (text) => {
    let count = 0
    const numbers = []
    for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
      if (token.endsWith(':')) count++
      else if (!token.startsWith('"')) numbers.push(token)
    }
    return [count, numbers.sort()]
  }
  if (!isDeepStrictEqual(tokens(source), tokens(JSON.stringify(value)))) refuse()
}

async function selectedFolders(paths) {
  const folders = []
  const keys = new Set()
  for (const raw of paths) {
    const folder = localPath(await realpath(localPath(raw)))
    const key = await projectKey(folder)
    if (same(folder, resolve(homedir())) || keys.has(key))
      throw Error('Choose distinct project folders outside the home root.')
    keys.add(key)
    folders.push(folder)
  }
  return { folders, scope: allowScope(keys) }
}

// Do not trust a capture-like substring, the shape of one argument, or a
// previous install receipt. Recreate the exact managed handler for this event.
// Leave modified matchers, custom wrappers and foreign checkouts for review.
function requireOwned(host, name, entry, user, key) {
  const command = decodeCommand(host, entry)
  if (!command || (user ? !scopeKeys(command.scope) : command.scope !== key)) refuse()
  if (!pinId(command.path) && (user || !same(command.path, capturePath))) refuse()
  const interrupt = host === 'claude' && entry.args.at(-1) === '--interrupt'
  const expected = generated(host, command.scope, { ...command, interrupt }).hooks
  if (!Object.hasOwn(expected, name) || !isDeepStrictEqual(expected[name][0].hooks[0], entry)) refuse()
}

function merge(value, host, user, key, desired) {
  const changes = []
  const hooks = value.hooks ?? {}
  const names = new Set([...Object.keys(hooks), ...Object.keys(desired)])
  for (const name of names) {
    const replacement = Object.hasOwn(desired, name) && desired[name][0].hooks[0]
    const groups = Object.hasOwn(hooks, name) ? hooks[name] : []
    if (!Array.isArray(groups)) refuse()
    let found = false
    const next = []
    for (const group of groups) {
      if (!Array.isArray(group?.hooks)) refuse()
      const entries = []
      let edited = false
      for (const entry of group.hooks) {
        if (!observerCommand(entry)) {
          entries.push(entry)
          continue
        }
        if (found || Object.keys(group).length !== 1) refuse()
        requireOwned(host, name, entry, user, key)
        found = true
        if (!isDeepStrictEqual(replacement, entry)) {
          changes.push('- ' + name + ' ' + JSON.stringify(entry))
          if (replacement) changes.push('+ ' + name + ' ' + JSON.stringify(replacement))
          edited = true
        }
        if (replacement) entries.push(replacement)
      }
      if (!edited) next.push(group)
      else if (entries.length) next.push({ hooks: entries })
    }
    if (!found && replacement) {
      next.push({ hooks: [replacement] })
      changes.push('+ ' + name + ' ' + JSON.stringify(replacement))
    }
    if (!found && !replacement) continue
    if (next.length) hooks[name] = next
    else delete hooks[name]
  }
  if (Object.keys(hooks).length) value.hooks = hooks
  else delete value.hooks
  return changes
}

export async function manage({ project, host, user, allow, install, pin, interrupt, apply }) {
  const root = user ? undefined : await realpath(resolve(project))
  const location = settingsLocation(root, host, user)
  const before = await readSettings(location, true)
  if (!location || (before.state && before.state !== 'absent')) refuse()
  const value = before.value ?? {}
  if (!before.state) checkJson(before.source, before.value)
  const key = user ? undefined : await projectKey(root)
  const selected = user && install ? await selectedFolders(allow) : undefined
  const bundle = install && (user || pin) ? await snapshot() : undefined
  const desired = install
    ? generated(host, selected?.scope ?? key, { interrupt, path: bundle?.path }).hooks
    : {}
  const changes = merge(value, host, user, key, desired)
  const status = bundle ? await pinState(bundle.hash, bundle) : undefined
  if (status === 'drift' || status === 'unsafe')
    throw Error('Pinned files are changed or unsafe. Inspect them before proceeding.')
  if (!changes.length && status !== 'missing') return 'No changes needed.'
  const source = changes.length ? JSON.stringify(value, null, 2) + '\n' : before.source
  if (Buffer.byteLength(source) > maxSize) refuse()
  const token = createHash('sha256')
    .update(
      JSON.stringify([host, !!user, !!install, location.path, before.source, source, bundle?.hash, status]),
    )
    .digest('hex')
  if (apply !== undefined) {
    if (apply !== token) throw Error('Review token does not match. Preview again before applying.')
    if (bundle) await installPin(bundle)
    if (changes.length) await replaceSettings(location, before, source)
    return 'Applied. Review the host’s hook list and start a fresh session. Existing sessions can retain previous hooks.'
  }
  return [
    'Preview only. Keep this diff private. Target ' + JSON.stringify(location.path),
    ...(selected
      ? [
          'Replace the entire user allowlist with these folders',
          ...selected.folders.map((path) => '  ' + JSON.stringify(path)),
        ]
      : []),
    ...(interrupt
      ? ['Claude Interrupt is synchronous and saves a private turn fingerprint. Requires 2.1.335+.']
      : []),
    ...(bundle
      ? [(status === 'current' ? 'Reuse' : 'Create') + ' pinned capture ' + JSON.stringify(bundle.path)]
      : []),
    ...(changes.length
      ? ['Garden Office entries only. The JSON file will be formatted with two spaces.', ...changes]
      : []),
    'After reviewing, repeat the same command with --apply ' + token,
  ].join('\n')
}
