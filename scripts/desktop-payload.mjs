import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isolatedProfile } from './desktop-profile.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const json = async (path) => JSON.parse(await readFile(path, 'utf8'))
const pkg = await json(join(root, 'package.json'))
export const electronVersion = (await json(join(root, 'desktop/package.json'))).dependencies.electron
export const desktopId = 'com.github.jbarnell1.garden-office'
export const manifest = {
  name: pkg.name,
  productName: 'Garden Office',
  version: pkg.version,
  type: 'module',
  main: 'desktop/main.mjs',
  license: pkg.license,
}

// The host's Node executable must be able to read observer/capture.mjs and
// its imports without Electron's virtual filesystem. Stage a plain app tree
// from runtime folders only. Never hand the development checkout to Packager.
const runtime = {
  desktop:
    /^(?:attention|campus|claude|codex-login|companion|finder|gather|intake|intake-inventory|intake-advice|main|offices|placement|policy|private-file|projects|reader|sprout|sign-in|startup|terminal-native|terminals|visits|sites|workspace|workspace-policy)\.mjs$|^(?:preload\.cjs|title\.css)$/,
  'desktop/assets': /^(?:Sprout(?:Template)?|Attention)(?:@2x)?\.png$/,
  docs: /^[A-Z0-9]+-LICENSE\.txt$/,
  lib: /^[a-z][a-z0-9-]*\.mjs$/,
  observer: /^[a-z][a-z0-9-]*\.mjs$|^window\.ps1$/,
  public: /^[\w-]+\.(?:js|css|html|webp|png|svg)$/,
  'public/assets': /^[\w-]+\.(?:webp|woff2|png)$/,
}

// Stage only the locked packages' runtime files for this ABI. Standalone
// source checks can still run in a checkout with no desktop installation.
const vendorPrefix = 'desktop/vendor/'
function terminalRuntime() {
  const target = 'node-pty/prebuilds/' + process.platform + '-' + process.arch + '/'
  const platform = process.platform === 'win32'
    ? ['conpty.node','conpty_console_list.node','conpty/conpty.dll','conpty/OpenConsole.exe']
    : ['pty.node','spawn-helper']
  return [
    ...platform.map((file) => target + file),
    ...['index','terminal','utils','interfaces','types','eventEmitter2','windowsPtyAgent','windowsTerminal',
      'windowsConoutConnection','worker/conoutSocketWorker','shared/conout','unixTerminal','conpty_console_list_agent'].map((file) => 'node-pty/lib/' + file + '.js'),
    'node-pty/package.json','node-pty/LICENSE','@xterm/xterm/LICENSE','@xterm/addon-fit/LICENSE','@xterm/addon-search/LICENSE',
    '@xterm/xterm/lib/xterm.js','@xterm/xterm/css/xterm.css','@xterm/addon-fit/lib/addon-fit.js','@xterm/addon-search/lib/addon-search.js',
  ].map((file) => vendorPrefix+file)
}
const pathFor = (file,vendor) => file.startsWith(vendorPrefix) ? join(vendor,file.slice(vendorPrefix.length)) : join(root,file)
async function payloadFiles(vendor) {
  const files = ['LICENSE', 'server.mjs']
  if (vendor) files.push(...terminalRuntime())
  for (const [folder, accepts] of Object.entries(runtime)) {
    const dir = join(root, folder)
    if (!(await lstat(dir)).isDirectory()) throw Error('Expected a runtime directory: ' + folder)
    for (const file of await readdir(dir)) if (accepts.test(file)) files.push(folder + '/' + file)
  }
  for (const path of files) {
    if (!(await lstat(pathFor(path,vendor))).isFile()) throw Error('Expected a regular file: ' + path)
  }
  return files.sort()
}

export async function stageDesktop(destination,vendor) {
  await mkdir(destination, { recursive: true })
  assert.ok((await lstat(destination)).isDirectory(), 'Expected a fresh staging directory')
  assert.deepEqual(await readdir(destination), [], 'Staging directory must be empty')
  const files = await payloadFiles(vendor)
  for (const file of files) {
    const to = join(destination, file)
    await mkdir(dirname(to), { recursive: true })
    await copyFile(pathFor(file,vendor), to)
    if (file.endsWith('/spawn-helper')) await chmod(to,0o755)
  }
  await writeFile(join(destination, 'package.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' })
  return manifest
}

async function inventory(rootPath, prefix = '') {
  const files = []
  for (const entry of await readdir(join(rootPath, prefix), { withFileTypes: true })) {
    const relative = prefix + entry.name
    if (entry.isDirectory()) files.push(...(await inventory(rootPath, relative + '/')))
    else if (entry.isFile()) files.push(relative)
    else throw Error('Unexpected link in application payload: ' + relative)
  }
  return files
}

const digest = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')

// A build may take several minutes. Compare the final resources against
// the same source snapshot that passed staging, even when editing resumes.
export async function desktopVerifier(vendor) {
  const files = await payloadFiles(vendor)
  const hashes = new Map()
  for (const file of files) hashes.set(file, await digest(pathFor(file,vendor)))
  return (destination) => verifySnapshot(destination, files, hashes)
}

export async function verifyDesktop(destination, packaged = false) {
  const verify = await desktopVerifier(packaged ? join(root,'desktop/node_modules') : undefined)
  return verify(destination)
}

async function verifySnapshot(destination, files, hashes) {
  const archive = await lstat(destination + '.asar').catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  assert.equal(archive, undefined, 'Unexpected app.asar could override the verified application')
  assert.ok((await lstat(destination)).isDirectory(), 'Expected an unpacked app directory')
  const app = await realpath(destination)
  assert.deepEqual((await inventory(app)).sort(), [...files, 'package.json'].sort())
  assert.deepEqual(await json(join(app, 'package.json')), manifest)
  for (const file of files) {
    assert.equal(await digest(join(app, file)), hashes.get(file), 'Changed in package: ' + file)
  }
  // Invoke our own verifier only after matching each file against the source.
  // Isolate preferences, observer output and process state from the caller.
  const work = await realpath(await mkdtemp(join(tmpdir(), 'garden desktop check ')))
  try {
    const check = fileURLToPath(new URL('./desktop-fixture.mjs', import.meta.url))
    execFileSync(process.execPath, [check, app], {
      cwd: work,
      windowsHide: true,
      timeout: 30000,
      stdio: 'inherit',
      env: await isolatedProfile(work),
    })
  } finally {
    await rm(work, { recursive: true, force: true, maxRetries: 3 })
  }
  return files.length + 1
}
