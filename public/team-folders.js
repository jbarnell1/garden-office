import { isOpaque } from './contracts-identity.js'
import { request } from './api.js'

// Only split known implementation specialties. A role edited
// into free prose, the lead and the final reviewer stay entirely manual.
const writers =
  /^(?:UI builder|API builder|Data steward|Test engineer|Technical writer|Release engineer|Visual designer|Core developer)$/i
const fields = ['staged', 'unstaged', 'both', 'conflicts', 'untracked']
const id = (t) => (t.current ? null : t.id)
const scope = (trees) => JSON.stringify(trees.map((t) => [t.id, t.current, t.missing, t.label]))
const split = (m, i, all) => i > 0 && i < all.length - 1 && writers.test(m.role.trim())

// A linked personal folder is a distinct, deliberate choice on one desk.
// Worktree offers never inherit it, even when editing an earlier draft.
export function withTeamFolder(member, tree, catalog) {
  const { workspace, autoTree, autoHead, autoBranch, ...row } = member
  const linked = isOpaque(tree) && catalog.workspaces?.some((link) => link.id === tree && !link.missing)
  return { ...row, tree, ...(linked && { workspace: true }) }
}

const usable = (ctx) => ctx.git && ctx.trees.some((t) => !t.current && !t.missing)
const revision = (value) =>
  typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value) && !/^0+$/.test(value)
const branchName = (value) =>
  typeof value === 'string' &&
  /^[a-zA-Z0-9_][a-zA-Z0-9._/-]{0,159}$/.test(value) &&
  !/^head$/i.test(value) &&
  !value.includes('..') &&
  !value.endsWith('.') &&
  value.split('/').every((part) => part && !part.startsWith('.') && !part.endsWith('.lock'))

function gitIssue(row) {
  if (
    row?.status !== 'ready' ||
    !fields.every((k) => Number.isSafeInteger(row.counts?.[k]) && row.counts[k] >= 0)
  )
    return 'Git status unknown'
  if (row.counts.conflicts) return 'unresolved conflicts'
  return row.shared !== 0 || fields.some((k) => row.counts[k]) ? 'local changes' : ''
}

// A recommendation is a short-lived observation, never a reservation.
// Remember explicit choices by seat so renaming a desk cannot clear one.
export function folderAdvice(members, ctx, hosts, snapshot, chosen = new Set(), now = Date.now()) {
  const { trees, workers } = ctx
  const active = new Set()
  const current = trees.find((t) => t.current)
  for (const p of workers ?? []) {
    if (p.type === 'end' || p.type === 'stale') continue
    active.add(p.worktree === current?.id ? null : (p.worktree ?? null))
  }
  for (const p of hosts?.rows ?? []) if (p.state !== 'closed') active.add(p.tree)
  const planned = new Map()
  for (const m of members) planned.set(m.tree, (planned.get(m.tree) || 0) + 1)
  const { rows, at } = snapshot ?? {}
  const valid = !!(
    ctx.available !== false &&
    usable(ctx) &&
    current &&
    !current.missing &&
    Array.isArray(workers) &&
    Array.isArray(hosts?.rows) &&
    trees.filter((t) => t.current).length === 1 &&
    trees.every((t) => isOpaque(t.id)) &&
    !workers.some((p) => p.linked && !p.worktree && p.type !== 'end') &&
    !active.has(undefined) &&
    Number.isSafeInteger(at) &&
    at <= now + 1000 &&
    at >= now - 60000 &&
    Array.isArray(rows) &&
    rows.length === trees.length &&
    rows.every((r, i) => r?.tree === trees[i].id) &&
    new Set(trees.map((t) => t.id)).size === trees.length
  )
  const free = [],
    warnings = []
  const base = valid && rows[trees.indexOf(current)]
  for (const link of hosts?.workspaces ?? []) {
    if (planned.has(link.id) && active.has(link.id)) warnings.push(link.label + ' · another session here')
  }
  if (!trees.length && active.has(null) && planned.has(null)) warnings.push('Current · another session here')
  for (const [i, t] of trees.entries()) {
    if (t.missing) continue
    const tree = id(t)
    const room = planned.get(tree)
    const issue = [valid && gitIssue(rows[i]), active.has(tree) && 'another session here']
      .filter(Boolean)
      .join(' · ')
    if (room && issue) warnings.push(t.label + ' · ' + issue)
    if (
      valid &&
      !t.current &&
      !room &&
      !issue &&
      base.status === 'ready' &&
      branchName(base.branch) &&
      revision(base.head) &&
      rows[i].head === base.head &&
      branchName(rows[i].branch) &&
      !/^(main|master)$/i.test(rows[i].branch) &&
      rows[i].branch !== base.branch
    )
      free.push(t)
  }
  const offers = []
  for (const m of members.filter(split)) {
    if (!free.length) break
    if (chosen.has(m.seat) || m.tree !== null) continue
    if (planned.get(null) < 2 && !active.has(null)) continue
    offers.push({ seat: m.seat, tree: free.shift() })
    planned.set(null, planned.get(null) - 1)
  }
  return { offers, warnings, valid }
}

