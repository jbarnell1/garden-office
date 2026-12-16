import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { constants } from 'node:fs'
import { access, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { desktopId, manifest, stageDesktop, verifyDesktop } from './desktop-payload.mjs'

export async function checkMac(app) {
  const contents = join(app, 'Contents')
  const info = join(contents, 'Info.plist')
  const value = (key) =>
    execFileSync('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', info], { encoding: 'utf8' }).trim()
  assert.equal(value('CFBundleIdentifier'), desktopId)
  assert.equal(value('CFBundleExecutable'), manifest.productName)
  assert.equal(value('CFBundleShortVersionString'), manifest.version)
  await access(join(contents, 'MacOS', manifest.productName), constants.X_OK)
  const icon = value('CFBundleIconFile')
  await access(join(contents, 'Resources', icon.endsWith('.icns') ? icon : icon + '.icns'))
}

// A portable preflight. Passing a real .app on a Mac additionally checks
// native metadata and the exact payload in the finished application.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length > 3) throw Error('Supply one .app directory or no arguments.')
  const tmp = process.argv[2] ? undefined : await mkdtemp(join(tmpdir(), 'garden mac staging '))
  const app = tmp ? join(tmp, manifest.productName + '.app') : resolve(process.argv[2])
  try {
    const payload = join(app, 'Contents', 'Resources', 'app')
    if (tmp) await stageDesktop(payload)
    else await checkMac(app)
    const count = await verifyDesktop(payload)
    console.log('Verified ' + count + ' runtime files, local viewer and isolated hook delivery.')
    console.log(
      tmp ? 'Source preflight only. Run npm run mac:build on macOS.' : 'Mac bundle metadata verified.',
    )
  } finally {
    if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 3 })
  }
}
