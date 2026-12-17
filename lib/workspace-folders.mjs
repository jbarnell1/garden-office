import { basename } from 'node:path'
import { isOpaque } from '../observer/events.mjs'
import { localPath, same } from '../observer/hook-file.mjs'
import { token } from './conversation-state.mjs'
import { conversationLocation } from './conversations.mjs'
import { residentFields as only, residentRecord } from './resident-store.mjs'

const limit = 32
const changed = { status: 'changed' }
const invalid = { status: 'invalid' }
const unavailable = { status: 'unavailable' }

function safe(path) {
  if (typeof path !== 'string' || path.length > 2048 || /[\p{Cc}\p{Cs}\p{Bidi_Control}\uFFFD]/u.test(path))
    return false
  try {
    return same(localPath(path), path)
  } catch {
    return false
  }
}

function valid(state, project) {
  if (
    !only(state, ['project', 'office', 'links']) ||
    state.project !== project ||
    !isOpaque(state.office) ||
    !Array.isArray(state.links) ||
    state.links.length > limit
  )
    return false
  const seen = []
  for (const link of state.links) {
    if (
      !only(link, ['id', 'path', 'folder']) ||
      !isOpaque(link.id) ||
      !safe(link.path) ||
      !isOpaque(link.folder) ||
      link.folder === state.office ||
      seen.some((row) => row.id === link.id || row.folder === link.folder || same(row.path, link.path))
    )
      return false
    seen.push(link)
  }
  return true
}

// A verified link supplies one conversation's working directory or a local
// planning sample. It never enters the office's worktree registry or observer.
export function workspaceFolders({ root, project, home }) {
  const { transaction } = residentRecord(project, home, 'workspace-folders.json', valid)
  const temporary = new Map()
  const identify = async (path) => (await conversationLocation({ path }))?.folder
  const office = identify(root).catch(() => undefined)

  function access(visit) {
    return transaction(async (stored, save) => {
      const identity = await office
      if (!identity || identity !== (await identify(root)) || (stored && stored.office !== identity))
        throw RangeError()
      const links = stored?.links ?? []
      // Another visit can save a folder we hold temporarily. Leave one
      // authoritative link, so unlinking it cannot revive the earlier one.
      for (const [id, row] of temporary)
        if (links.some((link) => same(link.path, row.path))) temporary.delete(id)
      const rows = [...links, ...temporary.values()]
      return visit({
        rows,
        identity,
        persist: (next) => save({ project, office: identity, links: next }),
        links,
      })
    })
  }
  async function connected(row) {
    return row.folder === (await identify(row.path).catch(() => undefined))
  }
  async function source(row) {
    if (!row || !(await connected(row))) return
    return {
      path: row.path,
      folder: row.folder,
      row: { id: row.id, label: basename(row.path), workspace: true },
    }
  }
  async function catalog() {
    return access(({ rows }) =>
      Promise.all(
        rows.map(async (row) => ({
          id: row.id,
          label: basename(row.path),
          path: row.path,
          remembered: !temporary.has(row.id),
          missing: !(await connected(row)),
        })),
      ),
    ).catch(() => [])
  }
  async function sources() {
    return access(async ({ rows }) => (await Promise.all(rows.map(source))).filter(Boolean)).catch(() => [])
  }
  async function resolve(id) {
    if (!isOpaque(id)) return
    return access(({ rows }) => source(rows.find((link) => link.id === id))).catch(() => undefined)
  }
  // Only the native picker supplies a path. Persisting a link is opt-in.
  async function connect(path, remember = false, current = () => true) {
    if (!safe(path) || typeof remember !== 'boolean' || same(root, path)) return invalid
    if (!current()) return changed
    const folder = await identify(path).catch(() => undefined)
    if (!folder) return invalid
    return access(async ({ rows, identity, persist, links }) => {
      if (!current() || identity === folder) return changed
      const existing = rows.find((link) => same(link.path, path))
      if (existing && existing.folder !== folder) return changed
      if (!existing && rows.length >= limit) return { status: 'full' }
      const link = existing ?? { path, folder, id: token() }
      if (!(await connected(link)) || !current()) return changed
      if (remember && (!existing || temporary.has(link.id))) {
        await persist([...links, link])
        temporary.delete(link.id)
      } else if (!existing) temporary.set(link.id, link)
      return { status: 'ok', id: link.id }
    }).catch(() => unavailable)
  }
  async function disconnect(id, current = () => true) {
    if (!isOpaque(id)) return invalid
    return access(async ({ rows, persist, links }) => {
      if (!current() || !rows.some((link) => link.id === id)) return changed
      if (!temporary.delete(id)) await persist(links.filter((link) => link.id !== id))
      return { status: 'ok', id }
    }).catch(() => unavailable)
  }
  return { connect, disconnect, catalog, sources, resolve }
}
