import { isAbsolute, relative } from 'node:path'
import { sessionKey } from '../observer/events.mjs'
import { threadId, chatKey } from '../public/codex-link.js'
import { threadDirectory, canonical } from './codex.mjs'

// Only resolve provider metadata inside the adapter process boundary. A
// display name, seat or caller-supplied UUID is never a resume destination.
export function observedThread(provider, rows, source, observed) {
  if (!Array.isArray(rows)) return
  const { cwd, project } = source
  if (provider === 'codex') {
    const roots = new Map([[canonical(cwd), { project }]])
    const match = threadDirectory(rows, roots, Date.now()).get(observed.session)
    if (match && chatKey(match.item) === (observed.target ?? observed.session)) return match.thread
    return
  }
  if (provider !== 'copilot') return
  const matches = rows.filter(
    (row) => threadId(row?.sessionId) && sessionKey(project, provider, row.sessionId) === observed.session,
  )
  const [row] = matches
  if (matches.length === 1 && typeof row.cwd === 'string' && isAbsolute(row.cwd) && !relative(cwd, row.cwd))
    return row.sessionId
}
