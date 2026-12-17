import { checkoutVerifier } from './worktrees.mjs'
import { analyzeRepo, readChanges, summarizeChanges } from './staffing.mjs'

const key = (links) => links.map((row) => row.id + (row.missing ? '-' : '+')).join()

// Only roots selected through the native dialog are candidates. A selected
// non-repository must never cause Git to discover its parent on our behalf.
async function sampleFolders(workspaces, links, read) {
  const verify = checkoutVerifier()
  const samples = []
  const pending = links.filter((link) => !link.missing)
  const deadline = Date.now() + 5000
  async function worker() {
    while (pending.length && Date.now() < deadline) {
      const { id } = pending.shift()
      const source = await workspaces.resolve(id)
      if (!source || !(await verify(source.path))) continue
      if ((await workspaces.resolve(id))?.folder !== source.folder) continue
      const left = deadline - Date.now()
      if (left <= 0) break
      const data = await read(source.path, Math.min(1500, left))
      const current = await workspaces.resolve(id)
      if (current?.folder === source.folder && current.path === source.path) samples.push(data)
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker))
  return samples
}

// A cache belongs to one server. Its key includes physical availability, so
// unplugging a drive or swapping a repository invalidates an earlier result.
export function workflowHistory(root, workspaces, read = readChanges) {
  let cache
  async function sample(links) {
    if (!links.length) return analyzeRepo(root)
    const [primary, others] = await Promise.all([read(root), sampleFolders(workspaces, links, read)])
    if (key(await workspaces.catalog()) !== key(links)) return summarizeChanges([primary])
    const included = others.filter((row) => row.status !== 'unavailable').length
    return {
      ...summarizeChanges([primary, ...others]),
      repositories: {
        linked: links.length,
        included,
        skipped: links.length - included,
        root: primary.status !== 'unavailable',
      },
    }
  }
  return async function history(refresh = false) {
    const links = (await workspaces?.catalog()) ?? []
    const scope = key(links)
    if (!cache || cache.scope !== scope || (refresh && !cache.pending)) {
      const task = { scope, pending: true }
      task.result = sample(links).finally(() => {
        task.pending = false
      })
      cache = task
    }
    return cache.result
  }
}
