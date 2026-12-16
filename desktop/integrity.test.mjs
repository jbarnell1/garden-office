import assert from 'node:assert/strict'
import { chmod, cp, link, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { checkArchiveRows, inspectPackage } from '../scripts/desktop-integrity.mjs'
import { isolatedProfile } from '../scripts/desktop-profile.mjs'

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'garden test '))
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  return dir
}

test('archive preflight requires a matching source entry and type before extraction', () => {
  const root = 'Garden Office.app'
  const rows = [
    ['', 'd'],
    ['Versions', 'd'],
    ['Versions/A', 'd'],
    ['Versions/Current', 'l', 'A'],
    ['Versions/A/Garden Office', '-', 'digest', true],
  ]
  const file = root + '/Versions/A/Garden Office'
  const symlink = root + '/Versions/Current'
  const names = [root + '/', symlink, file]
  const details = ['d meta ' + names[0], 'l meta ' + symlink + ' -> A', '- meta ' + file]
  const check = (paths = names, entries = details) => checkArchiveRows(root, rows, paths, entries)
  check()
  for (const extra of [
    '../outside',
    root + '/../outside',
    'C:\\app',
    '/absolute',
    root + '/private.env',
    symlink + '/payload',
    file,
  ]) {
    assert.throws(() => check([...names, extra], [...details, '- meta ' + extra]), /Unexpected or duplicate/)
  }
  assert.throws(() => check(names.slice(1), details), /Inconsistent/)
  assert.throws(() => check(names.slice(0, 2), details.slice(0, 2)), /Missing archived file/)
  assert.throws(
    () => check(names, [details[0], details[1], 'l meta ' + file + ' -> ../../outside']),
    /entry type/,
  )
  assert.throws(
    () => check(names, [details[0], 'l meta ' + symlink + ' -> ../../outside', details[2]]),
    /link changed/,
  )
  assert.throws(() => check([names[0], names[1], file + '/']), /trailing separator/)
})

test('application digest includes file contents, paths and executable mode', async (t) => {
  const dir = await temp(t)
  const source = join(dir, 'Garden Office.app')
  const copy = join(dir, 'copy')
  await mkdir(source)
  await writeFile(join(source, 'Garden Office'), 'entry', { mode: 0o700 })
  await cp(source, copy, { recursive: true })
  const original = (await inspectPackage(source)).hash
  assert.equal((await inspectPackage(copy)).hash, original)
  const file = join(copy, 'Garden Office')
  if (process.platform !== 'win32') {
    await chmod(file, 0o600)
    assert.notEqual((await inspectPackage(copy)).hash, original)
    await chmod(file, 0o700)
  }
  await writeFile(file, 'different')
  assert.notEqual((await inspectPackage(copy)).hash, original)
  await writeFile(file, 'entry')
  await mkdir(join(copy, 'extra'))
  assert.notEqual((await inspectPackage(copy)).hash, original)
})

test('application inspection rejects hard links', async (t) => {
  const dir = await temp(t)
  const file = join(dir, 'Garden Office')
  await writeFile(file, 'entry')
  try {
    await link(file, join(dir, 'alias'))
  } catch (error) {
    if (['EPERM', 'ENOTSUP', 'EACCES'].includes(error.code)) return t.skip('Filesystem prohibits hard links')
    throw error
  }
  await assert.rejects(inspectPackage(dir), /hard link/)
})

test('Mac framework links stay inside the bundle', { skip: process.platform !== 'darwin' }, async (t) => {
  const dir = await temp(t)
  const bundle = join(dir, 'Garden Office.app')
  const versions = join(bundle, 'Versions')
  await mkdir(join(versions, 'A'), { recursive: true })
  await symlink('A', join(versions, 'Current'))
  await symlink('Versions/Current', join(bundle, 'Framework'))
  const { rows } = await inspectPackage(bundle)
  assert.equal(rows.filter(([, type]) => type === 'l').length, 2)
  await symlink('../../outside', join(versions, 'Outside'))
  await assert.rejects(inspectPackage(bundle), /leaves bundle/)
})

test('diagnostic subprocesses use disposable host, cache and settings folders', async (t) => {
  const home = await temp(t)
  const env = await isolatedProfile(home)
  for (const key of ['HOME', 'USERPROFILE']) assert.equal(env[key], home)
  for (const key of ['CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'GH_CONFIG_DIR', 'APPDATA', 'LOCALAPPDATA', 'TMPDIR'])
    assert.equal(env[key], join(home, key))
  for (const key of ['NODE_OPTIONS', 'ELECTRON_RUN_AS_NODE', 'GIT_DIR', 'GITHUB_TOKEN', 'GARDEN_RETURN'])
    assert.equal(Object.hasOwn(env, key), false)
})
