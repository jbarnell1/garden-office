import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, rm, rename, realpath, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { identifyFolder, projectShelf } from '../desktop/projects.mjs'
import { recordHook } from '../observer/index.mjs'
import { projectKey } from '../observer/project.mjs'
import { digest, sessionKey } from '../observer/events.mjs'
import { conversationLocation } from '../lib/conversations.mjs'
import { createIntake } from '../desktop/intake.mjs'
import { intakeAdvisor } from '../desktop/intake-advice.mjs'
import { organize, adjustLocally, placements, aliasProposal, fromAdvice } from '../public/contracts-home.js'
import { rehearsal } from '../public/home-rehearsal.js'
import { paneSession, terminalBroker } from '../desktop/terminals.mjs'
import { excerpt, pastePolicy, quote } from '../public/terminal-text.js'

async function fixture(t) {
  const dir = await mkdtemp(join(await realpath(tmpdir()), 'intake-'))
  const env = { ...process.env }
  process.env.GARDEN_OFFICE_HOME = join(dir, 'home')
  t.after(async () => {
    for (const key of ['GARDEN_OFFICE_HOME', 'GARDEN_PANE_ID'])
      if (env[key] === undefined) delete process.env[key]
      else process.env[key] = env[key]
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const cwd = join(dir, 'Cha 茶')
  await mkdir(cwd)
  const projects = projectShelf()
  const folder = await identifyFolder(cwd)
  projects.visit(folder)
  const project = await projectKey(cwd)
  const hook = (session_id, host = 'claude') =>
    recordHook(project, host, {
      session_id,
      cwd,
      hook_event_name: 'PreToolUse',
      tool_name: 'Read',
      prompt: 'private-text',
    })
  return { directory: dir, cwd, folder, projects, project, hook }
}
const discover = (ask) => ask({ action: 'discover' })
const apply = (data) => ({
  action: 'apply',
  requestId: randomUUID(),
  revision: data.revision,
  placements: placements(organize(data)),
})

test('six-person review stays local, ambiguous work waits and foreign suggestions cannot assign', async () => {
  const req = rehearsal(),
    data = await discover(req)
  const rows = organize(data)
  assert.equal(rows.length, 6)
  assert.equal(
    organize({ ...data, candidates: [...rows, rows[0], { ...rows[0], id: 'child', parent: 'x' }] }).length,
    6,
  )
  const [ambiguous] = organize({ ...data, candidates: [{ ...rows[0], offices: ['studio', 'design'] }] })
  assert.equal(ambiguous.included, false)
  const edit = adjustLocally(
    rows,
    data.offices,
    'Leave out workerOne. Move Iris to Concierge. Keep the reviewer at HQ.',
  )
  assert.equal(edit.changed, 3)
  assert.equal(placements(edit.rows).length, 5)
  assert.equal(edit.rows[4].hq, true)
  assert.equal(edit.rows[5].office, 'studio')
  assert.doesNotMatch(JSON.stringify(aliasProposal(data)), /Concierge|Iris|workerThree/)
  const choice = { person: 'p0', office: 'o0', role: 'Build' }
  assert.equal(fromAdvice(rows, data.offices, [choice])[0].role, 'Build')
  for (const proposal of [[choice, choice], [{ ...choice, office: 'o1' }], [{ ...choice, command: 'run' }]])
    assert.equal(fromAdvice(rows, data.offices, proposal), undefined)
})
test('real local hooks and owned desk deduplicate, survive restart and reject replaced folders', async (t) => {
  const f = await fixture(t)
  await f.hook('secret-session')
  await f.hook('other', 'codex')
  const session = sessionKey(f.project, 'claude', 'secret-session')
  const loc = await conversationLocation({ path: f.cwd })
  const ports = { ...f, desks: () => [{ provider: 'claude', session, folder: loc.folder, name: 'Ada' }] }
  const ask = createIntake(ports)
  const data = await discover(ask)
  assert.equal(data.candidates.length, 2)
  assert.equal(data.candidates[0].status, 'active')
  assert.doesNotMatch(JSON.stringify(data), /secret-session|private-text|intake-/)
  const request = apply(data)
  request.placements[0].name = 'Lily'
  const result = await ask(request)
  assert.equal(result.applied.length, 2)
  const again = createIntake(ports)
  assert.deepEqual(await again(request), result)
  assert.equal((await discover(again)).candidates[0].name, 'Lily')
  assert.equal((await again({ action: 'display' })).labels[0].alias, 'Lily')
  assert.equal((await again({ action: 'displayVisit', id: request.placements[0].id })).row.session, session)
  assert.doesNotMatch(
    await readFile(join(f.directory, 'garden-arrangements.json'), 'utf8'),
    /secret-session|private-text|intake-/,
  )
  assert.equal((await again({ action: 'undo', receipt: result.receipt })).undone, 2)
  const pending = apply(await discover(again))
  await rename(f.cwd, f.cwd + '-old')
  await mkdir(f.cwd)
  assert.equal((await again(pending)).status, 'stale')
})
test('only opted-in arrivals, one invitation, pause, forget, old snapshots and lost writes', async (t) => {
  const f = await fixture(t)
  await f.hook('early')
  let time = Date.now()
  const ask = createIntake({ ...f, now: () => time })
  const request = apply(await discover(ask))
  request.placements[0].remember = 'auto'
  assert.equal((await ask(request)).status, 'ok')
  await f.hook('later')
  await f.hook('other', 'codex')
  const arrivals = async () => (await ask({ action: 'arrivals' })).arrivals
  assert.equal((await arrivals()).filter((r) => r.placed).length, 1)
  assert.deepEqual(await arrivals(), [])
  await ask({ action: 'pause', paused: true })
  await f.hook('third')
  assert.deepEqual(await arrivals(), [])
  await ask({ action: 'forget', id: request.placements[0].id })
  await ask({ action: 'pause', paused: false })
  assert.deepEqual(await arrivals(), [])
  const old = apply(await discover(ask))
  time += 301000
  assert.equal((await ask(old)).status, 'stale')
  const broken = createIntake({
    ...f,
    store: {
      read: () => undefined,
      save() {
        throw Error('interrupted')
      },
    },
  })
  await assert.rejects(broken(apply(await discover(broken))), /interrupted/)
  assert.equal(
    (await discover(ask)).candidates.some((c) => c.placed),
    false,
  )
})
test('Maya sends only reviewed aliases after a native decision and executable recheck', async (t) => {
  const f = await fixture(t)
  let allow = false,
    turns = 0
  const ask = intakeAdvisor({
    ...f,
    find: async () => ({ file: 'sample', stamp: '1' }),
    dialog: { showMessageBox: async () => ({ response: Number(allow) }) },
    turn: async ({ text, cwd }) => {
      turns++
      assert.notEqual(cwd, f.cwd)
      assert.doesNotMatch(text, /Concierge|Iris/)
      return '[]'
    },
  })
  const aliases = aliasProposal(await discover(rehearsal()))
  const send = (rows) => ask(rows, { isFocused: () => true }, () => true)
  await send(aliases)
  allow = true
  await send([{ ...aliases[0], command: 'no' }])
  assert.equal(turns, 0)
  assert.deepEqual(await send(aliases), [])
  assert.equal(turns, 1)
})
test('pane links require fresh live provenance and a focused owner. No external text becomes input', async (t) => {
  const f = await fixture(t)
  const writes = []
  let focused = true,
    killed = false
  const win = { isFocused: () => focused }
  const broker = terminalBroker({
    dialog: { showMessageBoxSync: () => 1 },
    driver: () => ({
      spawn: (_exe, _args, opts) => {
        process.env.GARDEN_PANE_ID = opts.env.GARDEN_PANE_ID
        return {
          write: (s) => writes.push(s),
          onData: () => ({ dispose() {} }),
          onExit: () => ({ dispose() {} }),
          kill() {
            killed = true
          },
        }
      },
    }),
  })
  const call = (action, req, owner = win, current = true) =>
    broker.handle({ win: owner, folder: f.folder }, action, req, () => current)
  const { pane } = await call('create', { folder: '', cols: 80, rows: 24 })
  const input = { id: pane.id, data: 'test' }
  assert.equal(await call('input', input, {}), false)
  assert.equal(await call('input', input, win, false), false)
  focused = false
  assert.equal(await call('input', input), false)
  focused = true
  await f.hook('working')
  assert.deepEqual(await call('links'), [
    { pane: pane.id, session: sessionKey(f.project, 'claude', 'working') },
  ])
  assert.deepEqual(writes, [])
  assert.equal(await call('input', input), true)
  broker.dispose(win)
  assert.equal(killed, true)
  assert.equal(await call('input', input), false)
  const first = { session: 'a', at: 2, pane: digest('x') }
  assert.equal(paneSession([first, { ...first, session: 'b', at: 3 }], first.pane, 1), 'b')
  assert.equal(paneSession([first, { ...first, pane: undefined, at: 3 }], first.pane, 1), undefined)
  assert.equal(paneSession([first, { ...first, type: 'end', at: 3 }], first.pane, 1), undefined)
  assert.equal(pastePolicy('one\ntwo'), 'review')
  assert.equal(excerpt('Authorization: token').sensitive, true)
  assert.equal(quote('one\ntwo'), '> one\n> two')
})
test('a changed source leaves other placements intact, and retry after restart is idempotent', async (t) => {
  const f = await fixture(t)
  await f.hook('first')
  await f.hook('second', 'codex')
  const ask = createIntake(f)
  const request = apply(await discover(ask))
  await recordHook(f.project, 'claude', { cwd: f.cwd, session_id: 'first', hook_event_name: 'SessionEnd' })
  const result = await ask(request)
  assert.equal(result.status, 'ok')
  assert.equal(result.applied.length, 1)
  assert.equal(result.stale.length, 1)
  const next = createIntake(f)
  assert.deepEqual(await next(request), result)
  assert.equal((await discover(next)).candidates.filter((c) => c.placed).length, 1)
})

test('same labels give no authority to combine separate folders in advice or local matching', async () => {
  const data = await discover(rehearsal())
  const [a, b] = data.candidates
  const aliases = aliasProposal({
    ...data,
    candidates: [
      { ...a, folder: 'api', folderKey: 'one' },
      { ...b, folder: 'api', folderKey: 'two' },
    ],
  })
  assert.notEqual(aliases[0].folder, aliases[1].folder)
  assert.doesNotMatch(JSON.stringify(aliases), /api|one|two/)
})

test('terminal output stays bounded across reload and stale messages fail closed', async (t) => {
  const { folder } = await fixture(t)
  const sink = []
  const win = {
    isDestroyed: () => false,
    isFocused: () => true,
    webContents: { getURL: () => '', send: (_, page, r) => sink.push({ page, ...r }) },
  }
  let emit
  const broker = terminalBroker({
    dialog: { showMessageBoxSync: () => 1 },
    driver: () => ({
      spawn: () => ({
        onData(fn) {
          emit = fn
          return { dispose() {} }
        },
        onExit: () => ({ dispose() {} }),
        kill() {},
      }),
    }),
  })
  t.after(() => broker.dispose(win))
  const source = { win, folder, studio: 1, allows: () => true }
  const call = (action, req) => broker.handle(source, action, req, () => true)
  const { pane } = await call('create', { folder: '', cols: 85, rows: 24 })
  const { id } = pane
  await call('attach', { id })
  broker.detach(win)
  emit('x'.repeat(1100000))
  source.studio = 2
  await call('attach', { id })
  await new Promise((r) => setTimeout(r, 160))
  assert.match(sink[0].data, /Earlier terminal output omitted/)
  assert.ok(sink.every((r) => r.page === 2))
  assert.ok(sink.reduce((total, r) => total + r.data.length, 0) <= 128 * 1024)
  assert.equal(await call('ack', { id, count: 2000000 }), false)
  assert.equal(await call('resize', { id, cols: 1e6, rows: -2 }), false)
  assert.equal(await call('attach', { id: 'old' }), false)
})
