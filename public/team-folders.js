import { request } from './api.js'

// Only offer a split for known implementation specialties. A role edited
// into free prose, the lead and the final reviewer stay entirely manual.
const writers =
  /^(?:UI builder|API builder|Data steward|Test engineer|Technical writer|Release engineer|Visual designer|Core developer)$/i
const fields = ['staged', 'unstaged', 'both', 'conflicts', 'untracked']
const id = (t) => (t.current ? null : t.id)
const scope = (trees) => JSON.stringify(trees.map((t) => [t.id, t.current, t.missing, t.label]))
const split = (m, i, all) => i > 0 && i < all.length - 1 && writers.test(m.role.trim())
const usable = (ctx) => ctx.git && ctx.trees.some((t) => !t.current && !t.missing)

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
    trees.every((t) => /^[a-f0-9]{24}$/.test(t.id)) &&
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
  if (!trees.length && active.has(null) && planned.has(null)) warnings.push('Current · another session here')
  for (const [i, t] of trees.entries()) {
    if (t.missing) continue
    const tree = id(t)
    const room = planned.get(tree)
    const issue = [valid && gitIssue(rows[i]), active.has(tree) && 'another session here']
      .filter(Boolean)
      .join(' · ')
    if (room && issue) warnings.push(t.label + ' · ' + issue)
    if (valid && !t.current && !room && !issue) free.push(t)
  }
  const offers = []
  for (const m of members.filter(split)) {
    if (!free.length) break
    if (chosen.has(m.seat) || m.tree !== null) continue
    if (planned.get(null) < 2 && !active.has(null)) continue
    offers.push({ seat: m.seat, tree: free.shift() })
  }
  return { offers, warnings, valid }
}

export function folderPanel(members, ctx) {
  if (!usable(ctx) || !members.some(split)) return ''
  return (
    '<div class="tp-folders"><button type="button" data-check-trees>Check worktrees</button>' +
    '<small data-folder-note aria-live="polite">Find separate folders for parallel edits. Sharing a folder is still an option.</small>' +
    '<div data-folder-offers></div></div>'
  )
}

export function folderChoices({ form, ctx, active, catalog, hosts, members }) {
  const check = form.querySelector('[data-check-trees]')
  const initial = scope(ctx().trees)
  const chosen = new Set()
  let snapshot, job
  const advice = () => folderAdvice(members(), ctx(), hosts, snapshot, chosen)
  const warnings = () => advice().warnings
  if (!check) return { warnings, clear() {} }
  const offers = form.querySelector('[data-folder-offers]')
  const note = form.querySelector('[data-folder-note]')
  const intro = note.textContent
  const available = () =>
    form.isConnected &&
    !form.hidden &&
    active() &&
    form.getAttribute('aria-busy') !== 'true' &&
    scope(ctx().trees) === initial
  function clear() {
    job?.abort()
    job = undefined
    snapshot = undefined
    offers.replaceChildren()
    note.textContent = intro
    check.disabled = false
  }
  function stale() {
    clear()
    note.textContent =
      scope(ctx().trees) === initial
        ? 'The choices changed. Check worktrees again.'
        : 'Connected folders changed. Go back and suggest a new team.'
  }
  function render() {
    if (!snapshot) return
    const next = advice()
    if (!available() || !next.valid) return stale()
    offers.replaceChildren()
    note.textContent = [
      next.offers.length
        ? 'Suggested folders had no changes or known workers. Check the branch before use.'
        : 'No further splits suggested. Choose folders at each desk.',
      ...next.warnings,
    ].join(' · ')
    for (const { seat, tree } of next.offers) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = 'Desk ' + seat + ' → ' + tree.label
      button.onclick = () => {
        if (!available() || !advice().offers.some((o) => o.seat === seat && o.tree.id === tree.id)) {
          stale()
        } else {
          const index = members().findIndex((m) => m.seat === seat)
          const select = form.querySelectorAll('[name=tree]')[index]
          select.value = tree.id
          select.dispatchEvent(new Event('input', { bubbles: true }))
        }
        check.focus({ preventScroll: true })
      }
      offers.append(button)
    }
  }
  form.addEventListener('input', (event) => {
    if (event.target.name === 'tree') {
      const index = [...form.querySelectorAll('[name=tree]')].indexOf(event.target)
      chosen.add(members()[index].seat)
    }
    if (['role', 'tree'].includes(event.target.name)) render()
  })
  check.onclick = async () => {
    if (job || check.disabled) return
    if (!available()) return stale()
    const controller = (job = new AbortController())
    const modal = form.closest('dialog')
    modal.addEventListener('close', clear, { once: true })
    offers.replaceChildren()
    snapshot = undefined
    check.disabled = true
    note.textContent = 'Checking connected worktrees and open conversations…'
    const started = Date.now()
    try {
      const [res, fresh] = await Promise.all([
        request('api/worktree-overview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Garden': 'worktree-overview' },
          body: '{}',
          signal: controller.signal,
        }),
        catalog(),
      ])
      if (!res.ok) throw Error()
      const result = await res.json()
      if (controller.signal.aborted) return
      if (!available() || result.at < started - 1000) return stale()
      hosts = fresh
      snapshot = result
      render()
    } catch {
      if (!controller.signal.aborted)
        note.textContent = 'Couldn’t check worktrees. Choose folders at each desk.'
    } finally {
      modal.removeEventListener('close', clear)
      if (job === controller) {
        job = undefined
        check.disabled = false
        if (available() && document.activeElement === document.body) check.focus({ preventScroll: true })
      }
    }
  }
  return { warnings, clear }
}
