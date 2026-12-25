import test from 'node:test'
import assert from 'node:assert/strict'
import { lstat, mkdtemp, mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { startServer } from '../server.mjs'
import { createDrive } from '../lib/drive.mjs'
import { checkoutMarker } from '../lib/worktrees.mjs'
import { execute, findClaude, tail } from '../lib/drive-cli.mjs'
import { sessionKey, digest } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'

const uuid = '96bd2093-be9b-40ef-b4fe-9b0b941bd55d'
const id = '7c5dcf5d'
const enable = { action: 'enable', enabled: true }
const status = { action: 'status' }
const start = { action: 'start', tree: null, text: 'Review the label' }
const attach = 'claude attach ' + id
const prompt = '--exec "$(echo example)" %USERNAME% ; & | < this must stay text >'
const guest = digest('guest')
async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'garden-drive-')))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'My demo')
  await mkdir(path)
  const session = sessionKey(await projectKey(path), 'claude', uuid)
  const send = { action: 'send', session, text: prompt }
  const stop = { action: 'stop', session }
  const answer = { action: 'answer', session }
  return { root, path, session, send, stop, answer }
}

async function confirmed(request, body) {
  const { status, confirm } = await request(body)
  assert.equal(status, 'preview')
  return { ...body, confirm }
}

test('local route requires explicit non-demo project, private origin, header and bounded JSON', async (t) => {
  const { root, path } = await fixture(t)
  const home = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(root, 'private')
  try {
    for (const options of [
      { exampleRoot: path },
      { projectPath: path, rehearsal: {} },
      { projectPath: path },
    ]) {
      const app = await startServer(options)
      try {
        const headers = { origin: new URL(app.url).origin, 'x-garden': 'drive' }
        const post = (data, h = headers, suffix = '') =>
          fetch(app.url + 'api/drive' + suffix, { method: 'POST', headers: h, body: JSON.stringify(data) })
        if (!options.projectPath || options.rehearsal) {
          assert.equal((await post(enable)).status, 403)
          continue
        }
        assert.equal((await fetch(app.url + 'api/drive')).status, 403)
        assert.equal((await post(enable, { 'x-garden': 'drive' })).status, 403)
        assert.equal((await post(enable, { origin: headers.origin })).status, 403)
        assert.equal((await post(enable, { ...headers, origin: 'https://example.test' })).status, 403)
        assert.equal((await post(enable, headers, '?tree=foo')).status, 403)
        assert.equal((await post({ ...start, text: 'x'.repeat(16384) })).status, 413)
        assert.equal((await post({ ...enable, cwd: root })).status, 400)
        assert.deepEqual(await (await post(start)).json(), { status: 'disabled' })
        const response = await post(enable)
        assert.equal(response.headers.get('Cache-Control'), 'no-store')
        assert.deepEqual(await response.json(), { status: 'ok', enabled: true, sessions: [] })
        assert.deepEqual(await (await post({ action: 'stop', session: guest })).json(), { status: 'changed' })
      } finally {
        await app.close()
      }
    }
  } finally {
    if (home) process.env.GARDEN_OFFICE_HOME = home
    else delete process.env.GARDEN_OFFICE_HOME
  }
})

