// Keep cleanup outside Electron so Chromium has released its Windows profile locks.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electron from '../desktop/node_modules/electron/index.js'
import { isolatedProfile } from './desktop-profile.mjs'

const workspace = process.argv.includes('--workspace')
const documents = process.argv.includes('--documents')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'garden-desktop-')))
try {
  for (const name of ['Juniper Studio', 'Orchard']) mkdirSync(join(home, name))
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
      : documents
        ? 'Documents passed: notes, pictures and a sealed page.'
      : 'Desktop passed: WebGL, companion and pin, request visit, hook preview, canceled picker, project and reload isolation, quit.',
  )
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
