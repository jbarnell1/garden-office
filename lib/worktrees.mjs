import { randomUUID } from 'node:crypto'
import { constants, lstat, mkdir, open, readFile, realpath, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { gitReader, worktreeSupport, gitRequirement } from './git.mjs'

const normalize = (path) => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path))
const empty = () => ({ tickets: false, ids: [] })

// A fixed grammar keeps branch text and user-supplied regular expressions
// out of both the observer and the browser. Two distinct keys are ambiguous.
export function ticketKey(branch) {
  const keys = new Set(branch.match(/(?<![a-zA-Z0-9])[A-Z]{1,12}-[0-9]{1,9}(?![a-zA-Z0-9])/g))
  return keys.size === 1 ? [...keys][0] : undefined
}

function selection(input) {
  if (
    !input ||
    typeof input.tickets !== 'boolean' ||
    !Array.isArray(input.ids) ||
    input.ids.length > 49 ||
    !input.ids.every(isOpaque) ||
    new Set(input.ids).size !== input.ids.length ||
    Object.keys(input).some((key) => !['ids', 'tickets'].includes(key))
  )
    throw new RangeError('Choose linked worktrees.')
  return { ids: input.ids, tickets: input.tickets }
}

function settings(project) {
  const home = resolve(process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'))
  const dir = join(home, 'worktrees')
  const file = join(dir, project + '.json')
  async function check(create) {
    for (const folder of [home, dir]) {
      if (create) await mkdir(folder, { recursive: true, mode: 0o700 })
      if (!(await lstat(folder)).isDirectory()) throw new Error('Unsafe worktree settings directory.')
    }
  }
  return {
    async load() {
      try {
        await check(false)
        const info = await lstat(file)
        if (info.isFile() && info.nlink === 1 && info.size <= 2048)
          return selection(JSON.parse(await readFile(file, 'utf8')))
      } catch {
        // An absent or unreadable selection grants no access.
      }
      return empty()
    },
    async save(data) {
      await check(true)
      const tmp = file + '.' + randomUUID()
      await writeFile(tmp, JSON.stringify(data), { flag: 'wx', mode: 0o600 })
      await rename(tmp, file)
    },
  }
}

// Read consent without asking Git to enumerate (or touch) any checkout.
export async function selectedWorktrees(project) {
  if (!isOpaque(project)) throw new RangeError('Choose a project.')
  return (await settings(project).load()).ids
}

// Bind a native office to the .git entry verified by the live viewer.
// The main directory's modification time changes during ordinary commits.
export function checkoutMarker(stat) {
  return [stat.dev, stat.ino, stat.birthtimeNs, ...(stat.isFile() ? [stat.ctimeNs, stat.size] : [])].join('/')
}

// The picker only needs paths. Receipt verification also needs the exact
// HEAD and registration flags, read from the already connected checkout.
function records(stdout) {
  return stdout
    .split('\0\0')
    .filter(Boolean)
    .map((block) => {
      const [first, ...fields] = block.split('\0')
      const path = first.startsWith('worktree ') ? first.slice(9) : ''
      return { path, fields }
    })
}

const safePath = (path) => isAbsolute(path) && !/^[\\/]{2}|[\p{Cc}\p{Bidi_Control}\uFFFD]/u.test(path)
const pathSet = (entries) => digest('registry', ...entries.map((e) => normalize(e.path)).sort())

async function directory(path) {
  const stat = await lstat(path, { bigint: true })
  if (!stat.isDirectory() || normalize(await realpath(path)) !== normalize(path))
    throw Error('Folder changed')
  return checkoutMarker(stat)
}

export async function registrationSnapshot(root, run) {
  const [list, meta] = await Promise.all([
    run(['worktree', 'list', '--porcelain', '-z']),
    run(['rev-parse', '--path-format=absolute', '--git-common-dir']),
  ])
  const common = meta.stdout.replace(/\r?\n$/, '')
  if (list.stderr || meta.stderr || !safePath(common) || !list.stdout.endsWith('\0\0')) return
  const entries = records(list.stdout)
  if (
    !entries.length ||
    entries.length > 4096 ||
    entries.some((e) => !safePath(e.path)) ||
    new Set(entries.map((e) => normalize(e.path))).size !== entries.length
  )
    return
  const source = entries.find((e) => normalize(e.path) === normalize(root))
  if (!source || source.fields.some((f) => f === 'bare' || f.startsWith('prunable'))) return
  const identity = digest(normalize(common), await directory(common), ...source.fields)
  return { identity, common, entries, paths: pathSet(entries) }
}

// A registry path may now point at a different project. Never run Git or
// open working files there. Only read bounded, regular Git metadata files.
// Check the opened file against the original entry before reading its bytes.
async function metadata(file) {
  const before = await lstat(file, { bigint: true })
  if (!before.isFile() || before.nlink !== 1n || before.size < 1n || before.size > 8192n)
    throw Error('Unsafe metadata')
  const fd = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const stamp = checkoutMarker(before)
    if (checkoutMarker(await fd.stat({ bigint: true })) !== stamp) throw Error('Metadata changed')
    const bytes = Buffer.alloc(Number(before.size) + 1)
    const { bytesRead } = await fd.read(bytes)
    if (bytesRead !== Number(before.size)) throw Error('Metadata changed')
    const line = bytes.toString('utf8', 0, bytesRead).replace(/\r?\n$/, '')
    if (!line || /[\p{Cc}\p{Bidi_Control}\uFFFD]/u.test(line)) throw Error('Invalid Git metadata')
    return { line, stamp }
  } finally {
    await fd.close()
  }
}

