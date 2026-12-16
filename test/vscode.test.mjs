import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { appendFile, link, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createProjectCommand } from '../editors/vscode/extension.cjs'

const read = (path) => readFile(new URL('../editors/vscode/' + path, import.meta.url), 'utf8')
const uri = (path) => ({ scheme: 'file', fsPath: path, authority: '', query: '', fragment: '' })
const folder = (path) => ({ uri: uri(path), name: 'ignored $(terminal)' })
const spec = {
  name: 'garden-office',
  productName: 'Garden Office',
  type: 'module',
  main: 'desktop/main.mjs',
}

// No VS Code installation, desktop app or operating system process is needed.
async function fixture(t, platform = 'win32') {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'garden-editor-')))
  t.after(() => rm(base, { recursive: true, force: true }))
  const project = join(base, 'Project with & $(symbols)')
  const other = join(base, 'Other', 'Project with & $(symbols)')
  const mac = platform === 'darwin'
  const install = join(base, 'Applications', mac ? 'Garden Office.app' : 'Garden Office')
  const app = join(install, mac ? 'Contents/Resources' : 'resources', 'app')
  const binary = mac
    ? join(install, 'Contents', 'MacOS', 'Garden Office')
    : join(install, 'Garden Office.exe')
  const selection = mac ? install : binary
  const manifest = join(app, 'package.json')
  await mkdir(project)
  await mkdir(other, { recursive: true })
  await mkdir(join(app, 'desktop'), { recursive: true })
  if (mac) await mkdir(dirname(binary))
  await writeFile(binary, mac ? Buffer.from('cffaedfe', 'hex') : 'MZ\\x00\\x00')
  await writeFile(manifest, JSON.stringify(spec))
  await writeFile(join(app, 'desktop', 'main.mjs'), '// fixture, never executed')
  const calls = { pick: 0, dialog: 0, confirmation: 0, opened: [], errors: [], unref: 0 }
  const window = {
    async showOpenDialog(options) {
      assert.equal(options.canSelectMany, false)
      calls.dialog++
      return [uri(selection)]
    },
    async showQuickPick(options) {
      calls.pick++
      assert.deepEqual(
        options.map((o) => o.detail),
        [project, other],
      )
      assert.ok(options.every((o) => !o.label.includes('ignored')))
      return options[1]
    },
    async showWarningMessage(message, options, cancel, open) {
      assert.equal(options.modal, true)
      assert.equal(cancel.isCloseAffordance, true)
      assert.ok(options.detail.includes(binary))
      calls.confirmation++
      calls.review = options.detail
      return open
    },
    async showErrorMessage(message) {
      calls.errors.push(message)
    },
    async showInformationMessage(message) {
      calls.errors.push(message)
    },
  }
  const workspace = { isTrusted: true, workspaceFolders: [folder(project)] }
  const api = { window, workspace, env: { uiKind: 1 }, UIKind: { Desktop: 1 }, Uri: { file: uri } }
  function run(bin, args, options) {
    calls.opened.push({ bin, args, options })
    const child = new EventEmitter()
    child.unref = () => calls.unref++
    queueMicrotask(() => child.emit('spawn'))
    return child
  }
  const invoke = createProjectCommand(api, platform, run)
  return { base, project, other, app, binary, selection, manifest, calls, window, workspace, api, invoke }
}

test('editor extension is a single manual UI command with no settings or runtime dependencies', async () => {
  const pkg = JSON.parse(await read('package.json'))
  assert.deepEqual(pkg.extensionKind, ['ui'])
  assert.deepEqual(pkg.capabilities, {
    untrustedWorkspaces: { supported: false },
    virtualWorkspaces: { supported: false },
  })
  assert.deepEqual(Object.keys(pkg.contributes), ['commands'])
  assert.equal(pkg.contributes.commands.length, 1)
  assert.equal(pkg.contributes.commands[0].command, 'gardenOffice.openProject')
  assert.equal(pkg.activationEvents, undefined)
  assert.equal(pkg.dependencies, undefined)
  assert.equal(pkg.scripts, undefined)
  assert.equal((await read('LICENSE')).trim(), (await read('../../LICENSE')).trim())
})

