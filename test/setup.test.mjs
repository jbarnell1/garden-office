import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { link, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { allowScope, allowedProject, projectKey, scopeKeys } from '../observer/project.mjs'
import { readSettings, replaceSettings, settingsLocation } from '../observer/hook-file.mjs'
import { nodePath, stableNode } from '../observer/node-path.mjs'
import { decodeCommand, generated, hookConfig } from '../observer/handlers.mjs'
import { hookFiles } from '../public/host-files.js'
import { codexReader } from '../lib/codex.mjs'

const setup = fileURLToPath(new URL('../observer/setup.mjs', import.meta.url))
const doctor = fileURLToPath(new URL('../observer/doctor.mjs', import.meta.url))
const secret = 'unrelated-private-text'
const win = process.platform === 'win32'
const json = async (path) => JSON.parse(await readFile(path, 'utf8'))
const save = async (path, value) => {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  await writeFile(path, typeof value === 'string' ? value : JSON.stringify(value), { mode: 0o600 })
}

async function fixture(t, host = 'claude') {
  // A Windows sandbox may put ! in TEMP. Keep the real hook quoting
  // restrictions intact and use a disposable checkout-local path in that case.
  const temp = await realpath(tmpdir())
  const root = win && /[%!]/.test(temp) ? dirname(dirname(setup)) : temp
  const base = await mkdtemp(join(root, "garden's hook test-"))
  t.after(() => rm(base, { force: true, recursive: true }))
  const home = join(base, 'private state')
  const project = join(base, 'alpha')
  const other = join(base, 'beta')
  await Promise.all([mkdir(project), mkdir(other)])
  const env = {
    HOME: base,
    USERPROFILE: base,
    GARDEN_OFFICE_HOME: home,
    CLAUDE_CONFIG_DIR: join(base, 'agent settings'),
    CODEX_HOME: join(base, 'codex settings'),
    ...(win ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec } : {}),
  }
  const userFile =
    host === 'claude' ? join(env.CLAUDE_CONFIG_DIR, 'settings.json') : join(env.CODEX_HOME, 'hooks.json')
  const file = join(project, hookFiles[host])
  const command = (cli, args, status = 0) => {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: base,
      env,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 8000,
    })
    const output = result.stdout + result.stderr
    assert.equal(result.status, status, output)
    assert.ok(!output.includes(secret))
    return output
  }
  const run = (args, status) => command(setup, ['--host', host, ...args], status)
  const review = (args) => {
    const preview = run(args)
    const token = preview.match(/--apply ([0-9a-f]{64})/)?.[1]
    assert.ok(token, preview)
    return [...args, '--apply', token]
  }
  const inspect = (user = false, path = project) => {
    const output = command(doctor, [
      '--project',
      path,
      '--host',
      host,
      '--check-files',
      ...(user ? ['--user'] : []),
      '--json',
    ])
    assert.doesNotMatch(output, /[a-f0-9]{24}|private state|alpha|beta|node\.exe|capture\.mjs/)
    return JSON.parse(output).checkouts[0].hosts[0].file
  }
  const fire = (entry, cwd) => {
    const options = {
      cwd: base,
      env: { ...env, GARDEN_OFFICE_HOME: join(base, 'unrelated') },
      input: JSON.stringify({ cwd, hook_event_name: 'SessionStart', session_id: secret, prompt: secret }),
      windowsHide: true,
      encoding: 'utf8',
      timeout: 8000,
    }
    const result =
      host === 'claude'
        ? spawnSync(entry.command, entry.args, options)
        : spawnSync(entry.command, { ...options, shell: true })
    assert.equal(result.status, 0)
    assert.equal(result.stderr + result.stdout, '')
  }
  return { base, home, project, other, userFile, file, run, review, inspect, fire, command }
}

test('Homebrew aliases must resolve to exactly the current Node executable', () => {
  for (const path of [
    '/opt/homebrew/Cellar/node/24.1.0/bin/node',
    '/usr/local/Cellar/node@22/22.11.1_2/bin/node',
  ]) {
    const [prefix, formula] = path.split('/Cellar/')
    const preferred = prefix + '/opt/' + formula.split('/')[0] + '/bin/node'
    assert.equal(
      stableNode(path, () => path),
      preferred,
    )
    assert.equal(
      stableNode(path, (x) => (x === preferred ? 'other' : path)),
      prefix + '/bin/node',
    )
    assert.equal(
      stableNode(path, (x) => x),
      path,
    )
    assert.equal(
      stableNode(path, () => {
        throw Error()
      }),
      path,
    )
  }
  assert.equal(
    stableNode('/usr/bin/node', () => {
      throw Error()
    }),
    '/usr/bin/node',
  )
})

