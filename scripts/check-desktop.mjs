// Keep cleanup outside Electron so Chromium has released its Windows profile locks.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electron from '../desktop/node_modules/electron/index.js'

const home = mkdtempSync(join(tmpdir(), 'garden-desktop-'))
try {
  for (const name of ['Juniper Studio', 'Orchard']) mkdirSync(join(home, name))
  const result = spawnSync(electron, ['desktop/check.mjs'], {
    env: { ...process.env, GARDEN_CHECK_HOME: home, npm_node_execpath: process.execPath },
    stdio: 'inherit',
    windowsHide: true,
    timeout: 90000,
  })
  if (result.error) throw result.error
  if (result.status !== 0 || !existsSync(join(home, 'passed'))) throw Error('Desktop check did not finish.')
  console.log(
    'Desktop passed: WebGL, companion and pin, request visit, hook preview, canceled picker, project and Classic isolation, quit.',
  )
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