test('real subprocess boundary preserves one positional message, worktree and cwd, never uses host credentials', async (t) => {
  const { root, path, session, send, stop, answer } = await fixture(t)
  await mkdir(join(path, '.git'))
  const tree = digest('linked')
  const file = join(root, 'fake claude.mjs')
  const calls = []
  await writeFile(
    file,
    `
    import { writeFileSync, readFileSync, existsSync } from 'node:fs'
    const state = new URL('./view', import.meta.url)
    const args = process.argv.slice(2)
    const output = (...lines) => console.log(lines.join('\\n'))
    switch (args[0]) {
      case '--version': output('2.1.346 (Claude Code)'); break
      case 'agents': output(existsSync(state) ? readFileSync(state, 'utf8') : '[]'); break
      case '--bg': {
        const row = { id: '${id}', sessionId: '${uuid}', name: 'private', startedAt: Date.now(), cwd: process.cwd(),
          kind: 'background', state:'done', status:'idle' }
        writeFileSync(state, JSON.stringify([row]))
        output('Starting background service…', 'backgrounded · ' + row.id + ' · Willow', '    claude attach ' + row.id)
        break
      }
      case 'logs': output('earlier', 'one', 'two', '\\x1b[31mprivate <text>\\x1b[0m'); break
      case 'stop': writeFileSync(state, '[]'); break
      default: process.exit(1)
    }`,
  )
  const cli = {
    file,
    stamp: digest(file),
    run(args, cwd, signal) {
      calls.push({ args, cwd })
      return execute(process.execPath, [file, ...args], cwd || root, signal)
    },
  }
  const { request } = createDrive({ sources: () => [{ path, row: { id: tree } }] }, { discover: () => cli })
  assert.deepEqual(await request(start), { status: 'disabled' })
  assert.deepEqual(await request(enable), { status: 'ok', enabled: true, sessions: [] })
  assert.equal(calls.length, 0)
  const invite = { ...start, name: 'Willow', text: prompt, worktree: true, tree }
  const preview = await request(invite)
  const args = ['--bg', '--worktree', '--name', 'Willow', '--', prompt]
  assert.deepEqual(JSON.parse(preview.command), [file, ...args])
  assert.deepEqual(
    calls.map((c) => c.args),
    [['--version']],
  )
  const expected = { session, tree, name: 'Willow', isolated: true, type: 'idle', queued: 0, attach }
  assert.deepEqual(await request({ ...invite, confirm: preview.confirm }), { status: 'ok', ...expected })
  assert.deepEqual(await request(status), { status: 'ok', enabled: true, sessions: [expected] })
  const approved = await confirmed(request, send)
  assert.deepEqual(await request(approved), { status: 'ok', ...expected })
  assert.deepEqual(await request(approved), { status: 'expired' })
  assert.equal(
    calls.some(({ args }) => args[0] === 'logs'),
    false,
  )
  assert.deepEqual(await request(answer), { status: 'ok', caption: 'one\ntwo\nprivate <text>' })
  assert.deepEqual(await request(status), { status: 'ok', enabled: true, sessions: [expected] })
  assert.deepEqual(await request(await confirmed(request, stop)), { status: 'ok', ...expected, type: 'end' })
  assert.deepEqual(await request(status), { status: 'ok', enabled: true, sessions: [] })
  assert.deepEqual(await request(send), { status: 'changed' })
  assert.deepEqual(
    calls.filter(({ args }) => args[0] === '--bg'),
    [
      { args, cwd: path },
      { args: ['--bg', '--resume', uuid, '--', prompt], cwd: path },
    ],
  )
  for (const { args } of calls) {
    assert.equal(
      args.some((arg) => /skip-permissions|permission-mode/.test(arg)),
      false,
    )
    if (args[0] === 'agents') assert.deepEqual(args, ['agents', '--json', '--all', '--cwd', path])
  }
  assert.deepEqual(
    calls.filter(({ args }) => args[0] === 'stop'),
    [{ args: ['stop', id], cwd: path }],
  )
  assert.doesNotMatch(await readFile(join(root, 'view'), 'utf8'), /private|exec/)
})

