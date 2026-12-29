// Keep cleanup outside Electron so Chromium has released its Windows profile locks.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electron from '../desktop/node_modules/electron/index.js'
import { isolatedProfile } from './desktop-profile.mjs'

const workspace = process.argv.includes('--workspace')
const documents = process.argv.includes('--documents')
const signIn = process.argv.includes('--sign-in')
// A throwaway certificate for this run. Git for Windows brings its own OpenSSL.
function certificate(folder) {
  const args = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=fixture']
  const files = ['-keyout', join(folder, 'key.pem'), '-out', join(folder, 'cert.pem')]
  const run = (tool) =>
    execFileSync(tool, [...args, ...files], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
  try {
    run('openssl')
  } catch (error) {
    if (error.code !== 'ENOENT' || process.platform !== 'win32') throw error
    const git = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim()
    run(join(git, '..', '..', 'bin', 'openssl.exe'))
  }
}
const home = realpathSync(mkdtempSync(join(tmpdir(), 'garden-desktop-')))
try {
  for (const name of ['Juniper Studio', 'Orchard']) mkdirSync(join(home, name))
  if (signIn) certificate(home)
  const env = await isolatedProfile(home)
  if (process.platform === 'linux') {
    for (const key of [
      'DISPLAY',
      'WAYLAND_DISPLAY',
      'XAUTHORITY',
      'XDG_RUNTIME_DIR',
      'DBUS_SESSION_BUS_ADDRESS',
    ])
      if (process.env[key]) env[key] = process.env[key]
  }
  if (process.env.GARDEN_DESKTOP_PICTURES) env.GARDEN_DESKTOP_PICTURES = process.env.GARDEN_DESKTOP_PICTURES
  const result = spawnSync(
    electron,
    [
      workspace
        ? 'desktop/check-workspace.mjs'
        : signIn
          ? 'desktop/check-sign-in.mjs'
        : documents
          ? 'desktop/check-documents.mjs'
          : 'desktop/check.mjs',
      '--user-data-dir=' + join(home, 'profile'),
    ],
    {
      env: { ...env, GARDEN_CHECK_HOME: home, npm_node_execpath: process.execPath },
      stdio: 'inherit',
      windowsHide: true,
      timeout: 90000,
    },
  )
  if (result.error) throw result.error
  if (result.status !== 0 || !existsSync(join(home, 'passed'))) throw Error('Desktop check did not finish.')
  console.log(
    workspace
      ? 'Workspace view passed.'
      : signIn
        ? 'Company sign-in passed with made-up sites.'
      : documents
        ? 'Documents passed: notes, pictures and a sealed page.'
      : 'Desktop passed: WebGL, companion and pin, request visit, hook preview, canceled picker, project and reload isolation, quit.',
  )
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
