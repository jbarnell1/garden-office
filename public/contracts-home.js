// A proposal is a set of changes to the office directory. It cannot grant
// folder access, start an agent or nominate a process to take over a thread.
/** @typedef {{id:string, name:string}} Named */
/** @typedef {Named & {offices:string[], folder:string, folderKey?:string, office:string, parent?:string, placed?:boolean, suggested?:boolean, status:string, role:string, hq:boolean, remember:string}} Candidate */
/** @typedef {Candidate & {reason:string, originalName:string, included:boolean}} ReviewRow */
/** @param {string} s */
const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
/** @param {unknown} s */
export const nameOk = (s) => typeof s === 'string' && s.trim() && /^[\p{L}\p{N} ._-]{1,32}$/u.test(s)
/** @param {unknown} s */
export const roleOk = (s) => typeof s === 'string' && s.length <= 72 && !/[\u0000-\u001f\u007f]/.test(s)

/** @param {{offices:Named[], candidates:Candidate[]}} input */
export function organize({ offices, candidates }) {
  const allowed = new Set(offices.map((o) => o.id))
  const seen = new Set()
  const rows = []
  for (const c of candidates) {
    if (!c.id || c.parent || seen.has(c.id)) continue
    seen.add(c.id)
    const matches = [...new Set(c.offices ?? [])].filter((id) => allowed.has(id))
    const prior =
      c.placed || c.suggested || c.remember === 'person' || c.remember === 'auto' || c.remember === 'suggest'
    const proposed = prior || c.status === 'active' ? c.office : undefined
    const office = proposed && allowed.has(proposed) ? proposed : matches.length === 1 ? matches[0] : ''
    const reason = !office
      ? 'Choose where this belongs'
      : prior
        ? 'Your earlier choice'
        : c.status === 'active'
          ? 'Already at a desk'
          : 'Matching folder'
    rows.push({
      ...c,
      office,
      reason,
      role: c.role ?? '',
      hq: !!c.hq,
      remember: c.remember ?? 'once',
      originalName: c.name,
      included: !!office && (c.status !== 'recent' || !!c.placed),
    })
  }
  return rows
}

/** @param {ReviewRow[]} rows */
export function placements(rows) {
  return rows
    .filter((r) => r.included && r.office)
    .map((r) => ({
      id: r.id,
      office: r.office,
      role: r.role.trim(),
      hq: r.hq,
      remember: r.remember,
      ...(r.name !== r.originalName ? { name: r.name.trim() } : {}),
    }))
}

/** @param {string} s @param {Named[]} entries */
function mentioned(s, entries) {
  const found = entries.filter(({ name }) => name && (' ' + s + ' ').includes(' ' + norm(name) + ' '))
  return found.length === 1 ? found[0] : undefined
}

// A deliberately narrow local vocabulary. Unmatched clauses stay in view
// so a user can choose directly. Never interpret a title as an instruction.
/** @param {ReviewRow[]} rows @param {Named[]} offices @param {string} text */
export function adjustLocally(rows, offices, text) {
  const edits = new Map()
  const missed = []
  for (const part of text.split(/[.;\n]+/).filter((p) => p.trim())) {
    const s = norm(part)
    const p =
      mentioned(s, rows) ??
      mentioned(
        s,
        rows.map((r) => ({ id: r.id, name: r.name.replace(/([a-z])([A-Z])/g, '$1 $2') })),
      ) ??
      (s.includes('reviewer')
        ? mentioned(
            'reviewer',
            rows
              .filter((r) => norm(r.name).includes('reviewer'))
              .map((r) => ({ id: r.id, name: 'reviewer' })),
          )
        : null)
    const dest = mentioned(s, offices)
    const edit = { ...edits.get(p?.id) }
    const role = part.match(/\b(?:handles|works on|role is)\s+(.+)$/i)?.[1]?.trim()
    if (!p) {
      missed.push(part.trim())
      continue
    }
    if (/\b(skip|exclude|ignore|leave out|remove)\b/.test(s)) edit.included = false
    else if (role && roleOk(role)) edit.role = role
    else if (/\b(hq|headquarters)\b/.test(s)) edit.hq = !/\b(drop|unpin|without)\b/.test(s)
    else if (dest && /\b(move|assign|send|put|group|keep|belongs|bring)\b/.test(s))
      Object.assign(edit, { office: dest.id, included: true })
    else {
      missed.push(part.trim())
      continue
    }
    edits.set(p.id, edit)
  }
  return {
    rows: rows.map((r) => (edits.has(r.id) ? { ...r, ...edits.get(r.id), reason: 'Your adjustment' } : r)),
    changed: edits.size,
    missed,
  }
}

// The optional provider receives aliases only. Aliases are tied to this
// in-memory snapshot and have no meaning to the write path.
/** @param {{offices:Named[], candidates:Candidate[]}} input @param {Record<string,string>} hints */
export function aliasProposal({ offices, candidates }, hints = {}) {
  const folders = new Map()
  const ids = offices.map((o) => o.id)
  return candidates.map((c, i) => {
    const folder = c.folderKey ?? c.folder
    if (!folders.has(folder)) folders.set(folder, 'folder' + (folders.size + 1))
    const hint = hints['p' + i]
    return {
      person: 'p' + i,
      folder: folders.get(folder),
      choices: (c.offices ?? []).filter((o) => ids.includes(o)).map((o) => 'o' + ids.indexOf(o)),
      ...(hint && roleOk(hint) ? { hint } : {}),
    }
  })
}

/** @param {ReviewRow[]} rows @param {Named[]} offices @param {unknown} advice */
export function fromAdvice(rows, offices, advice) {
  if (!Array.isArray(advice) || advice.length > rows.length) return
  const known = new Map()
  for (const a of advice) {
    if (
      !a ||
      typeof a !== 'object' ||
      Array.isArray(a) ||
      Object.keys(a).some((k) => !['person', 'office', 'role'].includes(k))
    )
      return
    const row = rows.find((_, i) => 'p' + i === a.person)
    const office = offices.find((_, i) => 'o' + i === a.office)
    if (!row || !office || !row.offices?.includes(office.id) || known.has(row.id) || !roleOk(a.role ?? ''))
      return
    known.set(row.id, { office: office.id, role: a.role?.trim() || row.role })
  }
  return rows.map((r) =>
    known.has(r.id) ? { ...r, ...known.get(r.id), included: true, reason: 'Maya’s suggestion' } : r,
  )
}