export async function linkedRegistration(snapshot, { branch, head, paths }) {
  const { common, entries } = snapshot
  const ref = 'refs/heads/' + branch
  const matches = entries.filter((e) => e.fields.includes('branch ' + ref))
  const target = matches[0]
  if (
    matches.length !== 1 ||
    target === entries[0] ||
    target.fields.length !== 2 ||
    !target.fields.includes('HEAD ' + head) ||
    basename(target.path) !== 'garden-' + branch.slice('garden/'.length) ||
    pathSet(entries.filter((e) => e !== target)) !== paths
  )
    return
  const root = target.path
  const folder = await directory(root)
  const marker = join(root, '.git')
  const pointer = await metadata(marker)
  if (!pointer.line.startsWith('gitdir: ')) return
  const admin = resolve(root, pointer.line.slice(8))
  if (normalize(dirname(admin)) !== normalize(join(common, 'worktrees'))) return
  const slot = await directory(admin)
  const [back, store, tip] = await Promise.all(
    ['gitdir', 'commondir', 'HEAD'].map((name) => metadata(join(admin, name))),
  )
  if (
    normalize(resolve(admin, back.line)) !== normalize(marker) ||
    normalize(resolve(admin, store.line)) !== normalize(common) ||
    tip.line !== 'ref: ' + ref
  )
    return
  return digest(
    normalize(root),
    folder,
    normalize(admin),
    slot,
    pointer.stamp,
    back.stamp,
    store.stamp,
    tip.stamp,
  )
}

async function registry(root, idOf, tickets = false) {
  const trees = new Map()
  const prefix = 'branch refs/heads/'
  try {
    // Do not let Git walk up from a selected subdirectory into a parent repo.
    const marker = await lstat(join(root, '.git'))
    if (!marker.isFile() && !marker.isDirectory()) return trees
    const { stdout } = await gitReader(root, 2000)(['worktree', 'list', '--porcelain', '-z'])
    for (const { path, fields } of records(stdout)) {
      if (fields.includes('bare')) continue
      if (!isAbsolute(path) || /[\p{Cc}\p{Bidi_Control}\uFFFD]/u.test(path)) continue
      if (fields.some((field) => field.startsWith('prunable'))) continue
      const ref = tickets && fields.find((field) => field.startsWith(prefix))
      trees.set(idOf(path), { path: resolve(path), ticket: ref && ticketKey(ref.slice(prefix.length)) })
    }
  } catch {
    return new Map()
  }
  // Opening a nested folder is not permission to access the parent repository.
  return trees.has(idOf(root)) ? trees : new Map()
}

