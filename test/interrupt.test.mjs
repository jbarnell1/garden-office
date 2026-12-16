import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hookConfig, readEvents, recordHook } from '../observer/index.mjs'
import { fromHook, fromDisk, isOpaque, digest } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { eventLabel } from '../public/journal.js'
import { roster } from '../public/roster.js'
import { returnStory } from '../public/return-story.js'
import { chimeFor } from '../public/chimes.js'

const enabled = { interrupt: true }
const session_id = 'private-actor'
const prompt_id = 'b903fe06-bf2e-4467-8019-37ef142c49ca'
const next = '3b817431-42d3-4988-9c67-ffafa3147ea4'
const input = { session_id, prompt_id, prompt: 'secret', transcript_path: 'hidden' }
const stopped = {
  ...input,
  hook_event_name: 'Interrupt',
  source: 'user',
  reason: 'permission_denied',
  via: 'terminal',
}
const setup = fileURLToPath(new URL('../observer/setup.mjs', import.meta.url))
const now = Date.now()
const timeout = 5000
const run = (command, args, env, data) =>
  spawnSync(command, args, {
    env,
    input: data && JSON.stringify(data),
    windowsHide: true,
    encoding: 'utf8',
    timeout,
  })

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'garden-interrupt-'))
  const root = join(dir, 'parent')
  const home = join(dir, 'state')
  await mkdir(root)
  const old = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  t.after(async () => {
    if (old === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = old
    await rm(dir, { recursive: true, force: true })
  })
  const env = { GARDEN_OFFICE_HOME: home, CLAUDE_CODE_SESSION_ID: session_id }
  for (const key of ['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT'])
    if (process.env[key]) env[key] = process.env[key]
  const project = await projectKey(root)
  const send = (name, delta, patch = {}, options = enabled) =>
    recordHook(
      project,
      'claude',
      { ...input, cwd: root, hook_event_name: name, ...patch },
      now + delta,
      options,
    )
  return { root, project, home, send, env, dir, events: () => readEvents(root) }
}

test('separate preview changes only eligible Claude handlers and emits no host output', async (t) => {
  const { root, project, home, env, events } = await fixture(t)
  const original = await hookConfig(root, 'claude')
  const args = [setup, '--project', root, '--host', 'claude', '--interrupt']
  const result = run(process.execPath, args, env)
  assert.equal(result.status, 0)
  assert.match(result.stderr, /private turn fingerprint/)
  const preview = JSON.parse(result.stdout)
  assert.deepEqual(preview, await hookConfig(root, 'claude', enabled))
  assert.ok(!original.hooks.Interrupt)
  const handler = (name) => preview.hooks[name][0].hooks[0]
  for (const [name, groups] of Object.entries(original.hooks)) {
    const prior = groups[0].hooks[0]
    if (['UserPromptSubmit', 'PermissionRequest', 'PreToolUse', 'PostToolUse', 'Notification'].includes(name))
      assert.deepEqual(handler(name), { ...prior, args: [...prior.args, '--interrupt'] })
    else assert.deepEqual(handler(name), prior)
  }
  assert.equal(handler('Interrupt').async, undefined)
  assert.equal(handler('Interrupt').timeout, 1)
  assert.equal(handler('Interrupt').args.at(-1), '--interrupt')
  assert.deepEqual(await readdir(root), [])
  for (const flags of [['--clear'], ['--host', 'copilot'], ['--host', 'codex']])
    assert.notEqual(run(process.execPath, [setup, '--project', root, ...flags, '--interrupt'], env).status, 0)
  const launch = (payload, action = handler(payload.hook_event_name)) => {
    const r = run(action.command, action.args, env, { ...input, ...payload, cwd: root })
    assert.equal(r.status, 0)
    assert.equal(r.stdout + r.stderr, '')
  }
  launch({ hook_event_name: 'PermissionRequest' })
  const pending = roster(await events(), {})
  assert.equal(pending[0].type, 'waiting')
  launch(stopped)
  launch(stopped)
  launch({ hook_event_name: 'Notification', notification_type: 'permission_prompt' })
  const history = await events()
  const signals = roster(history, {})
  assert.equal(history.length, 2)
  assert.equal(signals[0].type, 'idle')
  assert.equal(eventLabel(history.at(-1)), 'Turn interrupted')
  assert.equal(chimeFor(pending, signals, { stops: true }), undefined)
  assert.equal(chimeFor(pending, [{ ...signals[0], history: [{ type: 'idle' }] }], { stops: true }), 'stop')
  const story = returnStory({ events: history, sessions: signals, notes: [] })
  assert.deepEqual(story.needs, [])
  assert.deepEqual(story.moments, [])
  const folder = join(home, 'events', project)
  for (const file of await readdir(folder)) {
    const data = await readFile(join(folder, file), 'utf8')
    for (const text of [prompt_id, session_id, 'secret', 'hidden', 'permission_denied', 'terminal'])
      assert.ok(!data.includes(text))
  }
  for (const rows of [history, await readEvents(root, { targets: true, prune: false })])
    assert.ok(rows.every((e) => !Object.hasOwn(e, 'turn')))
})

