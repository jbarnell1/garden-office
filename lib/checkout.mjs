import { lstat, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { gitReader } from './git.mjs'

const same = (a, b) =>
  process.platform === 'win32'
    ? resolve(a).toLowerCase() === resolve(b).toLowerCase()
    : resolve(a) === resolve(b)

export async function connectedPaths(connections, ids) {
  const sources = await connections.sources()
  return ids.map((id) => {
    const s = sources.find((s) => (s.row?.id ?? null) === id)
    if (!s?.path || s.row?.missing) throw new RangeError('Checkout unavailable.')
    return s.path
  })
}

// A directory can disappear or become a symlink while the viewer is open.
// Do not fall back to a parent repository in either case.
export async function verifyCheckout(path) {
  const marker = await lstat(join(path, '.git'))
  if (!(marker.isDirectory() || marker.isFile()) || !same(await realpath(path), path))
    throw Error('Not a checkout')
  const { stdout: root } = await gitReader(path, 2000)(['rev-parse', '--show-toplevel'])
  if (!same(root.replace(/\r?\n$/, ''), path)) throw Error('Wrong checkout')
}
