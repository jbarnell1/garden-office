import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { identifyFolder, projectShelf } from '../desktop/projects.mjs'
import { officeRegister } from '../desktop/offices.mjs'
import { folderRound, withFolders } from '../lib/folder-round.mjs'
import { conversationHistory } from '../lib/conversation-history.mjs'
import { workspaceFolders } from '../lib/workspace-folders.mjs'
import { readActivity } from '../lib/activity.mjs'
import { worktrees } from '../lib/worktrees.mjs'
import { projectCards } from '../public/projects.js'
import { byFolder, gitLine, officeRound, quietFolders, roundMarkup } from '../public/folder-round.js'
import { officeLimits, officeName } from '../public/contracts-office.js'

async function place(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-offices-'))
  t.after(() => rm(base, { recursive: true, force: true, maxRetries: 3 }))
  const app = join(base, 'app')
  await mkdir(app)
  return {
    base,
    app,
    file: join(app, 'garden-offices.json'),
    async folder(name) {
      const path = join(base, name)
      await mkdir(path, { recursive: true })
      return identifyFolder(path)
    },
  }
}

test('an office name is a plain, short label', () => {
  assert.equal(officeName('  Spring   launch '), 'Spring launch')
  assert.equal(officeName('Zoë’s café 🌱'), 'Zoë’s café 🌱')
  for (const bad of ['', '  ', 'a'.repeat(officeLimits.name + 1), 'left\u202eright', 'a\u0000b', '\ud800', null, {}])
    assert.equal(officeName(bad), '', JSON.stringify(bad))
})

test('a named office is on the shelf after a restart and never shows its path', async (t) => {
  const { app, folder, file } = await place(t)
  const orchard = await folder('private/Orchard')
  const spruce = await folder('Spruce')
  const first = projectShelf(officeRegister(app))
  first.visit(orchard)
  first.design({ region: 'kyoto', floors: 2 })
  assert.equal(await first.name('Spring launch'), 'ok')
  assert.deepEqual(
    first.list().map(({ name, folder, named }) => [name, folder, named]),
    [['Spring launch', 'Orchard', true]],
  )
  first.visit(spruce)

  const shelf = projectShelf(officeRegister(app))
  const [row] = shelf.list()
  assert.equal(shelf.list().length, 1, 'an unnamed visit is not kept')
  assert.equal(row.active, false)
  assert.doesNotMatch(JSON.stringify([shelf.list(), shelf.campus()]), /private|root|match|device/)
  assert.equal(shelf.campus()[0].region, 'kyoto')
  assert.deepEqual(await shelf.search('spring', () => false), [{ key: row.key, match: 'project' }])
  assert.match(projectCards([row]), /Spring launch[\s\S]*Orchard[\s\S]*data-named/)
  assert.deepEqual(await shelf.reopen(row.key), orchard)
  shelf.visit(orchard)
  assert.equal(shelf.list()[0].key, row.key, 'opening it does not change its address')
  assert.equal(shelf.list().length, 1)
  assert.doesNotMatch(await readFile(file, 'utf8'), /Spruce/)
})

test('names stay unique, clearing one stops keeping it and forgetting leaves files alone', async (t) => {
  const { app, folder, file } = await place(t)
  const [a, b] = [await folder('one/Same'), await folder('two/Same')]
  const shelf = projectShelf(officeRegister(app))
  shelf.visit(a)
  assert.equal(await shelf.name('Launch'), 'ok')
  shelf.visit(b)
  assert.equal(await shelf.name('launch'), 'taken')
  assert.equal(await shelf.name('bad\u202ename'), 'invalid')
  assert.equal(shelf.list().some((row) => row.duplicate), false, 'a name already tells them apart')
  assert.equal(await shelf.name('Garden'), 'ok')
  assert.equal(await shelf.name(''), 'ok')
  assert.doesNotMatch(await readFile(file, 'utf8'), /Garden/)
  const kept = shelf.list().find((row) => row.named)
  assert.equal(shelf.forget(kept.key), true)
  assert.doesNotMatch(await readFile(file, 'utf8'), /Launch/)
  assert.deepEqual(await identifyFolder(a.root), a)
  const register = officeRegister(app)
  for (let i = 0; i < officeLimits.saved; i++) assert.equal(await register.name(await folder('n' + i), 'Office ' + i), 'ok')
  assert.equal(await register.name(await folder('extra'), 'Extra'), 'full')
})

