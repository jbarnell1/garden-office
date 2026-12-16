// Optional native benchmark. Run after desktop:setup on a graphical machine.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electron from '../desktop/node_modules/electron/index.js'

const home = mkdtempSync(join(tmpdir(), 'garden-frames-'))
try {
  const result = spawnSync(electron, ['desktop/frames.mjs'], {
    env: { ...process.env, GARDEN_CHECK_HOME: home, npm_node_execpath: process.execPath },
    stdio: 'inherit',
    windowsHide: true,
    timeout: 160000,
  })
  if (result.error) throw result.error
  if (result.status !== 0 || !existsSync(join(home, 'passed'))) throw Error('Frame check did not finish.')
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
