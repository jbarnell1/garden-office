// Optional local VSIX check. The default path never starts VS Code.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { checkArchiveFiles } from './desktop-integrity.mjs'
import { isolatedProfile } from './desktop-profile.mjs'

const source = fileURLToPath(new URL('../editors/vscode/', import.meta.url))
const win = process.platform === 'win32'
const files = {
  'package.json': 'package.json',
  'extension.cjs': 'extension.cjs',
  'local.cjs': 'local.cjs',
  'readme.md': 'README.md',
  'LICENSE.txt': 'LICENSE',
}

// Portable mode overrides both isolation flags. Never run the CLI if
// the portable data directory (including a broken symlink) is present.
export async function standardCli(input, platform = process.platform) {
  assert.ok(isAbsolute(input), 'Provide the full path to the trusted VS Code CLI.')
  if (win && platform === 'win32')
    assert.match(input, /^[a-z]:[\\/]/i, 'Choose a local VS Code installation.')
  const cli = await realpath(input)
  const mac = platform === 'darwin'
  const root = resolve(dirname(cli), mac ? '../../../..' : '..')
  const expected = mac ? 'Contents/Resources/app/bin/code' : 'bin/code.cmd'
  assert.equal(basename(root), mac ? 'Visual Studio Code.app' : 'Microsoft VS Code')
  assert.equal(cli, join(root, expected))
  assert.ok((await lstat(cli)).isFile(), 'Expected the standard VS Code CLI.')
  const data = mac ? join(dirname(root), 'code-portable-data') : join(root, 'data')
  const portable = await lstat(data).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  assert.ok(!portable, 'Portable VS Code can override isolation. Use the static check instead.')
  return cli
}

async function install(home, app, manifest) {
  const env = await isolatedProfile(home)
  const profile = join(home, 'profile')
  const extensions = join(home, 'extensions')
  const cli = await standardCli(app)
  await mkdir(join(profile, 'User'), { recursive: true })
  await mkdir(extensions)
  // Keep proxy-aware requests local. A managed offline environment is
  // necessary if the editor itself must be prevented from using a network.
  env.HTTP_PROXY = env.HTTPS_PROXY = 'http://127.0.0.1:9'
  await writeFile(
    join(profile, 'User', 'settings.json'),
    JSON.stringify({
      'telemetry.telemetryLevel': 'off',
      'update.mode': 'none',
      'extensions.autoCheckUpdates': false,
      'extensions.autoUpdate': false,
      'workbench.enableExperiments': false,
    }),
  )
  if (win) assert.doesNotMatch(home + cli, /["%\r\n]/, 'Use simple paths for the VS Code command script.')
  function run(action) {
    const args = ['--user-data-dir', profile, '--extensions-dir', extensions, ...action]
    // Only fixed command-line options and absolute, quoted local paths.
    // Disable cmd startup scripts and delayed variable expansion.
    const command = win ? join(env.SystemRoot, 'System32', 'cmd.exe') : cli
    const params = win
      ? ['/d', '/v:off', '/s', '/c', '"' + [cli, ...args].map((s) => '"' + s + '"').join(' ') + '"']
      : args
    const result = spawnSync(command, params, {
      env,
      cwd: home,
      timeout: 30000,
      windowsHide: true,
      windowsVerbatimArguments: win,
      encoding: 'utf8',
    })
    if (result.error || result.status !== 0)
      throw Error('VS Code could not complete the local check. Review CLI compatibility and policy.')
    return result.stdout.trim()
  }
  const list = () => run(['--list-extensions', '--show-versions'])
  assert.ok(!list(), 'Expected an empty extension profile. Stopping before installation.')
  assert.ok((await lstat(join(profile, 'logs'))).isDirectory(), 'Cannot verify the temporary user data.')
  assert.ok(
    (await lstat(join(extensions, 'extensions.json'))).isFile(),
    'Cannot verify the isolated profile.',
  )
  run(['--install-extension', join(home, 'garden.vsix')])
  const id = manifest.publisher + '.' + manifest.name
  assert.ok(list() === id + '@' + manifest.version, 'Unexpected installed extensions or version.')
  const installed = join(extensions, id + '-' + manifest.version)
  assert.ok((await lstat(installed)).isDirectory())
  const pkg = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'))
  delete pkg.__metadata
  assert.deepEqual(pkg, manifest)
  for (const file of ['extension.cjs', 'local.cjs']) {
    const original = await readFile(join(source, file))
    assert.ok(original.equals(await readFile(join(installed, file))), 'Installed launcher differs: ' + file)
  }
  console.log('Verified ' + id + '@' + manifest.version + ' and installed command files.')
}

async function main(args) {
  if (!win && process.platform !== 'darwin') throw Error('Use Windows or macOS with the built-in ZIP reader.')
  if (args.length && (args.length !== 2 || args[0] !== '--cli'))
    throw Error('Usage: node scripts/check-vsix.mjs [--cli "/path/to/code"]')
  const manifest = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'))
  assert.equal(manifest.name, 'garden-office')
  assert.match(manifest.publisher, /^[a-z0-9-]+$/)
  assert.equal(manifest.extensionDependencies, undefined)
  assert.equal(manifest.extensionPack, undefined)
  assert.equal(manifest.main, './extension.cjs')
  assert.deepEqual(
    manifest.contributes.commands.map((c) => c.command),
    ['gardenOffice.openProject'],
  )
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/)
  const local = join(source, 'garden-office-' + manifest.version + '.vsix')
  const stat = await lstat(local)
  assert.ok(stat.isFile() && stat.size < 1024 * 1024, 'Expected a small, locally built VSIX.')
  const home = await realpath(await mkdtemp(join(tmpdir(), 'garden vsix ')))
  try {
    const archive = join(home, 'garden.vsix')
    await copyFile(local, archive)
    const names = [
      'extension.vsixmanifest',
      '[Content_Types].xml',
      ...Object.keys(files).map((file) => 'extension/' + file),
    ]
    const tar = checkArchiveFiles(
      archive,
      names.map((name) => [name, '-']),
    )
    for (const [file, original] of Object.entries(files)) {
      const bytes = execFileSync(tar, ['-xOf', archive, 'extension/' + file], { windowsHide: true })
      assert.ok(
        bytes.equals(await readFile(join(source, original))),
        'Rebuild the VSIX. File differs: ' + file,
      )
    }
    console.log('Verified launcher payload and gardenOffice.openProject manifest.')
    console.log(
      'VSIX SHA-256',
      createHash('sha256')
        .update(await readFile(archive))
        .digest('hex'),
    )
    if (args.length) await install(home, args[1], manifest)
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 5 })
  }
  if (args.length) console.log('Removed the disposable VS Code profile.')
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