async function fake(t, options = {}) {
  const fixtureData = await fixture(t)
  const { path } = fixtureData
  const row = { id, sessionId: uuid, cwd: path, startedAt: Date.now(), kind: 'background', state: 'done' }
  const host = {
    sources: [{ path }],
    calls: [],
    rows: [],
    version: '2.1.348 (Claude Code)',
    run(args) {
      this.calls.push(args)
      switch (args[0]) {
        case '--version':
          return { stdout: this.version }
        case 'agents':
          this.onRead?.()
          return { stdout: JSON.stringify(this.rows) }
        case '--bg':
          if (!args.includes('--resume')) {
            row.startedAt = Date.now()
            this.rows = [row]
          } else this.onSend?.()
          return { stdout: this.stdout || id, stderr: this.stderr || '' }
        case 'stop':
          if (this.onStop) this.onStop()
          else this.rows = []
          return { stdout: '' }
        default:
          throw Error('Unexpected command ' + args[0])
      }
    },
    file: join(fixtureData.root, 'bin', 'claude'),
    stamp: digest('binary'),
  }
  const drive = createDrive(
    { sources: () => host.sources },
    { discover: () => host, pollMs: 5, maxWaitMs: 3000, ...options },
  )
  t.after(drive.close)
  const { request } = drive
  const submit = async (body, signal) => request(await confirmed(request, body), signal)
  await request(enable)
  return {
    ...fixtureData,
    ...drive,
    submit,
    row,
    host,
    sends: () => host.calls.filter((args) => args.includes('--resume')),
  }
}

async function until(check) {
  for (let i = 0; i < 200; i++) {
    if (await check()) return
    await wait(10)
  }
  assert.fail('Timed out waiting for fixture state')
}

test('idle steps of ongoing work never launch copies, explicit busy submissions wait FIFO and deliver once', async (t) => {
  const { host, submit, request, row, send, sends, session } = await fake(t)
  row.state = 'working'
  row.status = 'idle'
  assert.deepEqual(await submit(start), {
    status: 'ok',
    session,
    tree: null,
    isolated: false,
    type: 'working',
    queued: 0,
    attach,
  })
  const one = submit({ ...send, text: 'first' })
  await until(async () => (await request(status)).sessions[0].queued === 1)
  const two = submit({ ...send, text: 'second' })
  await until(async () => (await request(status)).sessions[0].queued === 2)
  assert.deepEqual(sends(), [])
  host.onSend = () => {
    row.state = 'working'
  }
  row.state = 'done'
  assert.equal((await one).type, 'working')
  assert.equal(sends().length, 1)
  row.state = 'done'
  assert.equal((await two).type, 'working')
  assert.deepEqual(
    sends().map((args) => args.at(-1)),
    ['first', 'second'],
  )
  assert.equal((await request(status)).sessions[0].queued, 0)
})

test('no guest messaging, extra command options, invalid text, tampered previews or replay', async (t) => {
  const { host, request, send, stop, answer, submit, sends } = await fake(t)
  for (const body of [send, stop, answer]) assert.deepEqual(await request(body), { status: 'changed' })
  for (const bad of [
    { mode: 'bypassPermissions' },
    { text: '--dangerously-skip-permissions' },
    { args: ['--exec'] },
    { text: '' },
    { text: '  ' },
    { text: ' a\nb' },
    { text: '/fork' },
    { text: ' !cmd' },
    { text: '\0' },
    { text: 'x'.repeat(2001) },
    { name: '--exec' },
    { name: 'y'.repeat(33) },
    { worktree: 'true' },
    { tree: '.' },
    { cwd: '.' },
    { confirm: [] },
    { text: '\u202Efoo' },
  ])
    await assert.rejects(request({ ...start, ...bad }), RangeError)
  assert.equal(host.calls.length, 0)
  assert.deepEqual(await request({ ...start, tree: digest('other') }), { status: 'changed' })
  assert.deepEqual(await request({ ...start, worktree: true }), { status: 'unsupported' })
  const token = await confirmed(request, start)
  assert.deepEqual(await request({ ...token, text: 'another' }), { status: 'expired' })
  assert.deepEqual(await request(token), { status: 'expired' })
  const once = await confirmed(request, start)
  const statuses = await Promise.all([request(once), request(once)])
  assert.deepEqual(statuses.map((r) => r.status).sort(), ['expired', 'ok'])
  for (const body of [send, stop, answer])
    assert.deepEqual(await request({ ...body, session: guest }), { status: 'changed' })
  const change = await confirmed(request, send)
  assert.deepEqual(await request({ ...stop, confirm: change.confirm }), { status: 'expired' })
  assert.equal((await submit(start)).status, 'unverified')
  assert.equal(sends().length, 0)
})

