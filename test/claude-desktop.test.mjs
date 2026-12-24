import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { claudeCampus } from '../desktop/claude.mjs'
import { identifyFolder } from '../desktop/projects.mjs'
import { startupChoices } from '../desktop/startup.mjs'
import { folderStamp, listClaude, readClaude } from '../lib/claude.mjs'
import { projectOptions } from '../lib/launch.mjs'
import { analyzeRepo, recommend } from '../lib/staffing.mjs'
import { digest, isOpaque } from '../observer/events.mjs'
import { claudeWatch, withClaude } from '../public/claude.js'
import { roster } from '../public/roster.js'
import { returnStory } from '../public/return-story.js'
import { attentionRoutes } from '../public/companion.js'

const id = '2c77fa6d-20ee-4e12-9940-19250a945eca'
const busy = { sessionId: id, kind: 'interactive', status: 'busy', name: 'Private project' }
const waiting = { ...busy, status: 'waiting', waitingFor: 'permission prompt' }
const current = () => true
const linked = digest('linked')

async function fixture(t) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'garden watch ')))
  t.after(() => rm(home, { recursive: true, force: true }))
  const parent = join(home, 'Notebook')
  const child = join(parent, 'Orchard')
  await mkdir(child, { recursive: true })
  const active = {
    folder: await identifyFolder(parent),
    loadedCheckouts: () => [
      { id: digest('root'), path: parent },
      { id: linked, path: child },
    ],
  }
  return { home, parent, child, active, store: startupChoices(home) }
}

test('the two list commands cannot change permissions, pass a prompt, or start a shell', async (t) => {
  const { parent } = await fixture(t)
  const seen = []
  const exec = async (file, args, options) => {
    assert.equal(file, 'claude')
    assert.ok(!options.shell && options.windowsHide && options.timeout)
    seen.push(args)
    return { stdout: '[]' }
  }
  await listClaude(undefined, exec)
  await listClaude(parent, exec)
  await assert.rejects(listClaude('relative', exec))
  assert.deepEqual(seen, [
    ['agents', '--json'],
    ['agents', '--json', '--cwd', parent],
  ])
})

test('Claude campus separates parent and nested sessions without exposing paths or names', async (t) => {
  const { home, parent, child } = await fixture(t)
  const rows = [
    { ...busy, cwd: parent },
    { ...busy, cwd: parent },
    { ...waiting, cwd: child },
    { ...busy, cwd: join(home, 'Not visited', 'Orchard'), status: 'idle' },
    { ...busy, cwd: join(home, 'helper'), kind: 'subagent' },
    { ...busy, cwd: 'invalid' },
    { ...busy, cwd: '//server/remote' },
  ]
  let now = 100
  const queries = []
  const map = claudeCampus(
    async (path) => {
      queries.push(path)
      return rows
    },
    () => now,
  )
  const offices = await map.scan(current)
  assert.deepEqual(queries, [undefined])
  assert.equal(offices.length, 3)
  const [first, second, third] = offices
  assert.equal(first.name, 'Orchard')
  assert.ok(first.duplicate && third.duplicate && first.number !== third.number)
  assert.equal(first.counts.waiting, 1)
  assert.equal(second.counts.working, 1)
  assert.equal(second.count, 1)
  assert.equal(third.counts.working, 0)
  for (const text of [home, 'Private project', id, 'permission prompt', 'Not visited'])
    assert.ok(!JSON.stringify(offices).includes(text))
  const accept = (path) => path === child
  assert.equal(await map.visit(child, accept, current), undefined)
  assert.equal(await map.visit(first.key, () => false, current), undefined)
  assert.deepEqual(queries, [undefined])
  assert.equal((await map.visit(first.key, accept, current)).root, child)
  assert.deepEqual(queries, [undefined, child])
  rows.splice(2, 1)
  assert.equal(await map.visit(first.key, accept, current), undefined)
  now += 60000
  assert.equal(await map.visit(second.key, current, current), undefined)
  assert.deepEqual(queries, [undefined, child, child])
  assert.equal(await map.scan(() => false), undefined)
  assert.equal(await map.visit(second.key, current, current), undefined)
})

