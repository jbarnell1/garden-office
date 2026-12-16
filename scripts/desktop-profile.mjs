import { mkdir } from 'node:fs/promises'
import { delimiter, dirname, join } from 'node:path'

// Don't inherit authentication, Git overrides, Node injection flags,
// personal shell paths or settings from the workstation running the check.
export async function isolatedProfile(home) {
  const env = { HOME: home, USERPROFILE: home, GARDEN_OFFICE_HOME: join(home, 'settings') }
  for (const key of ['SystemRoot', 'SystemDrive', 'WINDIR', 'PATHEXT', 'LANG', 'LC_ALL']) {
    if (process.env[key]) env[key] = process.env[key]
  }
  const system =
    process.platform === 'win32' ? [join(env.SystemRoot, 'System32'), env.SystemRoot] : ['/usr/bin', '/bin']
  env.PATH = [dirname(process.execPath), ...system].join(delimiter)
  for (const name of [
    'APPDATA',
    'LOCALAPPDATA',
    'XDG_CONFIG_HOME',
    'XDG_CACHE_HOME',
    'XDG_DATA_HOME',
    'CODEX_HOME',
    'CLAUDE_CONFIG_DIR',
    'GH_CONFIG_DIR',
    'TMPDIR',
  ]) {
    env[name] = join(home, name)
    await mkdir(env[name], { recursive: true, mode: 0o700 })
  }
  env.TEMP = env.TMP = env.TMPDIR
  return env
}