test('identity, checkout, binary, workspace membership and active approvals are independently rechecked', async (t) => {
  const { path, request, submit, send, stop, answer, row, host, sends } = await fake(t)
  await submit(start)
  for (const rows of [
    [row, row],
    [{ ...row, sessionId: guest }],
    [{ ...row, startedAt: row.startedAt + 1 }],
    [{ ...row, cwd: join(path, 'child') }],
    [{ ...row, kind: 'interactive' }],
    [row, { ...row, id: 'deadbeef', kind: 'interactive' }],
    [],
  ]) {
    host.rows = rows
    assert.deepEqual(await submit(send), { status: 'changed' })
    assert.deepEqual(await submit(stop), { status: 'changed' })
    assert.deepEqual(await request(answer), { status: 'changed' })
  }
  host.rows = [row]
  row.state = 'blocked'
  assert.deepEqual(await submit(send), { status: 'blocked' })
  assert.deepEqual(await request(answer), { status: 'blocked' })
  const approved = await confirmed(request, send)
  const stamp = host.stamp
  host.stamp = 'updated'
  assert.deepEqual(await request(approved), { status: 'changed' })
  host.stamp = stamp
  row.state = 'working'
  const pending = submit(send)
  await until(async () => (await request(status)).sessions[0].queued === 1)
  host.sources = []
  assert.deepEqual(await pending, { status: 'changed' })
  host.sources = [{ path }]
  await rename(path, path + '-old')
  await mkdir(path)
  assert.deepEqual(await request(send), { status: 'changed' })
  assert.equal(sends().length, 0)
  assert.equal(
    host.calls.some((a) => ['logs', 'stop'].includes(a[0])),
    false,
  )
})

test('cancellation, stop, server close and opt-out abandon outstanding messages without hidden retries', async (t) => {
  for (const action of ['disconnect', 'stop', 'close', 'disable']) {
    const { submit, request, close, row, host, send, sends, stop } = await fake(t)
    row.state = 'working'
    await submit(start)
    const controller = new AbortController()
    const pending = submit(send, controller.signal)
    await until(async () => (await request(status)).sessions[0].queued === 1)
    if (action === 'disconnect') controller.abort()
    if (action === 'close') close()
    if (action === 'stop') assert.equal((await submit(stop)).type, 'end')
    if (action === 'disable') {
      assert.equal((await request({ ...enable, enabled: false })).enabled, false)
      assert.deepEqual(await request(send), { status: 'disabled' })
      await request(enable)
      assert.deepEqual(await request(send), { status: 'changed' })
    }
    assert.deepEqual(await pending, { status: 'cancelled' })
    row.state = 'done'
    assert.equal(sends().length, 0)
    assert.equal(host.calls.filter((a) => a[0] === 'stop').length, action === 'stop' ? 1 : 0)
  }
})

test('a late idle response cannot release an expired submission', async (t) => {
  const { submit, host, send, sends } = await fake(t, { maxWaitMs: 50 })
  await submit(start)
  const run = host.run.bind(host)
  host.run = async (args) => {
    if (args[0] === 'agents') await wait(75)
    return run(args)
  }
  assert.deepEqual(await submit(send), { status: 'busy' })
  assert.equal(sends().length, 0)
})

test('a busy session times out without a submission', async (t) => {
  const { submit, row, send, sends } = await fake(t, { maxWaitMs: 25 })
  await submit(start)
  row.state = 'working'
  assert.deepEqual(await submit(send), { status: 'busy' })
  assert.equal(sends().length, 0)
})