test('neither an old campus nor a cancelled visit can switch projects', async (t) => {
  const { parent } = await fixture(t)
  const map = claudeCampus(async () => [{ ...waiting, cwd: parent }])
  const [old] = await map.scan(current)
  const [place] = await map.scan(current)
  assert.equal(await map.visit(old.key, () => assert.fail('expired'), current), undefined)
  assert.equal(
    await map.visit(
      place.key,
      () => {
        map.clear()
        return true
      },
      current,
    ),
    undefined,
  )
})

test('Watch and planner work in a plain directory, names are opt-in and never enter history', async (t) => {
  const { parent, child } = await fixture(t)
  const connections = { sources: () => [{ path: parent }] }
  const query = () => [
    { ...busy, cwd: parent, name: '  Orchard\u202e\n  review   ' + 'a'.repeat(50) },
    { ...waiting, cwd: child },
  ]
  const read = (body) => readClaude(connections, body, query)
  for (const bad of [{ names: 'true' }, { match: id }, { cwd: child }])
    await assert.rejects(read({ tree: null, ...bad }), RangeError)
  const basic = await read({ tree: null })
  assert.equal(basic.rows.length, 1)
  assert.equal(basic.rows[0].name, undefined)
  const named = await read({ tree: null, names: true })
  assert.match(named.rows[0].name, /^Orchard review a+$/)
  assert.equal(named.rows[0].name.length, 32)
  const at = Date.now()
  assert.doesNotMatch(JSON.stringify(withClaude([], { ...named, tree: null, at }, [], at)), /Orchard/)
  const plan = await analyzeRepo(parent)
  assert.equal(recommend(plan).count, 1)
  assert.equal(recommend(plan, 4).roles.length, 4)
  const match = await folderStamp(parent)
  await rename(parent, parent + '.old')
  await mkdir(parent)
  assert.deepEqual(await readClaude(connections, { tree: null, match }, () => assert.fail('wrong folder')), {
    status: 'changed',
  })
})

test('the last project returns by default, never overrides --project or follows a replacement', async (t) => {
  const { home, active, parent, child, store } = await fixture(t)
  const saved = () => readFile(join(home, 'garden-startup.json'), 'utf8')
  assert.equal(store.reopening(), true)
  assert.equal(await store.resolveLast({}), undefined)
  // Turning it off clears the path, and later visits stay unrecorded.
  await store.visited(active.folder)
  assert.match(await saved(), /Notebook/)
  await store.reopen(false, active.folder)
  assert.equal(store.reopening(), false)
  assert.doesNotMatch(await saved(), /Notebook/)
  await store.visited(active.folder)
  assert.doesNotMatch(await saved(), /Notebook/)
  assert.equal(await startupChoices(home).resolveLast({}), undefined)
  await store.reopen(true, active.folder)
  assert.equal(store.reopening(), true)
  assert.deepEqual(await startupChoices(home).resolveLast({}), active.folder)
  const launch = projectOptions(['Garden Office', '--project', child])
  assert.equal(launch.projectPath, child)
  assert.equal(await store.resolveLast(launch), undefined)
  await rename(parent, parent + '.old')
  await mkdir(parent)
  assert.equal(await store.resolveLast({}), undefined)
  await store.reopen(false)
  assert.equal(store.reopening(), false)
  assert.doesNotMatch(await saved(), /Notebook/)
  // An unreadable file is not permission to start recording again.
  await writeFile(join(home, 'garden-startup.json'), '{')
  assert.equal(store.reopening(), false)
})

test('only an authorized linked watch resumes, after verifying the same folder and checkout', async (t) => {
  const { home, active, child, store } = await fixture(t)
  const choice = { tree: linked, names: true }
  assert.equal(await store.watch(active), undefined)
  for (const bad of [
    undefined,
    { ...choice, folder: child },
    { ...choice, tree: child },
    { ...choice, names: 1 },
    { ...choice, tree: digest('unknown') },
  ])
    assert.equal(await store.remember(active, bad, current), false)
  assert.equal(await store.remember(active, choice, () => false), false)
  assert.equal(await store.watch(active), undefined)
  const { match } = await store.remember(active, choice, current)
  assert.ok(isOpaque(match))
  assert.deepEqual(await startupChoices(home).watch(active), { ...choice, match })
  assert.equal(await store.watch({ folder: await identifyFolder(child) }), undefined)
  assert.deepEqual(await store.watch({ ...active, loadedCheckouts: () => [] }), { unavailable: true })
  const data = await readFile(join(home, 'garden-startup.json'), 'utf8')
  assert.doesNotMatch(data, /Orchard|Notebook|Private project|2c77fa6d/)
  await rename(child, child + '.old')
  await mkdir(child)
  assert.deepEqual(await store.watch(active), { unavailable: true })
  await store.remember(active, null, current)
  assert.equal(await store.watch(active), undefined)
})

