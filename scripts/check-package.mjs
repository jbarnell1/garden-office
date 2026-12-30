// Offline, opt-in diagnostic for a trusted local development build. Only
// a private copy is changed. No test bootstrap ships with Garden Office.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cp,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { nativeCli } from '../lib/native-cli.mjs'
import { inspectPackage } from './desktop-integrity.mjs'
import { manifest, verifyDesktop } from './desktop-payload.mjs'
import { isolatedProfile } from './desktop-profile.mjs'
import { checkMac } from './mac-check.mjs'
import { verifyLauncher } from './windows-check.mjs'

async function check(directory, expected) {
  const mac = process.platform === 'darwin'
  if (!mac && process.platform !== 'win32') throw Error('Use a Mac or Windows computer matching the package.')
  if (process.argv.length !== 4 || !/^[0-9a-f]{64}$/.test(expected))
    throw Error('Usage: node scripts/check-package.mjs "<application folder>" <approved Application SHA-256>')
  const source = resolve(directory)
  if (mac && basename(source) !== manifest.productName + '.app')
    throw Error('Supply the Garden Office.app directory.')
  const program = mac ? 'Contents/MacOS/' + manifest.productName : manifest.productName + '.exe'
  assert.ok(
    (await lstat(source)).isDirectory(),
    'Supply the application folder, not an archive or executable',
  )
  assert.ok((await lstat(join(source, program))).isFile(), 'Expected the packaged Garden Office executable')
  console.log('1/4 Checking all native files against the approved application digest…')
  assert.equal(
    (await inspectPackage(source)).hash,
    expected,
    'Application digest mismatch. Check the original local build.',
  )
  const home = await realpath(await mkdtemp(join(tmpdir(), 'garden package check ')))
  try {
    const copy = join(home, 'application', basename(source))
    await mkdir(join(home, 'application'))
    // Use the Mac copy tool so the bundle keeps native metadata.
    if (mac) execFileSync('/usr/bin/ditto', [source, copy])
    else await cp(source, copy, { recursive: true, verbatimSymlinks: true, force: false, errorOnExist: true })
    assert.equal((await inspectPackage(copy)).hash, expected, 'Application changed during copying.')
    const executable = join(copy, program)
    const payload = join(copy, mac ? 'Contents/Resources' : 'resources', 'app')
    console.log('2/4 Checking application identity, checkout and synthetic hook delivery…')
    if (mac) await checkMac(copy)
    else {
      await nativeCli(executable, basename(executable))
      await verifyLauncher(executable)
    }
    await verifyDesktop(payload, true)
    const node = await nativeCli(process.execPath, mac ? 'node' : 'node.exe')
    const shell = join(payload, 'desktop')
    // Use the real executable, preload and application entry. A test-only
    // bootstrap sets up the profile before importing the original main.mjs.
    await copyFile(new URL('../desktop/check.mjs', import.meta.url), join(shell, 'check.mjs'))
    await writeFile(join(payload, 'package.json'), JSON.stringify({ ...manifest, main: 'desktop/check.mjs' }))
    await rename(join(shell, 'sprout.mjs'), join(shell, 'status.mjs'))
    await writeFile(
      join(shell, 'sprout.mjs'),
      "import { sprout as create } from './status.mjs'\nexport const sprout = () => create({ testing: true })\n",
      { flag: 'wx' },
    )
    for (const name of ['Juniper Studio', 'Orchard']) await mkdir(join(home, name))
    const env = await isolatedProfile(home)
    env.GARDEN_CHECK_HOME = home
    env.GARDEN_CHECK_NODE = node.binary
    console.log('3/4 Opening a hidden copy with temporary projects and simulated native prompts…')
    const result = spawnSync(executable, ['--user-data-dir=' + join(home, 'profile')], {
      cwd: home,
      env,
      stdio: 'inherit',
      windowsHide: true,
      timeout: 95000,
    })
    if (result.error) throw result.error
    assert.equal(
      result.status,
      0,
      'Native check stopped. Check the application approval, architecture and WebGL 2 support.',
    )
    assert.equal(
      await readFile(join(home, 'passed'), 'utf8'),
      'ok',
      'The application exited before the check finished.',
    )
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 4 })
  }
  console.log('4/4 Companion, project switching and shutdown passed. Temporary copy removed.')
}

check(...process.argv.slice(2)).catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
