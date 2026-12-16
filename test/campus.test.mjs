import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, rename, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { identifyFolder, projectShelf } from '../desktop/projects.mjs'
import { readOfficeCounts } from '../desktop/campus.mjs'
import { recordHook } from '../observer/index.mjs'
import { projectKey } from '../observer/project.mjs'
import { campusPlan, demoCampus, activityLabel, describeOffice } from '../public/campus.js'
import { readPostcard } from '../public/postcards.js'
async function pair(t) {
  const home = await mkdtemp(join(tmpdir(), 'campus-'))
  const shelf = projectShelf()
  const prior = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(home, 'events-home')
  t.after(async () => {
    if (prior === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = prior
    await rm(home, { recursive: true, force: true })
  })
  const folders = []
  for (const name of ['Lighthouse', 'Cedar']) {
    const path = join(home, name)
    await mkdir(path)
    folders.push(await identifyFolder(path))
  }
  shelf.visit(folders[0])
  return { shelf, folders }
}
test('a campus carries only an approved design and an ephemeral project key', async (t) => {
  const { shelf, folders } = await pair(t)
  assert.equal(shelf.design({ region: 'secret', floors: 12 }), false)
  assert.equal(shelf.design({ region: 'atlantic', floors: 51 }), false)
  assert.equal(shelf.design({ region: 'atlantic', floors: 2, extra: 'private-text' }), true)
  shelf.visit(folders[1])
  assert.equal(shelf.campus()[0].region, undefined)
  assert.equal(describeOffice(shelf.campus()[1]), 'New England · 2 floors')
  assert.doesNotMatch(JSON.stringify(shelf.campus()), /private-text|campus-/)
  assert.equal(shelf.list()[1].region, undefined)
})
test('a one-off check emits counts without session data, return links or log pruning', async (t) => {
  const { shelf, folders } = await pair(t)
  const cwd = folders[0].root
  const project = await projectKey(cwd)
  const input = {
    cwd,
    session_id: 'secret-session',
    hook_event_name: 'PermissionRequest',
    prompt: 'private-text',
  }
  await recordHook(project, 'claude', input)
  await recordHook(project, 'codex', { ...input, hook_event_name: 'PreToolUse', tool_name: 'Read' })
  const expired = join(process.env.GARDEN_OFFICE_HOME, 'events', project, '1000000000000-00000.jsonl')
  await writeFile(expired, 'old')
  shelf.visit(folders[1])
  const [row] = await shelf.glance(readOfficeCounts)
  assert.equal(row.key, shelf.list()[1].key)
  const { at, ...counts } = row.counts
  assert.deepEqual(counts, { waiting: 1, working: 1 })
  assert.equal(activityLabel(row.counts, at), '1 waiting')
  assert.equal(activityLabel(row.counts, at + 60001), undefined)
  assert.equal(await readFile(expired, 'utf8'), 'old')
})
test('a check that outlives a shortcut or directory identity cannot report counts', async (t) => {
  const { shelf, folders } = await pair(t)
  shelf.visit(folders[1])
  const [row] = await shelf.glance(async (path) => {
    await rename(path, path + '-old')
    await mkdir(path)
    return { working: 1 }
  })
  assert.equal(row.counts, undefined)
  shelf.visit(await identifyFolder(folders[0].root))
  assert.deepEqual(
    await shelf.glance(async () => {
      shelf.forget(shelf.list()[1].key)
      return { working: 2 }
    }),
    [],
  )
})
test('responsive islands form one connected campus with separation around every building', () => {
  for (let n = 1; n <= 6; n++)
    for (const aspect of [0.4, 0.75, 1, 1.4, 2.4]) {
      const { sites, links } = campusPlan(n, aspect)
      assert.equal(sites.length, n)
      const seen = new Set([0])
      for (const [a, b] of links) {
        assert.ok(seen.has(a))
        seen.add(b)
      }
      assert.equal(seen.size, n)
      for (const a of sites)
        for (const b of sites) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 25)
    }
  const demo = demoCampus('#morning')
  assert.equal(demo[0].active, true)
  for (const office of demo.slice(1)) assert.equal(readPostcard(office.key).light.region, office.region)
  assert.throws(() => campusPlan(7, 1))
})
