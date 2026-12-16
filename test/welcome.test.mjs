import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServer } from '../server.mjs'

test('a packaged welcome folder is never mistaken for an explicitly selected project', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'garden-welcome-'))
  t.after(() => rm(dir, { force: true, recursive: true }))
  const exampleRoot = join(dir, 'Welcome')
  const projectPath = join(dir, 'Canopy')
  await mkdir(exampleRoot)
  await mkdir(projectPath)
  await assert.rejects(startServer({ exampleRoot, codex: {} }), /explicit local project/)
  for (const explicit of [false, true]) {
    const app = await startServer({ exampleRoot, native: true, ...(explicit && { projectPath }) })
    try {
      const info = await (await fetch(app.url + 'api/project')).json()
      assert.equal(info.name, explicit ? 'Canopy' : 'Welcome')
      assert.equal(info.explicit, explicit)
      assert.equal(info.codex, undefined)
      assert.equal(JSON.stringify(info).includes('garden-welcome-'), false)
      assert.equal((await fetch(app.url + 'studio.html')).status, 200)
    } finally {
      await app.close()
    }
  }
})