test('no duplicate turn on a copy notice, ambiguous dispatch or CLI failure', async (t) => {
  const { submit, host, send, sends, request } = await fake(t)
  host.version = '2.1.50 (Claude Code)'
  assert.deepEqual(await request(start), { status: 'unsupported' })
  host.version = '2.1.346 (Claude Code)'
  await submit(start)
  host.stderr = 'note: launched a private copy'
  assert.deepEqual(await submit(send), { status: 'copy' })
  host.stderr = ''
  host.stdout = 'deadbeef'
  assert.deepEqual(await submit(send), { status: 'copy' })
  host.stdout = 'unexpected output'
  assert.deepEqual(await submit(send), { status: 'unverified' })
  host.onSend = () => {
    throw Error('private prompt')
  }
  assert.deepEqual(await submit(send), { status: 'unavailable' })
  assert.equal(sends().length, 4)
})

test('stop is sent once and a stale response cannot declare a departure', async (t) => {
  const { host, submit, row, stop, request } = await fake(t)
  row.state = 'working'
  await submit(start)
  host.onStop = () => {}
  assert.deepEqual(await submit(stop), { status: 'unverified', attach })
  assert.equal((await request(status)).sessions[0].type, 'working')
  assert.equal(host.calls.filter((args) => args[0] === 'stop').length, 1)
})

test('a delayed transition cannot release a second message against stale idle data', async (t) => {
  const { host, submit, send, row, sends } = await fake(t)
  await submit(start)
  let reads = 0
  host.onSend = () => {
    host.onRead = () => {
      if (++reads === 3) row.state = 'working'
    }
  }
  const first = submit(send)
  await until(() => sends().length === 1)
  const second = submit({ ...send, text: 'follow up' })
  await until(() => reads >= 2)
  assert.equal(sends().length, 1)
  assert.equal((await first).type, 'working')
  assert.equal(sends().length, 1)
  row.state = 'done'
  host.onSend = () => {
    row.state = 'working'
  }
  assert.equal((await second).type, 'working')
  assert.equal(sends().length, 2)
})

test('a permanently stale turn is uncertain and cancels later submits without another dispatch', async (t) => {
  const { submit, send, sends } = await fake(t)
  await submit(start)
  const first = submit(send)
  await until(() => sends().length === 1)
  const second = submit({ ...send, text: 'second' })
  assert.deepEqual(await first, { status: 'unverified', attach })
  assert.deepEqual(await second, { status: 'cancelled' })
  assert.equal(sends().length, 1)
})

test('follow an owned session into one fresh verified Claude worktree, with or without -w', async (t) => {
  for (const worktree of [true, false]) {
    // No real Git registration. Use the same marker and verifier result shape
    // as worktrees.mjs with disposable directories and synthetic Git metadata.
    let common,
      foreign = false
    const verify = async (cwd) => {
      const root = join(cwd, '.git') === common
      const marker = checkoutMarker(await lstat(join(cwd, '.git'), { bigint: true }))
      const gitDir = root ? common : join(common, 'worktrees', 'office')
      return { marker, gitDir, common: foreign && !root ? 'unrelated' : common }
    }
    const { path, row, host, request, submit, send, sends, session } = await fake(t, { verify })
    common = join(path, '.git')
    await mkdir(common)
    const child = join(path, '.claude', 'worktrees', 'office')
    await mkdir(child, { recursive: true })
    await writeFile(join(child, '.git'), '')
    if (worktree) row.cwd = child
    const invited = await submit({ ...start, worktree })
    assert.equal(invited.isolated, worktree)
    assert.equal(invited.session, session)
    row.cwd = child
    const [entry] = (await request(status)).sessions
    assert.equal(entry.isolated, true)
    assert.equal(entry.session, session)
    assert.equal(entry.tree, null)
    host.onSend = () => {
      row.state = 'working'
    }
    assert.equal((await submit(send)).type, 'working')
    row.state = 'done'
    foreign = true
    assert.deepEqual(await submit(send), { status: 'changed' })
    foreign = false
    row.cwd = path
    assert.deepEqual(await submit(send), { status: 'changed' })
    row.cwd = child
    await rename(child, child + '-old')
    await mkdir(child)
    await writeFile(join(child, '.git'), '')
    assert.deepEqual(await submit(send), { status: 'changed' })
    assert.equal(sends().length, 1)
  }
})

