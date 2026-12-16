import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { manifest, stageDesktop, verifyDesktop } from '../scripts/desktop-payload.mjs'

test('the native app stages only runtime code, works with spaces and rejects extra or modified files', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'garden test '))
  t.after(() => rm(temp, { recursive: true, force: true, maxRetries: 3 }))
  const stage = join(temp, 'Garden Office.app', 'Contents', 'Resources', 'app')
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
  for (const file of ['main.mjs', 'campus.mjs', 'preload.cjs', 'title.css', 'finder.mjs', 'sprout.mjs'])
    assert.ok(desktop.includes(file))
  await assert.rejects(stageDesktop(stage), /empty/)
  assert.ok((await verifyDesktop(stage)) > 0)
  const preload = join(stage, 'desktop', 'preload.cjs')
  const original = await readFile(preload)
  await writeFile(preload, 'corrupted')
  await assert.rejects(verifyDesktop(stage), /Changed in package/)
  await writeFile(preload, original)
  await writeFile(join(stage, '.env'), 'private')
  await assert.rejects(verifyDesktop(stage), /\.env/)
})
