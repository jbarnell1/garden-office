import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The packaged app carries an exact set of runtime files under vendor.
// Never search upwards into the project, parent directories or NODE_PATH.
const dir = fileURLToPath(new URL('.', import.meta.url))
const vendor = join(dir, existsSync(join(dir, 'package.json')) ? 'node_modules' : 'vendor')
const pkg = join(vendor, 'node-pty')
const load = createRequire(import.meta.url)
export const terminalFiles = {
  script: ['terminal-xterm.js', '@xterm/xterm/lib/xterm.js'],
  css: ['terminal-xterm.css', '@xterm/xterm/css/xterm.css'],
  fit: ['terminal-fit.js', '@xterm/addon-fit/lib/addon-fit.js'],
  search: ['terminal-search.js', '@xterm/addon-search/lib/addon-search.js'],
}
export const terminalAssets = Object.fromEntries(
  Object.entries(terminalFiles).map(([key, [path]]) => [key, './' + path]),
)

export function terminalAsset(name) {
  const found = Object.values(terminalFiles).find(([path]) => path === name)
  if (found) return readFile(join(vendor, found[1]))
}

export function nativePty() {
  try {
    if (Object.values(terminalFiles).some(([, file]) => !existsSync(join(vendor, file)))) return
    if (process.platform === 'win32') {
      const base = join(pkg, 'prebuilds', 'win32-' + process.arch)
      load(join(base, 'conpty.node'))
      if (!existsSync(join(base, 'conpty', 'conpty.dll'))) return
    }
    const pty = load(join(pkg, 'lib/index.js'))
    if (process.platform !== 'win32') return pty
    return {
      spawn(...args) {
        const terminal = pty.spawn(...args)
        // node-pty 1.1.0 closes the output socket on natural ConPTY exit,
        // but only disposes its worker on kill. Don't kill an exited PID.
        terminal.onExit(() => {
          terminal._agent?._conoutSocketWorker?.dispose()
          terminal._agent?.inSocket?.destroy()
        })
        return terminal
      },
    }
  } catch {
    // A missing or incompatible native library must not prevent conversations.
    return undefined
  }
}

export function shellProfile(platform = process.platform, env = process.env) {
  if (platform === 'win32') {
    const executable = join(
      env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    )
    return { executable, args: ['-NoLogo'] }
  }
  const fallback = platform === 'darwin' ? '/bin/zsh' : '/bin/sh'
  const listed = (() => {
    try {
      return readFileSync('/etc/shells', 'utf8').split(/\r?\n/)
    } catch {
      return []
    }
  })()
  const executable = env.SHELL?.startsWith('/') && listed.includes(env.SHELL) ? env.SHELL : fallback
  return { executable, args: ['-l'] }
}

// Preserve the user's development PATH and normal shell startup. Credentials
// come from the user's own shell/keychain, never an Office adapter's env.
export function shellEnvironment(env, ref) {
  const keep =
    /^(PATH|HOME|USER|SHELL|LOGNAME|LANG|LANGUAGE|LC_\w+|TMPDIR|TEMP|TMP|TZ|DISPLAY|WAYLAND_DISPLAY|XDG_(RUNTIME_DIR|CONFIG_HOME|DATA_HOME)|SSH_AUTH_SOCK|SystemRoot|windir|ComSpec|PATHEXT|USERPROFILE|HOMEDRIVE|HOMEPATH|USER(DOMAIN|NAME)|LOCALAPPDATA|APPDATA|ProgramData|ProgramFiles(\(x86\))?|ProgramW6432|CommonProgramFiles(\(x86\))?|CommonProgramW6432|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|COMPUTERNAME|OS|PUBLIC|PSModulePath)$/i
  return {
    ...Object.fromEntries(
      Object.entries(env).filter(([name, value]) => keep.test(name) && typeof value === 'string'),
    ),
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    GARDEN_PANE_ID: ref,
  }
}
