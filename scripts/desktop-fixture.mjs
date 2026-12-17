// Spawned only by verifyDesktop, in a temporary directory. This exercises
// the packaged module graph from outside the app, as an installed hook does.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { access, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const app = process.argv[2]
if (!app || process.env.GARDEN_OFFICE_HOME !== resolve('settings')) throw Error('Expected an isolated check')
for (const file of [
  'desktop/main.mjs',
  'desktop/preload.cjs',
  'desktop/assets/SproutTemplate@2x.png',
  'desktop/title.css',
  'docs/DMSANS-LICENSE.txt',
  'docs/FRAUNCES-LICENSE.txt',
  'docs/LUCIDE-LICENSE.txt',
  'docs/THREE-LICENSE.txt',
  'docs/MARKED-LICENSE.txt',
])
  await access(join(app, file))
const { startServer } = await import(pathToFileURL(join(app, 'server.mjs')))
const projectPath = resolve('Example Studio')
await mkdir(projectPath)
const viewer = await startServer({ projectPath, native: true })
try {
  async function get(path) {
    const result = await fetch(viewer.url + path)
    assert.ok(result.ok, 'Missing packaged resource: ' + path)
    return result
  }
  for (const path of [
    '',
    'index.html',
    'studio.js',
    'three.js',
    'marked.js',
    'assets/dm.woff2',
    'assets/office-studio.webp',
    'mark.svg',
    'socal.webp',
  ]) {
    await (await get(path)).arrayBuffer()
  }
  const config = await (await get('api/hooks?host=claude')).json()
  const { command, args } = config.hooks.SessionStart[0].hooks[0]
  const { stableNode } = await import(pathToFileURL(join(app, 'observer', 'node-path.mjs')).href)
  assert.equal(command, stableNode(process.execPath))
  assert.equal(args[0], join(app, 'observer', 'capture.mjs'))
  execFileSync(command, args, {
    env: { ...process.env, CLAUDE_CODE_SESSION_ID: 'synthetic-test' },
    input: JSON.stringify({
      cwd: projectPath,
      hook_event_name: 'SessionStart',
      session_id: 'synthetic-test',
      prompt: 'must stay private',
    }),
    windowsHide: true,
    timeout: 5000,
  })
  const { events } = await (await get('api/activity')).json()
  assert.equal(events.length, 1)
  assert.equal(events[0].type, 'start')
  assert.doesNotMatch(JSON.stringify(events), /synthetic-test|must stay private/)
} finally {
  await viewer.close()
}