// A stale registry entry or a different checkout at an old path cannot
// authorize reading that folder. Cache Git metadata only while its .git
// entry is unchanged. The branch and HEAD timestamp are always read fresh.
export function checkoutVerifier() {
  const cache = new Map()
  return async function verify(path) {
    try {
      if (normalize(await realpath(path)) !== normalize(path)) return
      const stat = await lstat(join(path, '.git'), { bigint: true })
      if (!(stat.isDirectory() || stat.isFile())) return
      const marker = checkoutMarker(stat)
      const stamp = [marker, stat.mtimeNs, stat.size].join(':')
      let entry = cache.get(path)
      if (entry?.stamp !== stamp) {
        const git = gitReader(path, 2000)
        const { stdout } = await git([
          'rev-parse',
          '--path-format=absolute',
          '--git-common-dir',
          '--absolute-git-dir',
          '--show-toplevel',
        ])
        const [common, dir, top] = stdout.trimEnd().split(/\r?\n/)
        if (!top || normalize(top) !== normalize(path)) return
        entry = { common: normalize(await realpath(common)), head: join(dir, 'HEAD'), stamp }
        cache.set(path, entry)
      }
      const head = await lstat(entry.head)
      if (head.isFile())
        return { common: entry.common, since: Math.floor(head.mtimeMs), gitDir: dirname(entry.head), marker }
    } catch {
      cache.delete(path)
    }
  }
}

export function worktrees(root, project, demo = false) {
  if (!isOpaque(project)) throw new RangeError('Choose a project.')
  const idOf = (path) => digest(project, 'worktree', normalize(path))
  const current = idOf(root)
  const store = settings(project)
  const verify = checkoutVerifier()
  let pending

  function rows(trees, ids, picker = false) {
    const keys = new Set([current, ...ids, ...(picker ? trees.keys() : [])])
    return [...keys].map((id, i) => {
      const tree = trees.get(id)
      return {
        id,
        label: i ? 'Worktree ' + i : 'Current',
        current: id === current,
        missing: !tree,
        ...(picker && { selected: !i || ids.includes(id), folder: tree && basename(tree.path).slice(0, 96) }),
      }
    })
  }

  async function picker(input) {
    if (demo) throw new RangeError('The example has no worktrees.')
    const previous = await store.load()
    const supported = await worktreeSupport(root)
    const trees = supported ? await registry(root, idOf) : new Map()
    const config = input === undefined ? previous : selection(input)
    if (input !== undefined) {
      if (
        !supported &&
        (config.ids.some((id) => !previous.ids.includes(id)) || (config.tickets && !previous.tickets))
      )
        throw new RangeError(gitRequirement)
      if (
        (config.tickets && !trees.size && !previous.tickets) ||
        config.ids.some((id) => id === current || (!trees.has(id) && !previous.ids.includes(id)))
      )
        throw new RangeError('Choose an available worktree.')
      await store.save(config)
      pending = undefined
    }
    return {
      git: !!trees.size,
      ...(!supported && { unsupportedGit: true }),
      tickets: config.tickets,
      trees: rows(trees, config.ids, true),
    }
  }

  async function resolveSources() {
    const { ids, tickets } = demo ? empty() : await store.load()
    if (!ids.length && !tickets) return [{ path: root }]
    const trees = await registry(root, idOf, tickets)
    const base = trees.size ? await verify(root) : undefined
    const active = []
    const selected = rows(trees, ids)
    // Bound parallel Git processes when a large selection is opened cold.
    for (let i = 0; i < selected.length; i += 4) {
      const batch = await Promise.all(
        selected.slice(i, i + 4).map(async (row) => {
          const tree = trees.get(row.id)
          const info = row.current ? base : tree && base && (await verify(tree.path))
          if (!info || info.common !== base?.common)
            return { path: row.current ? root : undefined, row: { ...row, missing: true }, since: Infinity }
          return {
            row,
            path: tree.path,
            since: info.since,
            ticket: tree.ticket,
            gitDir: info.gitDir,
            marker: info.marker,
          }
        }),
      )
      active.push(...batch)
    }
    return active
  }

  // Studio requests the activity and terminal feeds together. Share the
  // in-flight Git read, with no timed cache that could outlive a switch.
  function sources() {
    if (!pending) {
      const task = resolveSources().finally(() => {
        if (pending === task) pending = undefined
      })
      pending = task
    }
    return pending
  }

  async function hookRoot(id) {
    if (id === null || id === current) return root
    if (!isOpaque(id)) throw new RangeError('Invalid worktree.')
    const target = (await sources()).find((tree) => tree.row?.id === id)
    if (!target?.path) throw new RangeError('Connect the worktree first.')
    return target.path
  }

  return { picker, sources, hookRoot }
}
