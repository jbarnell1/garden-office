import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, writeFile, rm, readdir, realpath, symlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { diagnose, describe } from '../lib/doctor.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'
import { digest } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { hookFiles } from '../public/host-files.js'

const secret = 'sensitive-project-910'
const cli = fileURLToPath(new URL('../observer/doctor.mjs', import.meta.url))
const args = ['--check-files', '--json']
const raw = (value) => (typeof value === 'string' ? value : JSON.stringify(value))

async function fixture(t) {
  const base = await realpath(tmpdir())
  const folder = await mkdtemp(join(base, 'garden-doctor-'))
  const project = join(folder, secret)
  const home = join(folder, 'private state')
  await mkdir(project)
  const env = {
    HOME: join(folder, 'user'),
    USERPROFILE: join(folder, 'user'),
    GARDEN_OFFICE_HOME: home,
    CODEX_HOME: join(folder, 'codex user'),
    CLAUDE_CONFIG_DIR: join(folder, 'claude user'),
    PATH: join(folder, 'no-hosts'),
  }
  for (const key of ['SystemRoot', 'WINDIR', 'TEMP', 'TMP']) if (process.env[key]) env[key] = process.env[key]
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  t.after(async () => {
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    assert.equal(dirname(folder), base)
    await rm(folder, { recursive: true, force: true })
  })
  const run = (flags, status = 0, overrides = {}) => {
    const result = spawnSync(process.execPath, [cli, '--project', project, ...flags], {
      env: { ...env, ...overrides },
      cwd: folder,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    })
    assert.equal(result.status, status, result.stderr)
    const output = result.stdout + result.stderr
    for (const marker of [
      secret,
      folder,
      project,
      home,
      process.execPath,
      resolve('observer', 'capture.mjs'),
    ])
      assert.ok(!output.includes(marker))
    assert.doesNotMatch(output, /[a-f0-9]{24}|transcript_path|permission_mode|child-private/)
    return output
  }
  const config = (host) => hookConfig(project, host)
  const file = (host) => join(project, hookFiles[host])
  const install = async (host, config) => {
    await mkdir(dirname(file(host)), { recursive: true })
    await writeFile(file(host), raw(config))
  }
  return { project, folder, env, home, run, file, install, config }
}

test('doctor runs without any host executable or state directory and never creates one', async (t) => {
  const { run, folder, project } = await fixture(t)
  const list = JSON.parse(run(['--linked', '--json']))
  assert.equal(list.version, 1)
  assert.deepEqual(list.checkouts, [
    {
      label: 'Current',
      available: true,
      hosts: Object.keys(hookFiles).map((host) => ({ host, delivery: 'empty' })),
    },
  ])
  const only = JSON.parse(run([...args, '--host', 'codex']))
  assert.deepEqual(only.checkouts[0].hosts, [{ host: 'codex', delivery: 'empty', file: { state: 'absent' } }])
  assert.match(run([]), /--check-files/)
  assert.deepEqual(await readdir(folder), [secret])
  assert.deepEqual(await readdir(project), [])
  run(['--host', secret], 2)
  run(['--host', 'codex', '--host', 'claude'], 2)
  run(['--project', secret], 2)
  run(['--host', '__proto__'], 2)
  run(['--unrecognized-' + secret], 2)
  run([], 1, { GARDEN_OFFICE_HOME: 'relative-' + secret })
})

test('compares all generated command formats without invoking or printing unrelated commands', async (t) => {
  const { run, config, file, install, env, project } = await fixture(t)
  const inputs = {}
  for (const host of Object.keys(hookFiles)) {
    const data = await config(host)
    const extra = { type: 'command', command: secret }
    if (host === 'copilot') data.hooks.sessionStart.unshift(extra)
    else data.hooks.SessionStart[0].hooks.unshift(extra)
    data[secret] = { transcript_path: secret, permission_mode: secret }
    data.hooks[secret] = [extra]
    inputs[host] = JSON.stringify(data)
    await install(host, data)
  }
  const report = JSON.parse(run(args))
  assert.equal(report.checkouts[0].hosts.length, 3)
  for (const { host, file: info } of report.checkouts[0].hosts) {
    assert.equal(info.state, 'match')
    assert.equal(info.matched, Object.keys((await config(host)).hooks).length)
    assert.equal(await readFile(file(host), 'utf8'), inputs[host])
  }
  const human = run(['--check-files'])
  assert.match(human, /10\/10 preview matches/)
  assert.match(human, /Check delivery/)
  assert.ok(JSON.parse(run(['--json'])).checkouts[0].hosts.every((row) => !row.file))
  const global = JSON.parse(run(args, 0, { USERPROFILE: project, HOME: project }))
  assert.ok(global.checkouts[0].hosts.every((row) => row.file.state === 'skipped'))
  const home = JSON.parse(
    run([...args, '--host', 'codex'], 0, { ...env, CODEX_HOME: join(project, '.codex') }),
  )
  assert.equal(home.checkouts[0].hosts[0].file.state, 'skipped')
})

