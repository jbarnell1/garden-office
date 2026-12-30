import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createProjectCommand } from '../editors/vscode/extension.cjs'
import { stageDesktop, verifyDesktop } from './desktop-payload.mjs'

// Exercise the real VS Code extension and its native package checks without
// installing anything, opening a GUI or launching the supplied executable.
export async function previewLaunch(exe, folder) {
  const file = (fsPath) => ({ scheme: 'file', fsPath })
  let preview, error
  const command = createProjectCommand(
    {
      UIKind: { Desktop: 1 },
      env: { uiKind: 1 },
      Uri: { file },
      workspace: { isTrusted: true, workspaceFolders: [{ uri: file(folder) }] },
      window: {
        showOpenDialog: async () => [file(exe)],
        showWarningMessage: async (_, details, cancel, open) => {
          assert.equal(details.modal, true)
          assert.ok(details.detail.includes(folder) && details.detail.includes(exe))
          assert.equal(cancel.isCloseAffordance, true)
          return open
        },
        showErrorMessage: async (message) => {
          error = message
        },
      },
    },
    'win32',
    (bin, args, options) => {
      preview = { bin, args, options }
      const child = new EventEmitter()
      child.unref = () => {}
      queueMicrotask(() => child.emit('spawn'))
      return child
    },
  )
  await command()
  assert.ok(preview, error)
  assert.equal(preview.bin, exe)
  assert.deepEqual(preview.args, ['--project', folder])
  assert.equal(preview.options.cwd, dirname(exe))
  assert.equal(preview.options.shell, false)
  assert.equal(Object.hasOwn(preview.options.env, 'NODE_OPTIONS'), false)
  return preview
}

export async function verifyLauncher(exe) {
  const folder = await realpath(await mkdtemp(join(tmpdir(), 'garden editor test ')))
  try {
    await previewLaunch(await realpath(exe), folder)
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 3 })
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length > 3) throw Error('Supply a single Garden Office.exe path or no arguments.')
  const temp = process.argv[2] ? undefined : await mkdtemp(join(tmpdir(), 'garden windows staging '))
  try {
    const exe = temp ? undefined : resolve(process.argv[2])
    const payload = join(temp ?? dirname(exe), 'resources', 'app')
    if (temp) await stageDesktop(payload)
    const count = await verifyDesktop(payload, !temp)
    console.log('Verified ' + count + ' runtime files, local viewer and isolated hook delivery.')
    if (exe) {
      await verifyLauncher(exe)
      console.log('Verified VS Code handoff against the supplied package without opening it.')
    } else console.log('Source preflight only. Run npm run windows:build on Windows.')
  } finally {
    if (temp) await rm(temp, { recursive: true, force: true, maxRetries: 3 })
  }
}
