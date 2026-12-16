import { execFileSync } from 'node:child_process'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageDesktop } from './desktop-build.mjs'
import { manifest } from './desktop-payload.mjs'
import { verifyLauncher } from './windows-check.mjs'
import { verifyBuiltArchive } from './desktop-integrity.mjs'

if (process.platform !== 'win32')
  throw Error('Run npm run windows:build on Windows. For a portable preflight, run npm run windows:check.')

const icon = fileURLToPath(new URL('../desktop/assets/AppIcon.ico', import.meta.url))
const { app, directory, release } = await packageDesktop({ icon, platform: 'win32' })
await verifyLauncher(app)
const zip = join(release, 'Garden-Office-' + manifest.version + '-windows-' + process.arch + '.zip')
const tar = join(process.env.SystemRoot, 'System32', 'tar.exe')
execFileSync(tar, ['-a', '-cf', zip, '-C', release, basename(directory)], { windowsHide: true })
await verifyBuiltArchive(directory, zip)
console.log('Verified the local Windows package and VS Code handoff. Keep the entire folder together.')
console.log('Unsigned local build. No installer, registration or publishing.')
console.log(app)
console.log(zip)
