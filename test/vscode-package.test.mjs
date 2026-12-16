import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { standardCli } from '../scripts/check-vsix.mjs'
import { checkArchiveRows } from '../scripts/desktop-integrity.mjs'

async function temp(t) {
  const path = await realpath(await mkdtemp(join(tmpdir(), 'garden vsix fixture ')))
  t.after(() => rm(path, { recursive: true, force: true, maxRetries: 3 }))
  return path
}

test('a VSIX can contain top-level metadata but no unlisted files, links or alternate paths', () => {
  const names = ['[Content_Types].xml', 'extension.vsixmanifest', 'extension/package.json']
  const rows = names.map((name) => [name, '-'])
  const details = names.map((name) => '- meta ' + name)
  checkArchiveRows('', rows, names, details)
  for (const unexpected of ['extension/main.js', '../profile/settings.json', 'extension/../manifest', '.env'])
    assert.throws(
      () => checkArchiveRows('', rows, [...names, unexpected], [...details, '- meta ' + unexpected]),
      /Unexpected/,
    )
  assert.throws(
    () =>
      checkArchiveRows(
        '',
        rows,
        names,
        details.map((line) => 'l' + line.slice(1)),
      ),
    /entry type/,
  )
})

for (const platform of ['win32', 'darwin']) {
  test('portable ' + platform + ' installation is refused before starting a CLI', async (t) => {
    const home = await temp(t)
    const mac = platform === 'darwin'
    const root = join(home, mac ? 'Visual Studio Code.app' : 'Microsoft VS Code')
    const command = join(root, mac ? 'Contents/Resources/app/bin/code' : 'bin/code.cmd')
    await mkdir(dirname(command), { recursive: true })
    await writeFile(command, 'fixture only')
    assert.equal(await standardCli(command, platform), command)
    await mkdir(mac ? join(home, 'code-portable-data') : join(root, 'data'))
    await assert.rejects(standardCli(command, platform), /Portable/)
  })
}

test('the staged entry registers exactly the advertised command in a simulated extension host', async (t) => {
  const home = await temp(t)
  const source = new URL('../editors/vscode/', import.meta.url)
  const manifest = JSON.parse(await readFile(new URL('package.json', source), 'utf8'))
  for (const file of ['extension.cjs', 'local.cjs']) await copyFile(new URL(file, source), join(home, file))
  const host = join(home, 'node_modules', 'vscode')
  await mkdir(host, { recursive: true })
  await writeFile(
    join(host, 'index.js'),
    'exports.commands = { registerCommand(id, handler) { return {id,handler} } }',
  )
  const extension = createRequire(join(home, 'host.cjs'))(manifest.main)
  const context = { subscriptions: [] }
  extension.activate(context)
  assert.deepEqual(
    context.subscriptions.map((s) => s.id),
    manifest.contributes.commands.map((c) => c.command),
  )
  assert.equal(typeof context.subscriptions[0].handler, 'function')
})
