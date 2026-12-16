import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { link, mkdir, mkdtemp, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../scripts/intake.mjs', import.meta.url))
const pin = 'a'.repeat(40)
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
function run(args, cwd) {
  const child = spawnSync(process.execPath, [script, ...args], {
    cwd,
    windowsHide: true,
    encoding: 'utf8',
    env: cwd ? { ...process.env, PATH: '' } : process.env,
  })
  assert.ifError(child.error)
  return child
}
function denied(child, message) {
  assert.equal(child.status, 1)
  assert.equal(child.stdout, '')
  assert.match(child.stderr, message)
  assert.doesNotMatch(child.stderr, /sensitive|\.tar|private\.example/)
}

async function fixture(t) {
  const source = await mkdtemp(join(tmpdir(), 'garden sensitive intake '))
  t.after(() => rm(source, { recursive: true, force: true }))
  const entries = {
    'public/three.js': Buffer.from([0, 1, 2, 255, 10, 0]),
    LICENSE: 'MIT\r\n',
    'docs/THREE-LICENSE.txt': 'fixture',
    '.github/workflows/check.yml': 'on: push\n',
    'package.json': JSON.stringify({
      name: 'garden-office',
      version: '0.1.0',
      license: 'MIT',
      engines: { node: '>=20' },
      scripts: { preinstall: 'sensitive' },
      dependencies: { local: 'https://private.example/sensitive' },
      devDependencies: { '@fixture/test': '1.0.0' },
    }),
    'package-lock.json': JSON.stringify({
      lockfileVersion: 3,
      packages: {
        '': {},
        'node_modules/a': { integrity: 'sha512-x' },
        'node_modules/b': { resolved: 'https://private.example/sensitive' },
      },
    }),
  }
  for (const [path, data] of Object.entries(entries)) {
    const file = join(source, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, data)
  }
  const rows = Object.keys(entries)
    .sort()
    .map((path) => ({ path, size: Buffer.byteLength(entries[path]), sha256: hash(entries[path]) }))
  const expected = hash(JSON.stringify(['garden-office-source-v1', pin, rows]))
  const verify = (commit = pin) => run(['--source', source, '--commit', commit, '--expect', expected], source)
  return { source, verify }
}

test('standalone verification covers hidden paths and raw binary bytes without Git, scripts or URL output', async (t) => {
  const { source, verify } = await fixture(t)
  const before = await readdir(source, { recursive: true })
  const result = verify()
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stderr, '')
  assert.doesNotMatch(result.stdout, /sensitive|private\.example|node_modules/)
  const report = JSON.parse(result.stdout)
  assert.equal(report.files, 6)
  assert.equal(report.commit, pin)
  assert.equal(report.manifests[0].node, '>=20')
  assert.deepEqual(report.manifests[0].dependencies, [['local', 'review']])
  assert.deepEqual(report.manifests[0].devDependencies, [['@fixture/test', '1.0.0']])
  assert.equal(report.lockfiles[0].missingIntegrity, 1)
  assert.equal(report.lockfiles[0].packages, 2)
  assert.equal(report.notices.length, 2)
  assert.equal(report.workflows[0].path, '.github/workflows/check.yml')
  assert.equal(report.vendored[0].size, 6)
  assert.equal(result.stdout, verify().stdout)
  assert.deepEqual(await readdir(source, { recursive: true }), before)
})

test('verification rejects changes before parsing candidate manifests', async (t) => {
  const { source, verify } = await fixture(t)
  denied(verify('b'.repeat(40)), /digest mismatch/)
  await writeFile(join(source, 'LICENSE'), 'MIT\n')
  denied(verify(), /digest mismatch/)
  await writeFile(join(source, 'LICENSE'), 'MIT\r\n')
  await rename(join(source, 'LICENSE'), join(source, 'NOTICE'))
  denied(verify(), /digest mismatch/)
  await rename(join(source, 'NOTICE'), join(source, 'LICENSE'))
  await writeFile(join(source, 'extra.txt'), '')
  denied(verify(), /digest mismatch/)
  await rm(join(source, 'extra.txt'))
  await rm(join(source, 'public', 'three.js'))
  denied(verify(), /digest mismatch/)
  await writeFile(join(source, 'package.json'), '{sensitive')
  denied(verify(), /digest mismatch/)
})

test('directory verification refuses a Git checkout or unsafe names', async (t) => {
  const { source, verify } = await fixture(t)
  await mkdir(join(source, '.git'))
  denied(verify(), /Unsupported source/)
  await rename(join(source, '.git'), join(source, 'sensitive file'))
  denied(verify(), /Unsupported source/)
})

for (const kind of ['hard link', 'directory link'])
  test('refuses a ' + kind, async (t) => {
    const { source, verify } = await fixture(t)
    try {
      if (kind === 'hard link') await link(join(source, 'LICENSE'), join(source, 'notice'))
      else
        await symlink(
          join(source, 'public'),
          join(source, 'site'),
          process.platform === 'win32' ? 'junction' : 'dir',
        )
    } catch (error) {
      if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code))
        return t.skip('filesystem blocks link creation')
      throw error
    }
    denied(verify(), /Unsupported source/)
  })

test('refuses refs, malformed pins, partial or repeated options', () => {
  for (const args of [
    [],
    ['--commit', 'HEAD'],
    ['--commit', pin.slice(1)],
    ['--commit', pin, '--commit', pin],
    ['--commit', pin, '--expect', '0'.repeat(64)],
    ['--commit', pin, '--source', '.'],
    ['--commit', pin, '--source', '.', '--expect', '-x'],
    ['--commit', pin, '--run', 'sensitive'],
  ])
    denied(run(args), /Usage/)
})

test('a missing local Git reader cannot fall back to the working files', async (t) => {
  const { source } = await fixture(t)
  denied(run(['--commit', pin], source), /Cannot read this pin/)
})
