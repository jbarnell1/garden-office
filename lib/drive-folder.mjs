import { lstat, realpath } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { digest } from '../observer/events.mjs'
import { folderStamp } from './claude.mjs'
import { checkoutMarker } from './worktrees.mjs'

// Claude may isolate on the first edit, long after launch. Follow only the
// original background identity into one newly created, linked checkout.
// Never make the reported cwd an argument to --resume or a new hook source.
export async function sameWorkspace(owner, cwd, verify) {
  if (!relative(owner.path, cwd)) return !owner.isolation
  if (!owner.git || relative(join(owner.path, '.claude', 'worktrees'), dirname(cwd))) return false
  try {
    if (relative(await realpath(cwd), cwd)) return false
    const marker = await lstat(join(cwd, '.git'), { bigint: true })
    if (!marker.isFile()) return false
    const stamp = digest(await folderStamp(cwd), checkoutMarker(marker))
    if (owner.isolation && owner.isolation !== stamp) return false
    const folder = await lstat(cwd)
    if (!folder.isDirectory() || folder.birthtimeMs < owner.began - 2000) return false
    const base = await verify(owner.path)
    const child = await verify(cwd)
    if (
      !base ||
      !child ||
      base.common !== child.common ||
      !relative(base.gitDir, child.gitDir) ||
      relative(join(base.common, 'worktrees'), dirname(child.gitDir)) ||
      child.marker !== checkoutMarker(marker)
    )
      return false
    if (owner.isolation && owner.isolation !== stamp) return false
    owner.isolation = stamp
    return true
  } catch {
    return false
  }
}
