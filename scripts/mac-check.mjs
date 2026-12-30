import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { constants } from 'node:fs'
import { access, lstat, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { desktopId, manifest, stageDesktop, verifyDesktop } from './desktop-payload.mjs'

export async function checkMac(app, expectedIcon) {
  if (process.platform !== 'darwin') throw Error('Check an actual .app on macOS.')
  const contents = join(app, 'Contents')
  const info = join(contents, 'Info.plist')
  const value = (key) =>
    execFileSync('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', info], { encoding: 'utf8' }).trim()
  assert.equal(value('CFBundleIdentifier'), desktopId)
  assert.equal(value('CFBundleExecutable'), manifest.productName)
  assert.equal(value('CFBundleShortVersionString'), manifest.version)
  assert.equal(value('CFBundlePackageType'), 'APPL')
  const executable = join(contents, 'MacOS', manifest.productName)
  assert.ok((await lstat(executable)).isFile(), 'Missing native Mac executable')
  await access(executable, constants.X_OK)
  // file is part of macOS and does not require the Xcode command-line tools.
  const format = execFileSync('/usr/bin/file', ['-b', executable], { encoding: 'utf8' })
  assert.match(format, /Mach-O/)
  assert.match(
    format,
    process.arch === 'arm64' ? /\barm64\b/ : /\bx86_64\b/,
    'Use a matching Mac and Node architecture',
  )
  const icon = value('CFBundleIconFile')
  assert.match(icon, /^[\w -]+(?:\.icns)?$/)
  const installed = join(contents, 'Resources', icon.endsWith('.icns') ? icon : icon + '.icns')
  const bytes = await readFile(installed)
  assert.equal(bytes.toString('ascii', 0, 4), 'icns', 'Expected a Mac Dock icon.')
  if (expectedIcon) {
    assert.ok(
      bytes.equals(await readFile(expectedIcon)),
      'The packaged icon differs from Garden Office artwork.',
    )
    console.log('Verified Garden Office Dock artwork (.icns).')
  }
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
    const count = await verifyDesktop(payload, !tmp)
    console.log('Verified ' + count + ' runtime files, local viewer and isolated hook delivery.')
    console.log(
      tmp ? 'Source preflight only. Run npm run mac:build on macOS.' : 'Mac bundle metadata verified.',
    )
  } finally {
    if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 3 })
  }
}