test('only canonical bounded allowlists are recognized and the closest project wins', async (t) => {
  const f = await fixture(t)
  const inner = join(f.project, 'inner')
  await mkdir(inner)
  const here = await projectKey(f.project)
  const child = await projectKey(inner)
  const keys = scopeKeys(allowScope([here, child]))
  assert.equal(await allowedProject(keys, inner), child)
  assert.equal(await allowedProject(keys, f.project), here)
  const oversized = Array.from({ length: 65 }, (_, i) => i.toString(16).padStart(24, '0'))
  for (const invalid of [
    'allow-',
    allowScope([here, here]),
    'allow-' + keys.toReversed().join('-'),
    allowScope(oversized),
  ]) {
    assert.equal(scopeKeys(invalid), undefined)
  }
})

test('rechecks before publication and leaves settings edited by the host alone', async (t) => {
  const f = await fixture(t)
  const location = settingsLocation(f.project, 'claude', false)
  await save(f.file, { color: 'blue' })
  const before = await readSettings(location, true)
  await save(f.file, { color: 'green' })
  await assert.rejects(replaceSettings(location, before, '{}'), /Settings changed/)
  assert.deepEqual(await json(f.file), { color: 'green' })
  assert.deepEqual(await readdir(dirname(f.file)), [basename(f.file)])
})

test('the doctor also identifies a missing Copilot exec path without a user install', async (t) => {
  const f = await fixture(t, 'copilot')
  const config = await hookConfig(f.project, 'copilot')
  config.hooks.sessionStart[0].exec = join(f.base, 'missing', win ? 'node.exe' : 'node')
  await save(f.file, config)
  assert.equal(f.inspect().executable, 'missing')
})