test('remembered watch resumes after reload and re-entry, survives linked list changes, and feeds attention', async (t) => {
  const { active, store, parent } = await fixture(t)
  const pulses = []
  const desktop = {
    claudeChoice: () => store.watch(active),
    rememberClaude: (choice) => store.remember(active, choice, current),
    watchingClaude: async (on) => pulses.push(on),
  }
  let at = Date.now()
  const calls = []
  const tree = digest('root')
  const session = digest('test-session')
  const query = async (id, names, match) => {
    calls.push([id, names, match])
    return {
      status: 'ok',
      rows: [
        {
          session,
          type: calls.length > 2 ? 'waiting' : 'working',
          kind: 'interactive',
          ...(names && { name: 'Private title' }),
        },
      ],
    }
  }
  const make = () =>
    claudeWatch(
      () => {},
      query,
      () => at,
      desktop,
    )
  const visit = make()
  await visit.tick([])
  assert.equal(calls.length, 0)
  visit.toggle(null)
  await Promise.resolve()
  visit.showNames(true)
  await visit.remember(true)
  visit.stop()
  const next = make()
  await next.tick([])
  const match = await folderStamp(parent)
  assert.deepEqual(calls.at(-1), [null, true, match])
  const events = withClaude([], next.state.snapshot, [], at)
  const people = roster(events, {}, at)
  const name = people[0].name
  next.label(people)
  assert.equal(people[0].claudeName, 'Private title')
  assert.equal(people[0].name, name)
  const story = returnStory({ events: [], sessions: people, notes: [], now: at })
  assert.deepEqual(attentionRoutes({ local: true, project: { explicit: true }, story }), [
    { id: session, personId: session },
  ])
  next.scopeChanged([{ id: tree, current: true }, { id: linked }])
  await next.tick([])
  assert.deepEqual(calls.at(-1), [tree, true, match])
  next.stop()
  await next.tick([])
  assert.deepEqual(calls.at(-1), [null, true, match])
  next.toggle(null)
  await new Promise((done) => setImmediate(done))
  assert.equal(await store.watch(active), undefined)
  assert.deepEqual(pulses, [true, false, true, false, true, false])
})

test('a background check respects the interval, then stays silent after leaving Local sessions', async (t) => {
  const before = { window: globalThis.window, document: globalThis.document }
  const win = new EventTarget()
  globalThis.window = win
  globalThis.document = { hidden: true }
  t.after(() => {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })
  let at = 0,
    calls = 0
  const desktop = { claudeChoice: async () => ({ tree: null, once: true }) }
  const check = () => win.dispatchEvent(new Event('garden-claude-check'))
  const watch = claudeWatch(
    () => {},
    async () => {
      calls++
      return { status: 'ok', rows: [] }
    },
    () => at,
    desktop,
  )
  await watch.tick([])
  check()
  assert.equal(calls, 1)
  at = 20000
  check()
  check()
  assert.equal(calls, 2)
  watch.stop()
  await Promise.resolve()
  at += 20000
  check()
  assert.equal(calls, 2)
  assert.equal(watch.state.snapshot, undefined)
})

test('a delayed restore or busy previous checkout cannot override a new watch', async () => {
  let finish
  const desktop = { claudeChoice: () => new Promise((resolve) => (finish = resolve)) }
  let calls = 0
  const watch = claudeWatch(
    () => {},
    async () => {
      if (++calls === 1) return { status: 'busy' }
      return { status: 'ok', rows: [] }
    },
    Date.now,
    desktop,
  )
  const pending = watch.tick([])
  watch.toggle(linked)
  finish({ tree: null, names: true })
  await pending
  assert.equal(watch.state.target, linked)
  assert.equal(watch.state.names, false)
  await watch.tick([])
  assert.equal(watch.state.snapshot.tree, linked)
  assert.equal(calls, 2)
})