test('a replaced folder never opens under the name it once had', async (t) => {
  const { app, folder } = await place(t)
  const orchard = await folder('Orchard')
  const before = projectShelf(officeRegister(app))
  before.visit(orchard)
  await before.name('Launch')
  await rename(orchard.root, orchard.root + '-moved')
  const gone = projectShelf(officeRegister(app))
  await assert.rejects(gone.reopen(gone.list()[0].key), { office: 'Launch' })
  await mkdir(orchard.root)
  await assert.rejects(gone.reopen(gone.list()[0].key), { office: 'Launch' })
  assert.deepEqual(await gone.search('someone', () => true), [])
})

test('a damaged list hides nothing visited today and is never overwritten', async (t) => {
  const { app, folder, file } = await place(t)
  await writeFile(file, '{"offices":[{"root":"relative","name":"x"}]}')
  const shelf = projectShelf(officeRegister(app))
  shelf.visit(await folder('Orchard'))
  assert.equal(shelf.list().length, 1)
  await assert.rejects(shelf.name('Launch'))
  assert.match(await readFile(file, 'utf8'), /relative/)
})

test('a named office knows when it was left, once, for the same checkouts', async (t) => {
  const { app, folder } = await place(t)
  const orchard = await folder('Orchard')
  const ids = [digest('main')]
  const evening = Date.now() - 13 * 3600000
  const day = projectShelf(officeRegister(app))
  day.visit(orchard)
  await day.name('Launch')
  day.view(ids)
  day.leaving(evening)
  const morning = projectShelf(officeRegister(app))
  morning.visit(orchard)
  assert.equal(morning.view(ids), evening)
  assert.equal(morning.view(ids), undefined)
  const other = projectShelf(officeRegister(app))
  other.visit(orchard)
  assert.equal(other.view([digest('another')]), undefined)
})

async function repo(path, branch) {
  await mkdir(path, { recursive: true })
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Sample', '-c', 'user.email=sample@example.test', ...args], { cwd: path })
  git('init', '-q', '-b', branch)
  await writeFile(join(path, 'seed.txt'), 'fern')
  git('add', '.')
  git('commit', '-qm', 'Plant')
}

test('Git and activity in an added folder each need their own yes and stop when taken back', async (t) => {
  const { base } = await place(t)
  const home = join(base, 'home')
  const [root, web, api] = ['office', 'web', 'api'].map((name) => join(base, name))
  await repo(root, 'main')
  await repo(web, 'fix/calendar')
  await mkdir(api)
  await writeFile(join(web, 'seed.txt'), 'moss')
  const project = digest(root)
  const connections = worktrees(root, project)
  const links = workspaceFolders({ root, project, home })
  const { id } = await links.connect(web)
  const plain = await links.connect(api, true)
  const round = () => folderRound(withFolders(connections, links, 'git').sources, {})
  const trees = async () => (await round()).rows.map((row) => row.tree)
  assert.deepEqual(await trees(), [null])
  assert.equal((await links.allow(id, 'files', true)).status, 'invalid')
  assert.equal((await links.allow(digest('unknown'), 'git', true)).status, 'changed')
  assert.equal((await links.allow(id, 'git', true, () => false)).status, 'changed')
  assert.deepEqual(await trees(), [null])

  assert.equal((await links.allow(id, 'git', true)).status, 'ok')
  await links.allow(plain.id, 'git', true)
  const { rows } = await round()
  assert.deepEqual(rows[0], { tree: null, status: 'ready', branch: 'main', changed: 0, conflicts: 0 })
  assert.deepEqual(
    rows.find((row) => row.tree === id),
    { tree: id, status: 'ready', branch: 'fix/calendar', changed: 1, conflicts: 0 },
  )
  assert.equal(rows.find((row) => row.tree === plain.id).status, 'plain')
  assert.doesNotMatch(JSON.stringify(rows), new RegExp(basename(base) + '|seed'))
  // One purpose never opens the other.
  assert.equal((await withFolders(connections, links, 'activity').sources()).length, 1)
  await links.allow(id, 'activity', true)
  const activity = await readActivity(withFolders(connections, links, 'activity'))
  assert.equal(activity.worktrees, undefined, 'an added folder never joins the Git registry')
  assert.deepEqual(activity.folders, [{ id, label: 'web', missing: false }])

  // Naming the office keeps this visit's folder and what it may show.
  assert.deepEqual(await links.keep(), { status: 'ok', kept: 2, added: 1 })
  const later = workspaceFolders({ root, project, home })
  assert.deepEqual(
    (await later.catalog()).map(({ label, git, activity }) => [label, git, activity]),
    [
      ['web', true, true],
      ['api', true, undefined],
    ].sort((a, b) => (a[0] === 'api' ? -1 : 1) - (b[0] === 'api' ? -1 : 1)),
  )
  await later.allow(id, 'git', false)
  assert.ok(!(await trees()).includes(id))

  // A folder taken back while Git is reading is left out of the answer.
  await later.allow(id, 'git', true)
  const late = await folderRound(withFolders(connections, later, 'git').sources, {}, undefined, async () => {
    await later.allow(id, 'git', false)
    return { status: 'ready', changed: 0, conflicts: 0 }
  })
  assert.ok(!late.rows.some((row) => row.tree === id))
  await assert.rejects(folderRound(connections.sources, { tree: id }), RangeError)
})

