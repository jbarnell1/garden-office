import { connectedPaths, verifyCheckout } from './checkout.mjs'
import { gitReader } from './git.mjs'
import { isOpaque } from '../observer/events.mjs'

const conflict = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'])
// With rename detection off a porcelain v1 record has a single NUL-terminated
// path. Use a byte-preserving string for comparison, including on Unix where
// two different filenames can decode to the same UTF-8 replacement character.
export function countStatus(output, tracked) {
  const counts = { staged: 0, unstaged: 0, both: 0, conflicts: 0, untracked: 0 }
  let start = 0
  while (start < output.length) {
    const end = output.indexOf('\0', start)
    if (end < start + 4 || output[start + 2] !== ' ') throw Error('Incomplete status')
    const xy = output.slice(start, start + 2)
    if (xy === '??') counts.untracked++
    else {
      if (conflict.has(xy)) counts.conflicts++
      else if (!/^[ MADT][ MADT]$/.test(xy) || xy === '  ') throw Error('Unknown status')
      else if (xy[0] === ' ') counts.unstaged++
      else if (xy[1] === ' ') counts.staged++
      else counts.both++
      tracked?.add(output.slice(start + 3, end))
    }
    start = end + 1
  }
  return counts
}

export async function inspectCheckout(path, tracked) {
  await verifyCheckout(path)
  const { stdout, stderr } = await gitReader(
    path,
    5000,
    'latin1',
  )([
    '-c',
    'core.fsmonitor=false',
    '-c',
    'core.untrackedCache=false',
    'status',
    '--porcelain=v1',
    '-z',
    '--untracked-files=all',
    '--ignore-submodules=all',
    '--no-renames',
  ])
  // Git can exit successfully with a warning about an unreadable directory.
  if (stderr) throw Error('Incomplete checkout')
  return countStatus(stdout, tracked)
}

export async function readChanges(connections, body) {
  if (
    !body ||
    (body.tree !== null && !isOpaque(body.tree)) ||
    (body.compare !== undefined && (!isOpaque(body.compare) || body.compare === body.tree)) ||
    Object.keys(body).some((k) => k !== 'tree' && k !== 'compare')
  )
    throw new RangeError('Choose a checkout.')
  const ids = body.compare ? [body.tree, body.compare] : [body.tree]
  const selected = () => connectedPaths(connections, ids)
  const paths = await selected()
  const names = body.compare ? [new Set(), new Set()] : []
  const [counts] = await Promise.all(paths.map((path, i) => inspectCheckout(path, names[i])))
  const check = await selected()
  if (paths.some((p, i) => p !== check[i])) throw new RangeError('Checkouts changed.')
  const result = { counts, at: Date.now() }
  if (body.compare) {
    result.overlap = 0
    for (const path of names[0]) if (names[1].has(path)) result.overlap++
  }
  return result
}