for (const platform of ['win32', 'darwin']) {
  test('only the selected local root and --project reach the ' + platform + ' application', async (t) => {
    const { invoke, project, other, workspace, binary, calls } = await fixture(t, platform)
    workspace.workspaceFolders.push(folder(other))
    workspace.workspaceFile = { scheme: 'untitled' }
    await invoke()
    assert.equal(calls.opened.length, 1)
    assert.equal(calls.pick, 1)
    assert.ok(calls.review.includes(other))
    assert.ok(!calls.review.includes(project))
    const { bin, args, options } = calls.opened[0]
    assert.equal(bin, binary)
    assert.equal(options.cwd, dirname(binary))
    assert.equal(options.shell, false)
    assert.equal(options.stdio, 'ignore')
    assert.equal(options.detached, true)
    assert.deepEqual(args, ['--project', other])
    assert.equal(calls.unref, 1)
    for (const name of [
      'NODE_OPTIONS',
      'ELECTRON_RUN_AS_NODE',
      'GH_TOKEN',
      'OPENAI_API_KEY',
      'GARDEN_SEAT',
      'GARDEN_RETURN',
    ])
      assert.equal(Object.hasOwn(options.env, name), false)
    workspace.workspaceFolders = [folder(project)]
    await invoke()
    assert.equal(calls.dialog, 1)
    assert.equal(calls.confirmation, 2)
    assert.deepEqual(calls.opened[1].args, ['--project', project])
  })

  test('a moved ' + platform + ' app reopens the picker and still needs confirmation', async (t) => {
    const { invoke, base, window, binary, selection, calls } = await fixture(t, platform)
    await invoke()
    const moved = join(base, 'New location — 旅行')
    await rename(join(base, 'Applications'), moved)
    const relocate = (path) => path.replace(join(base, 'Applications'), moved)
    window.showOpenDialog = async () => {
      calls.dialog++
      return [uri(relocate(selection))]
    }
    window.showWarningMessage = async (_msg, options, cancel, open) => {
      assert.ok(options.detail.includes(relocate(binary)))
      return ++calls.confirmation === 2 ? cancel : open
    }
    await invoke()
    assert.deepEqual(calls.errors, [])
    assert.equal(calls.dialog, 2)
    assert.equal(calls.confirmation, 2)
    assert.equal(calls.opened.length, 1)
    await invoke()
    assert.equal(calls.dialog, 3)
    assert.equal(calls.confirmation, 3)
    assert.equal(calls.opened[1].bin, relocate(binary))
  })
}

test('workspace, command and folder inputs must all be trusted and local', async (t) => {
  const { api, invoke, workspace, calls, project } = await fixture(t)
  for (const arg of [false, undefined, {}, project, uri(project), '--codex', 'https://example.invalid'])
    await invoke(arg)
  workspace.isTrusted = false
  await invoke()
  workspace.isTrusted = true
  api.env.remoteName = 'ssh-remote'
  await invoke()
  delete api.env.remoteName
  api.env.uiKind = 2
  await invoke()
  api.env.uiKind = 1
  workspace.workspaceFile = { scheme: 'vscode-remote' }
  await invoke()
  delete workspace.workspaceFile
  workspace.workspaceFolders = []
  await invoke()
  for (const changes of [
    { scheme: 'untitled' },
    { scheme: 'vscode-remote' },
    { authority: 'remote' },
    { query: 'secret' },
    { fragment: 'token' },
    { fsPath: '\\\\machine\\share' },
    { fsPath: '--project' },
    { fsPath: project + '\nmalformed' },
    { fsPath: project + '\u202e' },
  ]) {
    workspace.workspaceFolders = [folder(project), { uri: { ...uri(project), ...changes } }]
    await invoke()
  }
  assert.equal(calls.pick + calls.dialog + calls.confirmation + calls.opened.length, 0)
})

