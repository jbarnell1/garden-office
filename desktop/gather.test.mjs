import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { workspaceFolders } from '../lib/workspace-folders.mjs'
import { linkFolders, parseWorkspaceJson, workspaceFile } from './gather.mjs'

async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-gather-'))
  t.after(() => rm(base, { recursive: true, force: true, maxRetries: 3 }))
  const [main, web, api] = ['Orchard', 'web', 'api'].map((name) => join(base, name))
  for (const dir of [main, web, api]) await mkdir(dir)
  const links = workspaceFolders({ root: main, project: digest(main), home: join(base, 'private') })
  const file = join(base, 'garden.code-workspace')
  return { base, main, web, api, links, file }
}

test('workspace JSON accepts comments and trailing commas without touching strings', () => {
  assert.deepEqual(
    parseWorkspaceJson('{ // note\n "a": "x, ] // kept \\" /* too */", /* gone */ "b": [1, 2, ], }'),
    { a: 'x, ] // kept " /* too */', b: [1, 2] },
  )
  for (const text of ['{"a":1,,}', '[1 2]', '{"a": /* open', '{,}', '']) assert.throws(() => parseWorkspaceJson(text))
})

test('a workspace file supplies local folders only, relative to its own location', async (t) => {
  const { file, web, api, base } = await fixture(t)
  await writeFile(
    file,
    '\uFEFF' +
      JSON.stringify({
        folders: [
          { path: 'web' },
          { path: './web/' },
          { name: 'Service', path: api },
          { uri: 'vscode-remote://ssh-remote+box/srv/app' },
          { path: '//server/share' },
          { path: '\\\\server\\share' },
          { path: 'bad\u202e' },
          { path: 7 },
          null,
        ],
        settings: { 'terminal.integrated.env.windows': { TOKEN: 'not read' } },
      }),
  )
  const result = await workspaceFile(file)
  assert.deepEqual(result, { paths: [web, api], skipped: 6 })
  await writeFile(file, '{"settings":{}}')
  await assert.rejects(workspaceFile(file))
  await writeFile(file, ' '.repeat(256 * 1024 + 1))
  await assert.rejects(workspaceFile(file))
  await assert.rejects(workspaceFile(base))
  await assert.rejects(workspaceFile('garden.code-workspace'))
})

test('selected folders are remembered together, and missing or repeated ones change nothing', async (t) => {
  const { main, web, api, base, links } = await fixture(t)
  const add = (paths, current = () => true) => linkFolders({ paths, main, connect: links.connect, current })
  assert.deepEqual(await add([main, web, join(base, 'gone'), api]), { status: 'ok', added: 2, failed: 1 })
  const rows = await links.catalog()
  assert.deepEqual(rows.map((row) => row.path).sort(), [api, web].sort())
  assert.ok(rows.every((row) => row.remembered))
  await add([web])
  assert.equal((await links.catalog()).length, 2)
  assert.equal((await add([web, api], () => false)).status, 'changed')
  const full = async () => ({ status: 'full' })
  assert.deepEqual(await linkFolders({ paths: [web], main, connect: full, current: () => true }), {
    status: 'full',
    added: 0,
    failed: 0,
  })
})