test('ignore relative PATH, checkout executables and command wrappers, and bound terminal output', async (t) => {
  const { path, root } = await fixture(t)
  const name = process.platform === 'win32' ? 'claude.exe' : 'claude'
  for (const dir of [path, root]) await writeFile(join(dir, name), '', { mode: 0o700 })
  assert.equal(await findClaude([path], '.' + delimiter + path), undefined)
  const binary = await findClaude([path], path + delimiter + root)
  assert.equal(binary.file, join(root, name))
  assert.equal(tail('absent\none\rtwo\nthree\u202E'), 'one\ntwo\nthree')
  assert.equal(tail('x'.repeat(800)).length, 360)
})

test('connect a background desk without enabling invites, send once and release without stopping', async (t) => {
  const { request, submit, host, row, session, send, stop, sends } = await fake(t)
  await request({ action: 'enable', enabled: false })
  const connect = { action: 'connect', tree: null, session }
  host.rows = [row]
  const result = await request(connect)
  assert.equal(result.status, 'ok')
  assert.equal(result.enabled, false)
  assert.equal(result.sessions[0].external, true)
  assert.equal(result.sessions[0].type, 'idle')
  assert.equal(JSON.stringify(result).includes(uuid), false)
  assert.equal((await request(start)).status, 'disabled')
  assert.ok(host.calls.every(([action]) => action === 'agents'))
  host.onSend = () => {
    row.state = 'working'
  }
  assert.equal((await submit(send)).type, 'working')
  assert.deepEqual(sends(), [['--bg', '--resume', uuid, '--', prompt]])
  const pending = submit(send)
  await until(async () => (await request(status)).sessions[0].queued === 1)
  const stale = await confirmed(request, stop)
  assert.deepEqual((await request({ action: 'release', session })).sessions, [])
  assert.equal((await pending).status, 'cancelled')
  assert.equal((await request(send)).status, 'changed')
  assert.equal((await request(connect)).status, 'ok')
  assert.equal((await request(stale)).status, 'expired')
  assert.ok(!host.calls.some(([action]) => action === 'stop'))
  assert.equal((await submit(stop)).type, 'end')
  assert.equal(sends().length, 1)
})

test('observing never authorizes an ambiguous, moved, interactive or replaced Claude worker', async (t) => {
  const { request, host, row, session, send, path } = await fake(t)
  const connect = { action: 'connect', tree: null, session }
  await assert.rejects(request({ ...connect, session: uuid }), RangeError)
  await assert.rejects(request({ ...connect, path }), RangeError)
  assert.equal((await request(connect)).status, 'resume')
  host.rows = [{ ...row, kind: 'interactive' }]
  assert.equal((await request(connect)).status, 'resume')
  for (const rows of [[row, row], [{ ...row, cwd: join(path, 'child') }], [{ ...row, id: '--option' }]]) {
    host.rows = rows
    assert.equal((await request(connect)).status, 'changed')
    assert.deepEqual((await request(status)).sessions, [])
  }
  host.rows = [row]
  assert.equal((await request(connect)).status, 'ok')
  const reviewed = await confirmed(request, send)
  row.startedAt++
  assert.equal((await request(reviewed)).status, 'changed')
  assert.ok(host.calls.every(([action]) => ['agents', '--version'].includes(action)))
})

test('a background agent starts with the setup it has in a terminal', async () => {
  const name = 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC'
  const saw = async (...args) =>
    (await execute(process.execPath, ['-p', `process.env.${name} ?? 'unset'`, '--', ...args])).stdout.trim()
  assert.equal(await saw('--bg'), process.env[name] ?? 'unset')
  assert.equal(await saw('agents'), '1')
})
