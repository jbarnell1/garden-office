import { randomUUID } from 'node:crypto'
import { basename, isAbsolute, resolve } from 'node:path'
import { claudeSessions, listClaude } from '../lib/claude.mjs'
import { digest } from '../observer/events.mjs'
import { identifyFolder, sameFolder } from './projects.mjs'

const local = (path) =>
  typeof path === 'string' &&
  isAbsolute(path) &&
  !/^[\\/]{2}|[\p{Cc}\p{Cf}\u2028\u2029]/u.test(path) &&
  (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(path))
const key = (path) => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path))

// A one-shot CLI reading. Do not stat, walk or read any listed folder
// until a person confirms its full path in the native dialog.
export function claudeCampus(query = listClaude, now = Date.now) {
  let snapshot, timer
  function clear() {
    clearTimeout(timer)
    snapshot = undefined
  }
  async function scan(current) {
    clear()
    const raw = await query()
    if (!current()) return
    if (!Array.isArray(raw)) throw Error('Unexpected Claude listing')
    const groups = new Map()
    for (const row of raw) {
      if (!local(row?.cwd)) continue
      const id = key(row.cwd)
      if (!groups.has(id)) groups.set(id, { path: resolve(row.cwd), rows: [] })
      groups.get(id).rows.push(row)
    }
    const at = now()
    const targets = new Map()
    const names = new Map()
    const offices = []
    for (const [id, group] of groups) {
      const project = digest(id)
      const people = claudeSessions(group.rows, group.path, project, { limit: Infinity })
      if (!people.length) continue
      const name = basename(group.path).trim().slice(0, 80) || 'Project'
      const label = name.normalize('NFC').toLowerCase()
      const number = (names.get(label) || 0) + 1
      names.set(label, number)
      const token = randomUUID()
      targets.set(token, { path: group.path, ids: new Set(people.map((row) => row.session)) })
      const count = (type) => people.filter((row) => row.type === type).length
      offices.push({
        key: token,
        name,
        number,
        region: ['cascadia', 'atlantic', 'socal'][parseInt(project.slice(0, 6), 16) % 3],
        floors: Math.ceil(people.length / 6),
        count: people.length,
        counts: { at, waiting: count('waiting'), working: count('working') },
      })
    }
    for (const row of offices) row.duplicate = names.get(row.name.normalize('NFC').toLowerCase()) > 1
    offices.sort((a, b) => b.counts.waiting - a.counts.waiting || b.counts.working - a.counts.working)
    snapshot = { at, targets }
    timer = setTimeout(clear, 60000)
    timer.unref()
    return offices
  }
  async function visit(token, confirm, current) {
    const reading = snapshot
    const target = reading?.targets.get(token)
    const valid = () => {
      const age = now() - reading.at
      return current() && reading === snapshot && age >= 0 && age < 60000
    }
    if (!target || !valid() || !(await confirm(target.path)) || !valid()) return
    const folder = await identifyFolder(target.path)
    if (key(folder.root) !== key(target.path) || !valid()) return
    // The supervisor can outlive its working directory. Require a matching
    // live session on a fresh, scoped read before starting Watch here.
    const rows = claudeSessions(await query(folder.root), folder.root, digest(key(folder.root)), {
      limit: Infinity,
    })
    if (!rows.some((row) => target.ids.has(row.session))) return
    if (sameFolder(folder, await identifyFolder(folder.root)) && valid()) return folder
  }
  return { scan, visit, clear }
}
