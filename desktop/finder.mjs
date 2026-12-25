import { mkdir, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import { nativeCli } from '../lib/native-cli.mjs'

// Finder doesn't read a developer's shell profile. Use known installation
// directories only, with no shell startup, PATH scan or command invocation.
export const toolFolders = (home) => [
  '/usr/bin',
  '/bin',
  '/usr/sbin',
  '/sbin',
  '/opt/homebrew/bin',
  '/usr/local/bin',
  '/opt/local/bin',
  ...(home.includes(':') ? [] : [posix.join(home, '.local/bin')]),
]

// Without a project the app shows an office with nothing in it. Never borrow
// the folder the app happened to start in.
export async function welcomeFolder(directory) {
  const root = join(directory, 'Welcome')
  await mkdir(root, { recursive: true, mode: 0o700 })
  if (!(await lstat(root)).isDirectory()) throw Error('Expected the private welcome directory')
  return root
}

async function prepareTools(directory, env, inspect, candidates, expected) {
  const root = await welcomeFolder(directory)
  delete env.npm_node_execpath
  for (const path of candidates) {
    try {
      // Only a preview path. Never launch a program to test it.
      const { binary } = await inspect(path, expected)
      env.npm_node_execpath = binary
      break
    } catch {
      // A missing optional CLI must not prevent the office from opening.
    }
  }
  return root
}

export function finderEnvironment(directory, env = process.env, inspect = nativeCli) {
  const folders = toolFolders(homedir())
  env.PATH = folders.join(':')
  return prepareTools(
    directory,
    env,
    inspect,
    folders.map((folder) => posix.join(folder, 'node')),
    'node',
  )
}

export function windowsEnvironment(directory, env = process.env, inspect = nativeCli) {
  // Explorer does not supply npm_node_execpath. Never generate a hook
  // against the GUI app itself or a relative binary inside a project.
  const drivePath = (path) => typeof path === 'string' && /^[A-Z]:[\\/]/i.test(path)
  const folders = [env.ProgramFiles, env['ProgramFiles(x86)']].filter(drivePath)
  if (drivePath(env.LOCALAPPDATA)) folders.push(win32.join(env.LOCALAPPDATA, 'Programs'))
  const candidates = folders.map((folder) => win32.join(folder, 'nodejs', 'node.exe'))
  return prepareTools(directory, env, inspect, candidates, 'node.exe')
}

export async function chooseNode({
  parent,
  current,
  dialog,
  env = process.env,
  inspect = nativeCli,
  expected = 'node',
}) {
  const result = await dialog.showOpenDialog(parent, {
    title: 'Choose the trusted Node.js executable for hook previews',
    properties: ['openFile'],
  })
  if (result.canceled || result.filePaths.length !== 1 || !current()) return
  const selected = await inspect(result.filePaths[0], expected)
  if (!current()) return
  const confirmation = await dialog.showMessageBox(parent, {
    type: 'question',
    message: 'Use this Node.js executable in hook previews?',
    detail:
      'Only continue if you trust this installation. This changes newly generated previews during this run. Reopen Connect a host to refresh an existing preview. Nothing will be installed or started.\n\n' +
      selected.binary,
    buttons: ['Cancel', 'Use for previews'],
    defaultId: 0,
    cancelId: 0,
  })
  if (!current() || confirmation.response !== 1) return
  const verified = await inspect(selected.binary, expected)
  if (verified.binary !== selected.binary || verified.version !== selected.version)
    throw Error('Node changed')
  if (current()) env.npm_node_execpath = verified.binary
}

// The OS remains the source of truth, including when a user or administrator
// declines a login item. Never add login arguments or a remembered project.
export function loginItem(app, unavailable) {
  function reflect(item) {
    try {
      const state = app.getLoginItemSettings()
      item.checked = state.openAtLogin && state.status !== 'requires-approval'
      item.enabled = true
    } catch {
      item.checked = false
      item.enabled = false
    }
  }
  const item = {
    label: 'Open at login',
    type: 'checkbox',
    click(menuItem) {
      const requested = menuItem.checked
      try {
        app.setLoginItemSettings({ openAtLogin: requested })
        reflect(menuItem)
        if (menuItem.checked === requested && menuItem.enabled) return
      } catch {
        reflect(menuItem)
      }
      unavailable()
    },
  }
  reflect(item)
  return item
}