for (const host of ['claude', 'codex']) {
  test(
    host + ' user install snapshots code, routes allowlisted folders only and reverses cleanly',
    async (t) => {
      const f = await fixture(t, host)
      const settings = {
        hooks: { Stop: [{ hooks: [{ type: 'command', command: secret }] }] },
        description: secret,
      }
      await save(f.userFile, settings)
      const args = [
        '--user',
        '--install',
        '--allow',
        f.project,
        '--allow',
        f.other,
        ...(host === 'claude' ? ['--interrupt'] : []),
      ]
      const apply = f.review(args)
      assert.ok(!existsSync(f.home))
      assert.deepEqual(await json(f.userFile), settings)
      assert.match(f.run(apply), /Applied/)
      assert.match(f.run(args), /No changes/)
      const installed = await json(f.userFile)
      const entry = installed.hooks.SessionStart[0].hooks[0]
      const data = decodeCommand(host, entry)
      assert.equal(data.node, nodePath())
      assert.ok(data.path.startsWith(join(f.home, 'hooks')))
      assert.deepEqual(scopeKeys(data.scope), [await projectKey(f.project), await projectKey(f.other)].sort())
      assert.ok(!JSON.stringify(installed).includes(basename(f.project)))
      assert.deepEqual(installed.hooks.Stop[0], settings.hooks.Stop[0])
      assert.equal(f.inspect().state, 'absent')
      const current = f.inspect(true)
      assert.equal(current.state, 'match')
      assert.equal(current.allowed, true)
      assert.equal(current.pinned, 'current')
      if (host === 'claude') assert.equal(current.interrupt, 'match')
      const nested = join(f.project, 'nested')
      const child = join(f.project, 'child')
      await mkdir(nested)
      await mkdir(child)
      await writeFile(join(nested, '.git'), 'worktree')
      for (const disallowed of [nested, f.base, 'relative', undefined]) f.fire(entry, disallowed)
      assert.ok(!existsSync(join(f.home, 'events')))
      assert.equal(f.inspect(true, nested).allowed, false)
      f.fire(entry, child)
      f.fire(entry, f.other)
      assert.deepEqual((await readdir(join(f.home, 'events'))).sort(), scopeKeys(data.scope))
      for (const key of scopeKeys(data.scope)) {
        const dir = join(f.home, 'events', key)
        const row = await readFile(join(dir, (await readdir(dir))[0]), 'utf8')
        assert.equal(JSON.parse(row).host, host)
        assert.ok(!row.includes(secret))
      }
      assert.ok(!existsSync(join(f.base, 'unrelated')))
      const one = ['--user', '--install', '--allow', f.project]
      f.run(f.review(one))
      assert.equal(f.inspect(true, f.other).allowed, false)
      f.run(f.review(['--user', '--uninstall']))
      assert.deepEqual(await json(f.userFile), settings)
      assert.ok(existsSync(data.path))
      assert.match(f.run(['--user', '--uninstall']), /No changes/)
    },
  )

  test(
    host + ' local migration detects a missing executable and verifies the full pinned runtime',
    async (t) => {
      const f = await fixture(t, host)
      const missing = join(f.base, 'removed', win ? 'node.exe' : 'node')
      const legacy = generated(host, await projectKey(f.project), { node: missing })
      const unrelated = { command: secret, type: 'command' }
      legacy.hooks.SessionStart[0].hooks.unshift(unrelated)
      await save(f.file, legacy)
      assert.equal(f.inspect().executable, 'missing')
      const args = ['--project', f.project, '--install', '--pin']
      f.run(f.review(args))
      const current = f.inspect()
      assert.equal(current.state, 'match')
      assert.equal(current.pinned, 'current')
      const contents = await json(f.file)
      const [extra, entry] = contents.hooks.SessionStart[0].hooks
      assert.deepEqual(extra, unrelated)
      const data = decodeCommand(host, entry)
      const dependency = join(dirname(data.path), 'events.mjs')
      await writeFile(dependency, 'throw Error("must never execute")')
      assert.equal(f.inspect().pinned, 'drift')
      assert.equal(f.inspect().state, 'review')
      f.run(args, 1)
      assert.equal(await readFile(dependency, 'utf8'), 'throw Error("must never execute")')
      await rm(dependency)
      assert.equal(f.inspect().pinned, 'missing')
      f.run(f.review(['--project', f.project, '--uninstall']))
      assert.deepEqual(await json(f.file), { hooks: { SessionStart: [{ hooks: [unrelated] }] } })
    },
  )
}

test('the review digest binds current settings, selected paths and action, never opens project settings by default', async (t) => {
  const f = await fixture(t)
  const args = ['--project', f.project, '--install']
  const apply = f.review(args)
  assert.ok(!existsSync(dirname(f.file)))
  const settings = { env: { key: secret } }
  await save(f.file, settings)
  f.run(apply, 1)
  assert.deepEqual(await json(f.file), settings)
  const fresh = f.review(args)
  f.run([...fresh, '--pin'], 1)
  assert.deepEqual(await json(f.file), settings)
  assert.ok(!existsSync(f.home))
  f.run(fresh)
  assert.deepEqual(await json(f.file), { ...settings, ...(await hookConfig(f.project, 'claude')) })
  assert.ok(!existsSync(f.home))
  const user = f.review(['--user', '--install', '--allow', f.project])
  f.run([...user, '--allow', f.other], 1)
  assert.ok(!existsSync(f.userFile))
  f.run(user)
  assert.equal(f.inspect(true).allowed, true)
  f.run(f.review(['--project', f.project, '--uninstall']))
  assert.deepEqual(await json(f.file), settings)
  assert.equal(f.inspect(true).allowed, true)
})

test('unsupported, ambiguous and unreviewed writes are rejected', async (t) => {
  const f = await fixture(t)
  for (const args of [
    ['--user', '--install'],
    ['--user', '--allow', f.other],
    ['--project', f.project, '--user', '--install', '--allow', f.other],
    ['--project', f.project, '--clear', '--install'],
    ['--project', f.project, '--apply', 'bad'],
    ['--user', '--install', '--allow', f.other, '--allow', f.other],
    ['--user', '--install', '--allow', '.'],
    ['--user', '--install', '--allow', f.base],
    ['--user', '--install', '--allow', f.project, '--apply', '0'.repeat(64)],
    ['--project', f.project, '--install', '--uninstall'],
    ['--project', f.project, '--install', '--install'],
  ])
    f.run(args, 1)
  f.command(setup, ['--host', 'copilot', '--user', '--install', '--allow', f.other], 1)
  f.command(doctor, ['--user', '--host', 'claude', '--project', f.project], 2)
  f.command(doctor, ['--user', '--check-files', '--project', f.project], 2)
  assert.ok(!existsSync(f.userFile))
  assert.ok(!existsSync(f.file))
  assert.ok(!existsSync(f.home))
})

