import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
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
    /^(?:attention|campus|claude|codex-login|companion|finder|gather|main|offices|placement|policy|private-file|projects|reader|sprout|sign-in|startup|visits|sites|workspace|workspace-policy)\.mjs$|^(?:preload\.cjs|title\.css)$/,
  'desktop/assets': /^(?:Sprout(?:Template)?|Attention)(?:@2x)?\.png$/,
  docs: /^[A-Z0-9]+-LICENSE\.txt$/,
  lib: /^[a-z][a-z0-9-]*\.mjs$/,
  observer: /^[a-z][a-z0-9-]*\.mjs$|^window\.ps1$/,
  public: /^[\w-]+\.(?:js|css|html|webp|png|svg)$/,
  'public/assets': /^[\w-]+\.(?:webp|woff2|png)$/,
}

async function payloadFiles() {
  const files = ['LICENSE', 'server.mjs']
  for (const [folder, accepts] of Object.entries(runtime)) {
    const dir = join(root, folder)
    if (!(await lstat(dir)).isDirectory()) throw Error('Expected a runtime directory: ' + folder)
    for (const file of await readdir(dir)) if (accepts.test(file)) files.push(folder + '/' + file)
  }
  for (const path of files) {
    if (!(await lstat(join(root, path))).isFile()) throw Error('Expected a regular file: ' + path)
  }
  return files.sort()
}

export async function stageDesktop(destination) {
  await mkdir(destination, { recursive: true })
  assert.ok((await lstat(destination)).isDirectory(), 'Expected a fresh staging directory')
  assert.deepEqual(await readdir(destination), [], 'Staging directory must be empty')
  const files = await payloadFiles()
  for (const file of files) {
    const to = join(destination, file)
    await mkdir(dirname(to), { recursive: true })
    await copyFile(join(root, file), to)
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
export async function desktopVerifier() {
  const files = await payloadFiles()
  const hashes = new Map()
  for (const file of files) hashes.set(file, await digest(join(root, file)))
  return (destination) => verifySnapshot(destination, files, hashes)
}

export async function verifyDesktop(destination) {
  const verify = await desktopVerifier()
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
