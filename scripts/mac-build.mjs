import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageDesktop } from './desktop-build.mjs'
import { manifest } from './desktop-payload.mjs'
import { checkMac } from './mac-check.mjs'
import { verifyBuiltArchive } from './desktop-integrity.mjs'

if (process.platform !== 'darwin')
  throw Error('Run npm run mac:build on a Mac. For a portable preflight, run npm run mac:check.')
const artwork = fileURLToPath(new URL('../desktop/assets/AppIcon.png', import.meta.url))
const temp = await mkdtemp(join(tmpdir(), 'garden icons '))
try {
  const iconset = join(temp, 'GardenOffice.iconset')
  const icon = join(temp, 'GardenOffice.icns')
  await mkdir(iconset)
  for (const points of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const size = String(points * scale)
      const file = 'icon_' + points + 'x' + points + (scale === 2 ? '@2x' : '') + '.png'
      execFileSync('/usr/bin/sips', ['-z', size, size, artwork, '--out', join(iconset, file)])
    }
  }
  execFileSync('/usr/bin/iconutil', ['-c', 'icns', '-o', icon, iconset])
  const { app, release } = await packageDesktop({ platform: 'darwin', icon })
  await checkMac(app, icon)
  const zip = join(release, 'Garden-Office-' + manifest.version + '-mac-' + process.arch + '.zip')
  execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', app, zip])
  await verifyBuiltArchive(app, zip)
  console.log('Unsigned local build. No Apple signing or notarization requested.')
  console.log(app)
  console.log(zip)
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 3 })
}
