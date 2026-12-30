// An on-demand join of already granted local sources. No provider launches,
// terminal reads, filesystem walks, or new workspace permissions.
import { basename } from 'node:path'
import { digest, isOpaque, sessionKey } from '../observer/events.mjs'
import { readEvents } from '../observer/index.mjs'
import { observe } from '../public/core.js'
import { validProvider } from '../public/contracts-conversation.js'
import { conversationHistory } from '../lib/conversation-history.mjs'
import { conversationLocation } from '../lib/conversations.mjs'
import { workspaceFolders } from '../lib/workspace-folders.mjs'
import { folderAddress } from './projects.mjs'

const rank = { active: 0, observed: 1, recent: 2 }
const label = (path) =>
  basename(path)
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .slice(0, 96) || 'Project'
const limit = 256
const saved = (project) => conversationHistory(project).list()
const hooks = (path) => readEvents(path, { prune: false })

// Bound simultaneous filesystem reads across offices. Stop scheduling work
// when the calling window closes or the measurement expires.
async function batches(items, current, read) {
  const result = []
  for (let i = 0; i < items.length && current(); i += 4)
    result.push(...(await Promise.all(items.slice(i, i + 4).map(read))))
  return result
}

async function readings({ projects, desks, workspaces, events, recent, now }, row, current, rules) {
  const scope = await projects.intakeSource(row.key)
  if (!scope || !current()) return
  const { folder, trees, incomplete } = scope
  const root = await conversationLocation({ path: folder.root })
  if (!root || !current()) return
  const stamp = root.folder
  const office = { id: row.key, name: row.name, active: row.active, stamp }
  const watching = rules?.filter((r) => r.origin === stamp)
  if (watching && !watching.length) return { office, people: [], skipped: 0 }
  let skipped = Number(!!incomplete)
  const project = digest(folder.root)
  const linked = workspaces(folder) ?? workspaceFolders({ root: folder.root, project })
  const paths = [
    { path: folder.root, id: null, activity: true },
    ...trees.map((tree) => ({ path: tree.path, id: tree.id, activity: true })),
    ...(await linked.catalog()),
  ]
  if (!current()) return
  const live = desks(folder)
  let cards = []
  if (!watching) {
    try {
      cards = await recent(project)
    } catch {
      skipped++
    }
  }
  const rootTree = digest(project, 'worktree', folderAddress(folder))
  const sources = await batches(paths, current, async (path) => {
    if (path.missing) {
      skipped++
      return []
    }
    const location = path.id === null ? root : await conversationLocation(path).catch(() => undefined)
    if (!location) {
      skipped++
      return []
    }
    const checkout = location.folder
    const permits = (provider) =>
      !watching ||
      watching.some((r) => r.checkout === checkout && r.provider === provider && r.link === path.id)
    if (!current() || (watching && !watching.some((r) => permits(r.provider)))) return []
    const rows = []
    const from = (session, provider, status, name, role, at, card) => {
      if (!isOpaque(session) || !validProvider(provider) || !permits(provider)) return
      rows.push({
        id: digest('intake', checkout, provider, session),
        checkout,
        link: path.id,
        origin: stamp,
        provider,
        session,
        status,
        folder: label(path.path),
        name,
        role,
        at,
        card,
        activity: !!path.activity,
      })
    }
    if (path.activity) {
      try {
        for (const p of observe(await events(path.path), now())) {
          if (p.parent || p.retired || p.type === 'end' || p.history.at(-1)?.agent) continue
          from(p.id, p.host, 'observed', p.name, '', p.at)
        }
      } catch {
        skipped++
      }
    }
    for (const item of live) {
      if (item.observed) {
        if (path.activity && (item.tree === path.id || (path.id === null && item.tree === rootTree)))
          from(item.session, item.provider, 'observed', 'Claude', '', item.at)
      } else if (item.folder === checkout) {
        from(item.session, item.provider, 'active', item.name, item.topic || '', 0)
      }
    }
    for (const card of cards) {
      if (card.folder !== checkout) continue
      const session = sessionKey(location.project, card.provider, card.hostId)
      from(session, card.provider, 'recent', card.name, card.topic || '', card.at, card.id)
    }
    return rows
  })
  if (!current() || !(await projects.intakeSource(row.key))) return
  return { office, people: sources.flat(), skipped }
}

// A native session can be visible via a desk, hook, watch and Recent.
// Order by evidence. Never combine different checkouts by a display name.
function reconcile(sources) {
  const index = new Map()
  for (const row of sources.sort((a, b) => rank[a.status] - rank[b.status])) {
    const person = index.get(row.id)
    if (!person) {
      index.set(row.id, { ...row, offices: [row.origin] })
      continue
    }
    if (!person.offices.includes(row.origin)) person.offices.push(row.origin)
    if (person.origin === row.origin && row.card) {
      person.card = row.card
      if (person.status === 'observed') {
        person.name = row.name
        person.role = row.role
      }
    }
  }
  return [...index.values()]
}

export async function inventory(
  {
    projects,
    desks = () => [],
    workspaces = () => undefined,
    events = hooks,
    recent = saved,
    now = Date.now,
  },
  current,
  rules,
) {
  const list = projects.list()
  const sources = { projects, desks, workspaces, events, recent, now }
  const found = await batches(list, current, (row) =>
    readings(sources, row, current, rules).catch(() => undefined),
  )
  if (!current()) return
  const available = found.filter(Boolean)
  const people = reconcile(available.flatMap((item) => item.people))
  const skipped = list.length - available.length + available.reduce((n, item) => n + item.skipped, 0)
  return {
    offices: available.map((item) => item.office),
    people: people.slice(0, limit),
    skipped: skipped + Math.max(0, people.length - limit),
  }
}
