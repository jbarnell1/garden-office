import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { desktopVerifier, electronVersion, manifest, stageDesktop } from '../scripts/desktop-payload.mjs'

test('native packaging checksums and source launches pin the same Electron runtime', async () => {
  const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))
  const tools = await read('./packaging/package.json')
  const lock = await read('./packaging/package-lock.json')
  const runtime = await read('./package-lock.json')
  assert.equal(tools.devDependencies.electron, electronVersion)
  const binary = lock.packages['node_modules/electron']
  assert.equal(binary.version, electronVersion)
  assert.equal(binary.integrity, runtime.packages['node_modules/electron'].integrity)
})

test('the native app stages only runtime code, works with spaces and rejects extra or modified files', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'garden test '))
  t.after(() => rm(temp, { recursive: true, force: true, maxRetries: 3 }))
  const stage = join(temp, 'Garden Office.app', 'Contents', 'Resources', 'app')
  const verify = await desktopVerifier()
  const info = await stageDesktop(stage)
  assert.deepEqual(info, manifest)
  assert.equal(info.main, 'desktop/main.mjs')
  assert.equal(info.type, 'module')
  assert.deepEqual((await readdir(stage)).sort(), [
    'LICENSE',
    'desktop',
    'docs',
    'lib',
    'observer',
    'package.json',
    'public',
    'server.mjs',
  ])
  const desktop = await readdir(join(stage, 'desktop'))
  for (const file of ['node_modules', 'packaging', 'ensure.mjs', 'check.mjs', 'icons.mjs', 'policy.test.mjs'])
    assert.ok(!desktop.includes(file))
  for (const file of [
    'main.mjs',
    'campus.mjs',
    'claude.mjs',
    'startup.mjs',
    'preload.cjs',
    'title.css',
    'finder.mjs',
    'sprout.mjs',
  ])
    assert.ok(desktop.includes(file))
  await assert.rejects(stageDesktop(stage), /empty/)
  assert.ok((await verify(stage)) > 0)
  const preload = join(stage, 'desktop', 'preload.cjs')
  const original = await readFile(preload)
  await writeFile(preload, 'corrupted')
  await assert.rejects(verify(stage), /Changed in package/)
  await writeFile(preload, original)
  await writeFile(stage + '.asar', 'unexpected archive')
  await assert.rejects(verify(stage), /app\.asar/)
  await rm(stage + '.asar')
  await writeFile(join(stage, '.env'), 'private')
  await assert.rejects(verify(stage), /\.env/)
})