test('changed checkout, altered matcher, duplicate actions and optional hooks are distinguished', async (t) => {
  const { config, project, folder, run, install } = await fixture(t)
  const sibling = join(folder, 'other')
  await mkdir(sibling)
  const claude = await config('claude')
  delete claude.hooks.PostModelSwitch
  claude.hooks.SessionStart.push(structuredClone(claude.hooks.SessionStart[0]))
  claude.hooks.Stop[0].matcher = secret
  await install('claude', claude)
  await install('codex', await hookConfig(sibling, 'codex'))
  const copilot = await config('copilot')
  copilot.hooks.notification[0].matcher = secret
  copilot.hooks.sessionStart[0].args[0] = '/private/' + secret + '/observer/capture.mjs'
  await install('copilot', copilot)
  const [a, b, c] = JSON.parse(run(args)).checkouts[0].hosts.map((r) => r.file)
  assert.deepEqual(a.missing, ['PostModelSwitch'])
  assert.deepEqual(a.changed, ['Stop'])
  assert.deepEqual(a.duplicates, ['SessionStart'])
  assert.equal(a.state, 'review')
  assert.equal(a.otherCheckout, undefined)
  assert.equal(b.matched, 0)
  assert.deepEqual(b.changed, Object.keys((await hookConfig(project, 'codex')).hooks))
  assert.equal(b.otherCheckout, true)
  assert.deepEqual(c.changed, ['sessionStart', 'notification'])
  assert.equal(c.otherCheckout, undefined)
  assert.match(run(['--check-files']), /duplicates · SessionStart/)
})

test('copied previews flag only the affected checkout, even alongside valid entries', async (t) => {
  const { project, folder, install } = await fixture(t)
  const sibling = join(folder, 'child-private')
  await mkdir(sibling)
  for (const host of Object.keys(hookFiles)) {
    const preview = await hookConfig(project, host, { interrupt: host === 'claude' })
    await install(host, preview)
    if (host === 'copilot') {
      const local = await hookConfig(sibling, host)
      local.hooks.sessionStart.push(preview.hooks.sessionStart[0])
      preview.hooks = local.hooks
    }
    const file = join(sibling, hookFiles[host])
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, raw(preview))
  }
  const data = await diagnose({ project, linked: true, checkFiles: true }, async () => [
    { path: project },
    { path: sibling },
  ])
  const [current, linked] = data.checkouts
  assert.ok(current.hosts.every(({ file }) => file.state === 'match' && !file.otherCheckout))
  assert.ok(linked.hosts.every(({ file }) => file.state === 'review' && file.otherCheckout))
  const copilot = linked.hosts.find(({ host }) => host === 'copilot').file
  assert.equal(copilot.matched, copilot.expected)
  assert.deepEqual(copilot.duplicates, ['sessionStart'])
  assert.match(describe(data), /Worktree 1[\s\S]+different checkout key/)
  assert.doesNotMatch(describe(data) + raw(data), /child-private|sensitive-project|[a-f0-9]{24}/)
})

test('custom commands, invalid keys and changed group filters get only generic review', async (t) => {
  const { run, folder, install } = await fixture(t)
  for (const host of Object.keys(hookFiles)) {
    const preview = await hookConfig(folder, host)
    const group = preview.hooks.SessionStart ?? preview.hooks.sessionStart
    if (host === 'codex') group[0].hooks[0].command += ' ' + secret
    if (host === 'claude') group[0].matcher = secret
    if (host === 'copilot') group[0].args[2] = secret
    await install(host, {
      ...preview,
      hooks: { [host === 'copilot' ? 'sessionStart' : 'SessionStart']: group },
    })
  }
  const { hosts } = JSON.parse(run(args)).checkouts[0]
  assert.ok(hosts.every(({ file }) => file.state === 'review' && !file.otherCheckout))
})

test('invalid and oversized local files are skipped without exposing their content', async (t) => {
  const { run, install } = await fixture(t)
  await install('codex', '{"secret":"' + secret + '"')
  await install('copilot', { version: 99, hooks: {} })
  await install('claude', secret.repeat(20000))
  const report = () => JSON.parse(run(args)).checkouts[0].hosts.map(({ file }) => file.state)
  assert.deepEqual(report(), ['skipped', 'invalid', 'version'])
  await install('codex', { hooks: { SessionStart: [{}] } })
  await install('claude', { hooks: { Stop: [{ hooks: [{ command: secret }] }] } })
  assert.deepEqual(report(), ['partial', 'invalid', 'version'])
  await install('codex', { hooks: null })
  await install('claude', { hooks: { SessionStart: null } })
  assert.deepEqual(report(), ['invalid', 'invalid', 'version'])
})