test('no workspace app discovery, and only the packaged binary and expected entry point are accepted', async (t) => {
  const { invoke, window, workspace, manifest, selection, binary, app, calls, base, project } =
    await fixture(t)
  for (const path of [
    join(base, 'npx.cmd'),
    join(base, 'malicious.exe'),
    join(project, 'Garden Office.exe'),
    resolve('desktop/main.mjs'),
  ]) {
    window.showOpenDialog = async () => [uri(path)]
    await invoke()
  }
  window.showOpenDialog = async () => [uri(selection)]
  workspace.workspaceFolders = [folder(base)]
  await invoke()
  workspace.workspaceFolders = [folder(project)]
  await writeFile(manifest, JSON.stringify({ ...spec, main: 'other.mjs' }))
  await invoke()
  await writeFile(manifest, JSON.stringify(spec))
  await writeFile(binary, '#!/bin/sh')
  await invoke()
  await writeFile(binary, 'MZ00')
  await writeFile(app + '.asar', 'archive')
  await invoke()
  assert.equal(calls.confirmation + calls.opened.length, 0)
  assert.equal(calls.errors.length, 8)
})

test('a hardlink to a workspace binary cannot pass as an independent installation', async (t) => {
  const { invoke, binary, project, calls } = await fixture(t)
  try {
    await link(binary, join(project, 'program.exe'))
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) return t.skip('Hard links are unavailable here')
    throw error
  }
  await invoke()
  assert.equal(calls.confirmation + calls.opened.length, 0)
  assert.equal(calls.errors.length, 1)
})

test('choosing another installation repeats both the native picker and review', async (t) => {
  const { invoke, window, calls } = await fixture(t)
  let reviews = 0
  window.showWarningMessage = async (_msg, _opts, _cancel, open, choose) => (++reviews === 1 ? choose : open)
  await invoke()
  assert.equal(calls.dialog, 2)
  assert.equal(reviews, 2)
  assert.equal(calls.opened.length, 1)
})

test('canceling a picker or confirmation, including a reentrant attempt, leaves the workspace alone', async (t) => {
  const { invoke, window, workspace, other, selection, calls } = await fixture(t)
  workspace.workspaceFolders.push(folder(other))
  window.showQuickPick = async () => undefined
  await invoke()
  assert.equal(calls.dialog, 0)
  workspace.workspaceFolders.pop()
  window.showOpenDialog = async () => undefined
  await invoke()
  assert.equal(calls.confirmation, 0)
  window.showOpenDialog = async () => [uri(selection)]
  window.showWarningMessage = async (_msg, _opts, cancel) => {
    await invoke()
    return cancel
  }
  await invoke()
  assert.deepEqual(calls.errors, [])
  assert.deepEqual(calls.opened, [])
})

for (const changed of ['folder', 'trust', 'project', 'app']) {
  test('review expires if the ' + changed + ' changes before confirmation', async (t) => {
    const { invoke, other, workspace, project, window, calls, binary } = await fixture(t)
    window.showWarningMessage = async (_msg, _opts, _cancel, open) => {
      if (changed === 'folder') workspace.workspaceFolders = [folder(other)]
      if (changed === 'trust') workspace.isTrusted = false
      if (changed === 'project') {
        await rename(project, project + '.old')
        await mkdir(project)
      }
      if (changed === 'app') await appendFile(binary, 'new build')
      return open
    }
    await invoke()
    assert.deepEqual(calls.opened, [])
    assert.equal(calls.errors.length, 1)
    assert.ok(calls.errors.every((text) => !text.includes(project)))
  })
}

test('an unavailable executable reports a short error with no process output', async (t) => {
  const { api, calls } = await fixture(t)
  await createProjectCommand(api, 'win32', () => {
    const child = new EventEmitter()
    queueMicrotask(() => child.emit('error', new Error('private detail')))
    return child
  })()
  assert.equal(calls.errors.length, 1)
  assert.doesNotMatch(calls.errors[0], /private detail/)
  assert.equal(calls.unref, 0)
})