const folders = [
  { id: null, title: 'orchard' },
  { id: 'w', title: 'orchard-web' },
  { id: 'a', title: 'orchard-api' },
]
const people = [
  { id: 'p1', name: 'Ivy', type: 'working', at: 1, tree: null },
  { id: 'p2', name: 'Theo', type: 'working', at: 3, tree: 'w' },
  { id: 'p3', name: 'June', type: 'waiting', at: 2, tree: 'w', topic: '<Calendar>' },
  { id: 'p4', name: 'Gone', type: 'end', at: 2, tree: 'w' },
]
const away = [{ id: 'c1', name: 'Sol', tree: 'a', at: Date.now(), topic: 'Dates' }]

test('the round groups people by folder and keeps away people apart', () => {
  const git = [{ tree: 'w', status: 'ready', branch: 'fix/calendar', changed: 1, conflicts: 0 }]
  const groups = officeRound({ folders, people, away, git })
  assert.deepEqual(
    groups.map((g) => [g.title, g.here.map((p) => p.name), g.away.map((p) => p.name)]),
    [
      ['orchard', ['Ivy'], []],
      ['orchard-web', ['June', 'Theo'], []],
      ['orchard-api', [], ['Sol']],
    ],
  )
  const html = roundMarkup(groups, { changes: () => true })
  assert.match(html, /fix\/calendar · 1 changed file/)
  assert.match(html, /&#60;Calendar&#62;/)
  assert.match(html, /data-round-card="c1"[\s\S]*Away · /)
  assert.doesNotMatch(html, /Gone/)
  assert.equal(gitLine({ status: 'ready', changed: 0, conflicts: 0 }), 'Nothing uncommitted')
  assert.equal(gitLine({ status: 'unavailable' }), 'Couldn’t check Git')
  assert.deepEqual(officeRound({ folders: folders.slice(0, 1) }), [])
})

test('the standup visits one folder at a time after anything urgent, then names the quiet ones', () => {
  const row = (name, worktreeLabel, extra) => ({ name, worktreeLabel, ...extra })
  const rows = [row('Ivy'), row('Theo', 'web'), row('Ash'), row('June', 'web', { request: {} })]
  assert.deepEqual(byFolder(rows).map((r) => r.name), ['June', 'Ivy', 'Ash', 'Theo'])
  const quiet = quietFolders(officeRound({ folders, people, away }))
  assert.equal(quiet.text, 'Nobody is in from orchard-api. Sol has a desk to come back to.')
  assert.equal(quiet.personId, undefined)
  assert.equal(quietFolders(officeRound({ folders, away })), undefined)
})

test('offices that save people at the same moment all keep them', async (t) => {
  const { base } = await place(t)
  const before = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(base, 'home')
  t.after(() => {
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
  })
  const offices = Array.from({ length: 8 }, (_, i) => conversationHistory(digest('office ' + i)))
  const saved = await Promise.all(
    offices.map((office, i) =>
      office.addLink({
        imported: true,
        provider: 'claude',
        hostId: '00000000-0000-4000-8000-00000000000' + i,
        folder: digest('folder'),
        name: 'Ivy',
        model: '',
        seat: 1,
        at: 1 + i,
      }),
    ),
  )
  assert.deepEqual(saved, Array(8).fill(true))
  for (const office of offices) assert.equal((await office.list()).length, 1)
})