test('doctor recognizes either side of an incomplete opt-in Claude interrupt setup', async (t) => {
  const { config, project, install, run } = await fixture(t)
  const inspect = async (data) => {
    await install('claude', data)
    return JSON.parse(run([...args, '--host', 'claude'])).checkouts[0].hosts[0].file
  }
  const normal = await config('claude')
  const optional = await hookConfig(project, 'claude', { interrupt: true })
  assert.equal((await inspect(normal)).interrupt, undefined)
  normal.hooks.Interrupt = optional.hooks.Interrupt
  const partial = await inspect(normal)
  assert.equal(partial.interrupt, 'partial')
  assert.ok(partial.changed.includes('PermissionRequest'))
  assert.match(run(['--check-files', '--host', 'claude']), /Interrupt preview incomplete/)
  const complete = await inspect(optional)
  assert.equal(complete.interrupt, 'match')
  assert.equal(complete.state, 'match')
  delete optional.hooks.Interrupt
  const missing = await inspect(optional)
  assert.equal(missing.interrupt, 'partial')
  assert.deepEqual(missing.missing, ['Interrupt'])
})

test('a redirected settings folder is never treated as a local hook file', async (t) => {
  const { run, project, folder } = await fixture(t)
  const outside = join(folder, 'child-private')
  const local = join(project, '.codex')
  await mkdir(outside)
  await writeFile(join(outside, 'hooks.json'), '{}')
  try {
    await symlink(outside, local, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('Link creation is restricted in this environment.')
    throw error
  }
  assert.equal(JSON.parse(run([...args, '--host', 'codex'])).checkouts[0].hosts[0].file.state, 'skipped')
})

test('unavailable state stays distinct from absent signals and never gets repaired', async (t) => {
  const { home, run } = await fixture(t)
  await writeFile(home, secret)
  const result = JSON.parse(run(['--json']))
  assert.ok(result.checkouts[0].hosts.every((host) => host.delivery === 'offline'))
  assert.equal(await readFile(home, 'utf8'), secret)
})

test('evidence is checkout-specific, filtered to current HEAD and non-pruning even after expiry', async (t) => {
  const { project, folder, home } = await fixture(t)
  const sibling = join(folder, 'child-private')
  await mkdir(sibling)
  const key = await projectKey(project)
  const at = Date.now()
  const input = { session_id: secret, hook_event_name: 'SessionStart', cwd: project }
  await recordHook(key, 'codex', input, at - 400000)
  await recordHook(key, 'claude', input, at - 10000)
  await recordHook(await projectKey(sibling), 'copilot', { ...input, cwd: sibling }, at - 3000)
  const dir = join(home, 'events', key)
  const expired = join(dir, '1000000000000-00000.jsonl')
  await writeFile(expired, secret)
  const linked = async (root) => {
    assert.equal(root, project)
    return [
      { path: project, since: at - 450000 },
      { path: sibling, since: at - 1000, row: { label: secret } },
      { row: { missing: true, label: secret } },
    ]
  }
  const data = await diagnose({ project, linked: true }, linked)
  assert.deepEqual(
    data.checkouts.map((t) => t.label),
    ['Current', 'Worktree 1', 'Worktree 2'],
  )
  assert.deepEqual(
    data.checkouts[0].hosts.map((x) => x.delivery),
    ['recent', 'quiet', 'empty'],
  )
  assert.deepEqual(
    data.checkouts[1].hosts.map((x) => x.delivery),
    ['empty', 'empty', 'previous'],
  )
  assert.equal(data.checkouts[2].available, false)
  assert.ok(!JSON.stringify(data).includes(key))
  assert.ok(!describe(data).includes(secret))
  assert.equal(await readFile(expired, 'utf8'), secret)
  const one = await diagnose({ project }, () => assert.fail('linked lookup without --linked'))
  assert.equal(one.checkouts.length, 1)
})

test('linked option uses only saved checkout selection and handles missing worktree metadata', async (t) => {
  const { project, home, run } = await fixture(t)
  const dir = join(home, 'worktrees')
  await mkdir(dir, { recursive: true })
  await writeFile(
    join(dir, digest(project) + '.json'),
    JSON.stringify({ tickets: false, ids: [digest('unavailable')] }),
  )
  const result = JSON.parse(run([...args, '--linked']))
  assert.deepEqual(result.checkouts, [
    { label: 'Current', available: false },
    { label: 'Worktree 1', available: false },
  ])
  assert.equal(JSON.parse(run(args)).checkouts.length, 1)
})