test('non-round-trippable JSON, foreign checkouts and custom matchers are never edited', async (t) => {
  const f = await fixture(t)
  const custom = await hookConfig(f.project, 'claude')
  custom.hooks.SessionStart[0].matcher = secret
  for (const value of [
    custom,
    await hookConfig(f.other, 'claude'),
    '{"key":1,"k\\u0065y":2}',
    '{"x":9007199254740993}',
    '{"hooks":null}',
    '{invalid',
    secret.repeat(20000),
  ]) {
    await save(f.file, value)
    const old = await readFile(f.file)
    for (const action of ['--install', '--uninstall']) f.run(['--project', f.project, action], 1)
    assert.deepEqual(await readFile(f.file), old)
  }
})

test('a hard-linked file is never edited', async (t) => {
  const f = await fixture(t)
  await save(f.file, '{}')
  try {
    await link(f.file, join(f.base, 'elsewhere'))
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('Hard link creation unavailable')
    throw error
  }
  f.run(['--project', f.project, '--install'], 1)
  assert.equal(f.inspect().state, 'skipped')
})

test('a redirected settings folder cannot be installed into even after review', async (t) => {
  const f = await fixture(t, 'codex')
  const apply = f.review(['--user', '--install', '--allow', f.project])
  try {
    await symlink(f.other, dirname(f.userFile), win ? 'junction' : 'dir')
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('Link creation unavailable')
    throw error
  }
  f.run(apply, 1)
  assert.deepEqual(await readdir(f.other), [])
  assert.ok(!existsSync(f.home))
})

test('Codex registration recognizes only exact, validated pinned commands in the selected checkout', async (t) => {
  const f = await fixture(t, 'codex')
  const old = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = f.home
  t.after(() => {
    if (old === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = old
  })
  f.run(f.review(['--user', '--install', '--allow', f.project]))
  const { command } = (await json(f.userFile)).hooks.SessionStart[0].hooks[0]
  const path = decodeCommand('codex', { command }).path
  const key = await projectKey(f.project)
  const local = generated('codex', key, { path }).hooks.SessionStart[0].hooks[0].command
  const match = async (cwd) => {
    const hook = (eventName, command) => ({ eventName, command, timeoutSec: 3, async: true, enabled: true })
    const hooks = [
      hook('sessionStart', command),
      hook('sessionStart', local),
      hook('stop', command + ' ' + secret),
      hook(
        'preToolUse',
        generated('codex', key, { path: join(f.base, 'fake', 'observer', 'capture.mjs') }).hooks
          .SessionStart[0].hooks[0].command,
      ),
      hook('postToolUse', generated('codex', 'allow-' + key).hooks.SessionStart[0].hooks[0].command),
      hook(
        'permissionRequest',
        generated('codex', key, { path, node: join(f.base, win ? 'node.exe' : 'node') }).hooks.SessionStart[0]
          .hooks[0].command,
      ),
    ]
    const reader = codexReader(
      { binary: process.execPath, inspect: async () => ({ threads: [], hooks: [{ cwd, hooks }] }) },
      { sources: async () => [{ path: cwd }] },
    )
    try {
      const data = await reader.snapshot(true)
      assert.doesNotMatch(JSON.stringify(data), /capture\.mjs|unrelated-private-text|[a-f0-9]{24}/)
      return data.hooks
    } finally {
      reader.close()
    }
  }
  const accepted = await match(f.project)
  assert.equal(accepted.found, 1)
  assert.equal(accepted.repeated, 1)
  assert.equal((await match(f.other)).found, 0)
  await writeFile(path, 'throw Error("must not run")')
  assert.equal((await match(f.project)).found, 0)
})