test('missing identity, other hosts and helpers cannot cancel a Claude parent', () => {
  const key = digest('local')
  const emit = (patch = {}, host = 'claude', options = enabled) =>
    fromHook(key, host, { ...stopped, ...patch }, now, options)
  assert.equal(emit({}, 'claude', {}), undefined)
  assert.equal(emit({}, 'copilot'), undefined)
  assert.equal(emit({}, 'codex').type, 'idle')
  for (const patch of [
    { agent_id: 'child' },
    { prompt_id: null },
    { prompt_id: 'secret' },
    { source: 'unknown' },
    { reason: 'unknown' },
  ])
    assert.equal(emit(patch), undefined)
  const marker = emit()
  assert.ok(isOpaque(marker.turn))
  assert.notEqual(marker.turn, emit({ session_id: 'sibling' }).turn)
  assert.notEqual(marker.turn, fromHook(digest('other'), 'claude', stopped, now, enabled).turn)
  assert.equal(emit({ hook_event_name: 'PermissionRequest' }, 'claude', {}).turn, undefined)
  assert.equal(emit({ hook_event_name: 'PreToolUse', agent_id: 'child' }).turn, undefined)
  assert.equal(emit({ hook_event_name: 'SessionStart' }).turn, undefined)
  for (const patch of [{ turn: undefined }, { agent: key }, { host: 'codex' }])
    assert.equal(fromDisk({ ...marker, ...patch }), undefined)
})

test('a delayed interrupt cannot close a newer request, child or another checkout', async (t) => {
  const { root, project, dir, send, events } = await fixture(t)
  await send('PermissionRequest', -100)
  await send('PermissionRequest', -85, { agent_id: 'helper' })
  await send('PermissionRequest', -80, { session_id: 'another' })
  await send('Interrupt', -50, stopped)
  // Simulate a slower file append from a newer prompt that started first.
  await send('Notification', -60, { notification_type: 'permission_prompt', prompt_id: next })
  // An old notification can also arrive after the interrupt. It must
  // not replace the newer prompt or prevent cancelling that prompt.
  await send('Notification', -45, { notification_type: 'agent_needs_input' })
  const sibling = join(dir, 'other')
  await mkdir(sibling)
  await recordHook(
    await projectKey(sibling),
    'claude',
    { ...input, cwd: sibling, hook_event_name: 'PermissionRequest' },
    now - 75,
    enabled,
  )
  await recordHook(project, 'codex', { ...input, cwd: root, hook_event_name: 'PermissionRequest' }, now - 40)
  const before = await events()
  assert.equal(
    before.some((e) => e.at === now - 45),
    false,
  )
  assert.equal(roster(before, {}, now).filter((p) => p.type === 'waiting').length, 4)
  await send('Interrupt', -20, { ...stopped, prompt_id: next, source: 'system', reason: 'stop' })
  const after = roster(await events(), {}, now)
  assert.equal(after.filter((p) => p.type === 'waiting').length, 3)
  assert.equal(after.find((p) => p.parent).type, 'waiting')
  assert.equal(roster(await readEvents(sibling), {}, now)[0].type, 'waiting')
  await send('PermissionRequest', -10, { prompt_id: '683ac42b-e2f6-415e-8871-b06ab7fc7b7c' })
  assert.equal(roster(await events(), {}, now).filter((p) => p.type === 'waiting').length, 4)
})

test('partial setup, stale or orphan interrupts never clear unverified activity or revive a finished desk', async (t) => {
  const { send, events } = await fixture(t)
  await send('Interrupt', -80, stopped)
  assert.deepEqual(await events(), [])
  await send('PermissionRequest', -60, { prompt_id: next }, {})
  await send('Interrupt', -50, { ...stopped, prompt_id: next })
  assert.deepEqual(
    (await events()).map((e) => e.type),
    ['waiting'],
  )
  await send('SessionEnd', -30)
  await send('Interrupt', -20, { ...stopped, prompt_id: '5db9631e-f626-437a-83e9-89f5774b843d' })
  assert.deepEqual(
    (await events()).map((e) => e.type),
    ['waiting', 'end'],
  )
})

test('an explicit interruption cancels current work and ignores only late signals for its own prompt', async (t) => {
  const { send, events } = await fixture(t)
  await send('UserPromptSubmit', -50)
  await send('Interrupt', -40, { ...stopped, reason: 'rewind' })
  await send('PermissionRequest', -30)
  await send('PostModelSwitch', -25, { to_model: 'claude-sonnet-5' })
  await send('PreToolUse', -20, { tool_name: 'Write', prompt_id: next })
  const signals = await events()
  assert.deepEqual(
    signals.map((e) => e.type),
    ['working', 'idle', 'write'],
  )
  assert.equal(signals[1].interrupted, true)
  assert.equal(roster(signals, {}, now)[0].model, 'claude-sonnet-5')
})