// Rebuild only the automatic portion. Manual seats, including an explicit
// choice of the current checkout, keep priority on every recheck.
export function assignFolders(members, ctx, hosts, snapshot, chosen, now) {
  const advice = folderAdvice(members, ctx, hosts, snapshot, chosen, now)
  const picks = new Map()
  for (const { seat, tree } of advice.offers) {
    const { head, branch } = snapshot.rows.find((row) => row.tree === tree.id)
    picks.set(seat, { tree: tree.id, autoTree: true, autoHead: head, autoBranch: branch })
  }
  return { picks, valid: advice.valid }
}

export function folderPanel(members, ctx) {
  if (!usable(ctx) || !members.some(split)) return ''
  return `<div class="tp-folders">
    <label class="chat-save"><input type="checkbox" data-auto-trees checked>Separate editing desks</label>
    <button type="button" data-check-trees>Recheck</button>
    <small data-folder-note aria-live="polite"></small>
  </div>`
}

export function folderChoices({ form, ctx, active, catalog, hosts, members, update }) {
  const check = form.querySelector('[data-check-trees]')
  const initial = scope(ctx().trees)
  const chosen = new Set()
  let snapshot,
    job,
    picks = new Map()
  const warnings = () => folderAdvice(members(), ctx(), hosts, snapshot, chosen).warnings
  if (!check) return { warnings, clear() {}, selection: members }
  const auto = form.querySelector('[data-auto-trees]')
  const submit = form.querySelector('[type=submit]')
  const note = form.querySelector('[data-folder-note]')
  const selects = [...form.querySelectorAll('[name=tree]')]
  const available = () =>
    form.isConnected &&
    !form.hidden &&
    active() &&
    form.getAttribute('aria-busy') !== 'true' &&
    scope(ctx().trees) === initial
  const manual = () => members().map((m) => (picks.has(m.seat) ? { ...m, tree: null } : m))
  function selection() {
    if (job) return
    return members().map((m) => {
      const pick = picks.get(m.seat)
      return pick && pick.tree === m.tree ? { ...m, ...pick } : m
    })
  }
  function clear() {
    job?.abort()
    job = undefined
    check.disabled = submit.disabled = false
  }
  function apply(next) {
    const seats = manual()
    picks = next
    seats.forEach((m, i) => {
      const pick = picks.get(m.seat)
      selects[i].value = pick?.tree ?? m.tree ?? ''
      update(i, pick)
    })
  }
  function render() {
    if (!auto.checked) {
      apply(new Map())
      form.querySelector('[role=status]').textContent = ''
      note.textContent = 'Manual folders. Choose a folder at each desk, including shared ones.'
      return
    }
    const next = assignFolders(manual(), ctx(), hosts, snapshot, chosen)
    if (!available() || !next.valid) {
      note.textContent =
        scope(ctx().trees) === initial
          ? 'Recheck worktrees or choose folders manually.'
          : 'Connected folders changed. Go back and suggest a new team.'
      return
    }
    apply(next.picks)
    form.querySelector('[role=status]').textContent = ''
    note.textContent = picks.size
      ? 'Auto uses clean worktrees at this commit with no known workers. Check each branch before starting.'
      : chosen.size
        ? 'Your folder choices take priority. Open a desk to change its folder.'
        : 'No automatic split. Choose folders at each desk or share the current folder.'
  }
  form.addEventListener('input', (event) => {
    const { name } = event.target
    if (!['tree', 'role'].includes(name)) return
    const i = selects.indexOf(event.target.closest('fieldset').elements.tree)
    const m = members()[i]
    if (name === 'tree') {
      chosen.add(m.seat)
      picks.delete(m.seat)
    } else if (picks.has(m.seat) && !writers.test(m.role)) {
      picks.delete(m.seat)
      selects[i].value = ''
    }
    update(i, picks.get(m.seat))
    if (!job && snapshot && auto.checked) render()
  })
  async function scan() {
    if (job || !auto.checked || !available()) return
    const controller = (job = new AbortController())
    const modal = form.closest('dialog')
    modal.addEventListener('close', clear, { once: true })
    check.disabled = submit.disabled = true
    note.textContent = 'Checking connected worktrees and open desks…'
    const started = Date.now()
    try {
      const [res, fresh] = await Promise.all([
        request('api/worktree-overview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Garden': 'worktree-overview' },
          body: JSON.stringify({ planning: true }),
          signal: controller.signal,
        }),
        catalog(),
      ])
      if (!res.ok) throw Error()
      const result = await res.json()
      if (controller.signal.aborted) return
      hosts = fresh
      snapshot = result.at >= started - 1000 ? result : undefined
      render()
    } catch {
      if (!controller.signal.aborted) {
        snapshot = undefined
        note.textContent = 'Couldn’t check worktrees. Recheck or choose folders manually.'
      }
    } finally {
      modal.removeEventListener('close', clear)
      if (job === controller) clear()
    }
  }
  auto.onchange = () => {
    check.hidden = !auto.checked
    if (auto.checked) scan()
    else {
      clear()
      render()
    }
  }
  check.onclick = scan
  const ready = scan()
  return { warnings, selection, clear, ready }
}
