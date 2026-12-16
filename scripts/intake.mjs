// Standalone by design. A reviewer can keep a trusted copy outside an incoming
// release and check it without loading the release's JavaScript or running npm.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstat, readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const format = 'garden-office-source-v1'
const usage = 'Usage: node intake.mjs --commit <40 hex> [--source <unpacked directory> --expect <64 hex>]'
const MiB = 1024 * 1024
const maxBytes = 128 * MiB
const sha256 = (data) => createHash('sha256').update(data).digest('hex')

class IntakeError extends Error {}
function check(ok, message = 'Unsupported source tree. Review the intake limits.') {
  if (!ok) throw new IntakeError(message)
}

function parse(args) {
  const options = new Map()
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i]
    const value = args[i + 1]
    check(['--commit', '--source', '--expect'].includes(flag) && !options.has(flag) && value, usage)
    options.set(flag, value)
  }
  const commit = options.get('--commit')
  const source = options.get('--source')
  const expected = options.get('--expect')
  check(
    /^[0-9a-f]{40}$/.test(commit) && ((!source && !expected) || (source && /^[0-9a-f]{64}$/.test(expected))),
    usage,
  )
  return { commit, source, expected }
}

// Restrict both representations to portable, unambiguous regular file paths.
function validate(name) {
  const parts = name.split('/')
  check(name.length <= 240 && parts.length <= 20)
  for (const part of parts) {
    check(
      /^[a-z0-9@_.-]+$/i.test(part) &&
        !part.endsWith('.') &&
        !/^(?:\.git$|(?:aux|con|nul|prn|com[1-9]|lpt[1-9])(?:\.|$))/i.test(part),
    )
  }
}

function inventory() {
  const rows = []
  const names = new Map()
  const packages = new Map()
  let total = 0
  function add(name, size) {
    validate(name)
    let partial = ''
    for (const part of name.split('/')) {
      partial += part
      const key = partial.toLowerCase()
      const directory = partial !== name
      check(!names.has(key) || (directory && names.get(key) === partial))
      names.set(key, directory ? partial : null)
      partial += '/'
    }
    total += size
    check(rows.length < 5000 && total <= maxBytes && size <= 20 * MiB)
    const row = { path: name, size }
    rows.push(row)
    return (bytes) => {
      check(bytes.length === size)
      row.sha256 = sha256(bytes)
      if (/(^|\/)package(-lock)?\.json$/.test(name)) packages.set(name, bytes)
    }
  }

  function report(commit, expected) {
    rows.sort((a, b) => (a.path < b.path ? -1 : 1))
    const sourceSha256 = sha256(JSON.stringify([format, commit, rows]))
    check(!expected || sourceSha256 === expected, 'Source digest mismatch. Stop and review this delivery.')
    const manifests = rows
      .filter((r) => /(^|\/)package\.json$/.test(r.path))
      .map((row) => summarize(row, packages))
    check(
      manifests.some((m) => m.path === 'package.json' && m.name === 'garden-office' && m.license === 'MIT') &&
        rows.some((r) => r.path === 'LICENSE'),
      'Expected the Garden Office package and license.',
    )
    return {
      format,
      commit,
      sourceSha256,
      files: rows.length,
      bytes: total,
      manifests,
      lockfiles: rows
        .filter((r) => /(^|\/)package-lock\.json$/.test(r.path))
        .map((row) => lock(row, packages)),
      notices: rows.filter((r) => /(^|\/|-)LICENSE(?:\.txt)?$/i.test(r.path)),
      vendored: rows.filter((r) => /^public\/(three|merge|icons)\.js$/.test(r.path)),
      workflows: rows.filter((r) => r.path.startsWith('.github/workflows/')),
    }
  }
  return { add, report }
}

// Avoid echoing arbitrary dependency URLs, lifecycle scripts or lockfile fields.
function summarize(row, packages) {
  const pkg = JSON.parse(packages.get(row.path))
  const name = (value) =>
    typeof value === 'string' && /^(?:@[a-z0-9_.-]{1,100}\/)?[a-z0-9_.-]{1,100}$/i.test(value)
      ? value
      : 'review'
  const version = (value) =>
    typeof value === 'string' && /^[0-9.><=^~* x-]{1,40}$/.test(value) ? value : 'review'
  const deps = (items) => Object.entries(items || {}).map(([key, spec]) => [name(key), version(spec)])
  return {
    ...row,
    name: name(pkg.name),
    version: version(pkg.version),
    license: name(pkg.license),
    ...(pkg.engines?.node && { node: version(pkg.engines.node) }),
    dependencies: deps(pkg.dependencies),
    devDependencies: deps(pkg.devDependencies),
  }
}

function lock(row, packages) {
  const data = JSON.parse(packages.get(row.path))
  check(data.packages && data.lockfileVersion === 3, 'Review the unsupported package lock format.')
  const entries = Object.entries(data.packages).filter(([name]) => name)
  return {
    ...row,
    packages: entries.length,
    missingIntegrity: entries.filter(([, item]) => !item.integrity).length,
  }
}

function git(args, input) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)))
  const run = spawnSync('git', ['--no-pager', '--no-replace-objects', ...args], {
    input,
    timeout: 60000,
    maxBuffer: maxBytes + 4 * MiB,
    windowsHide: true,
    env: {
      ...env,
      GIT_ALLOW_PROTOCOL: '',
      GIT_NO_LAZY_FETCH: '1',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
    },
  })
  check(run.status === 0, 'Cannot read this pin. Check the local Git repository and complete commit objects.')
  return run.stdout
}

function fromCommit(commit, add) {
  check(git(['cat-file', '-t', commit]).toString().trim() === 'commit', 'Pin a commit object.')
  const listing = git(['ls-tree', '-rlz', '--full-tree', commit]).toString().split('\0')
  check(listing.pop() === '')
  const files = listing.map((line) => {
    const match = /^100(?:644|755) blob ([0-9a-f]{40}) +(\d+)\t(.+)$/.exec(line)
    check(match)
    const [, id, size, path] = match
    return { id, size: Number(size), receive: add(path, Number(size)) }
  })
  // Raw blobs skip checkout filters, local edits and line-ending conversions.
  const bytes = git(['cat-file', '--batch'], files.map(({ id }) => id + '\n').join(''))
  let at = 0
  for (const { id, size, receive } of files) {
    const header = id + ' blob ' + size + '\n'
    check(bytes.toString('ascii', at, at + header.length) === header)
    at += header.length
    receive(bytes.subarray(at, at + size))
    at += size
    check(bytes[at++] === 10)
  }
  check(at === bytes.length)
}

async function fromDirectory(root, add) {
  let entries = 0
  async function visit(directory, prefix) {
    const names = await readdir(directory)
    entries += names.length
    check(entries <= 6000)
    for (const name of names) {
      const path = prefix + name
      validate(path)
      const file = join(directory, name)
      const stat = await lstat(file)
      if (stat.isDirectory()) await visit(file, path + '/')
      else {
        check(stat.isFile() && stat.nlink === 1)
        const receive = add(path, stat.size)
        receive(await readFile(file))
      }
    }
  }
  check((await lstat(root)).isDirectory())
  await visit(root, '')
}

try {
  const { commit, source, expected } = parse(process.argv.slice(2))
  const { add, report } = inventory()
  if (source) await fromDirectory(resolve(source), add)
  else fromCommit(commit, add)
  console.log(JSON.stringify(report(commit, expected), null, 2))
} catch (error) {
  console.error(
    error instanceof IntakeError ? error.message : 'Cannot inspect the source tree or package metadata.',
  )
  process.exitCode = 1
}
