import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const electron = join(root, 'node_modules', 'electron')
const read = (file) => readFileSync(file, 'utf8').trim()
const expected = JSON.parse(read(join(root, 'package.json'))).dependencies.electron
const deps = JSON.parse(read(join(root, 'package.json'))).dependencies

function installed() {
  try {
    return (
      Object.entries(deps).every(([name,version]) => JSON.parse(read(join(root,'node_modules',name,'package.json'))).version === version) &&
      JSON.parse(read(join(electron, 'package.json'))).version === expected &&
      read(join(electron, 'dist', 'version')).replace(/^v/, '') === expected &&
      existsSync(join(electron, 'dist', read(join(electron, 'path.txt')))) &&
      existsSync(join(electron, 'cli.js'))
    )
  } catch {
    return false
  }
}

function run(...args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', windowsHide: true })
  if (result.error || result.status !== 0) {
    console.error(
      'Desktop setup failed. Check npm and Electron download access and retry with npm run desktop:setup.',
    )
    process.exit(1)
  }
}

if (!installed()) {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 12) || !process.env.npm_execpath) {
    console.error(
      'For desktop setup, run npm run desktop:setup with Node.js 22.12 or newer. The browser viewer is available with npm start.',
    )
    process.exit(1)
  }
  // Keep the optional runtime in its own locked package. Neither project
  // paths nor reader options are passed to npm or to the installer.
  console.log('Preparing Electron ' + expected + ' in desktop/node_modules…')
  run(process.env.npm_execpath, 'ci', '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-offline')
  run(join(electron, 'install.js'))
  if (!installed()) {
    console.error('The pinned Electron binary is missing. Check the Electron download configuration.')
    process.exit(1)
  }
}
