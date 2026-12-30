import { randomUUID } from 'node:crypto'
import { inventory } from './intake-inventory.mjs'
import { privateFile } from './private-file.mjs'
import { nameOk, roleOk } from '../public/contracts-home.js'

const stale = { status: 'stale' }
const habits = ['once', 'person', 'suggest', 'auto']
const scoped = (r) => ['auto', 'suggest'].includes(r.remember)
const matches = (r, p) =>
  r.origin === p.origin && r.checkout === p.checkout && r.provider === p.provider && r.link === p.link
const empty = () => ({ version: 1, paused: false, records: [] })
const fingerprint = (p) => [p.id, p.checkout, p.origin, p.link, p.status, p.card, p.activity].join(':')
const valid = (p) =>
  p &&
  typeof p.id === 'string' &&
  typeof p.office === 'string' &&
  roleOk(p.role) &&
  typeof p.hq === 'boolean' &&
  habits.includes(p.remember) &&
  (p.name === undefined || nameOk(p.name)) &&
  Object.keys(p).every((key) => ['id', 'office', 'role', 'hq', 'name', 'remember'].includes(key))

function present(info, state) {
  const offices = info.offices.map(({ stamp, ...o }) => o)
  const idFor = (stamp) => info.offices.find((o) => o.stamp === stamp)?.id
  const candidates = info.people.map((p) => {
    const direct = state.records.find((r) => matches(r, p) && r.id === p.id && idFor(r.dest))
    const rules = state.paused ? [] : state.records.filter((r) => matches(r, p) && scoped(r) && idFor(r.dest))
    const rule =
      !direct &&
      p.status === 'observed' &&
      p.activity &&
      p.offices.length === 1 &&
      new Set(rules.map((r) => r.dest)).size === 1 &&
      rules[0]
    const choice = direct || rule
    const origin = idFor(p.origin)
    const row = {
      id: p.id,
      origin,
      offices: p.offices.map(idFor).filter(Boolean),
      office: idFor(choice?.dest) ?? origin,
      name: direct?.name || p.name || 'Guest',
      provider: p.provider,
      folder: p.folder,
      folderKey: p.checkout,
      role: choice?.role ?? p.role ?? '',
      ...(direct?.name && { alias: direct.name }),
      status: p.status,
      placed: !!direct || rule?.remember === 'auto',
      hq: !!direct?.hq,
      remember: direct?.remember ?? 'once',
      suggested: !!rule,
      activity: p.activity,
      ...(p.card && { recent: p.card }),
      ...(p.status !== 'recent' && { session: p.session }),
    }
    return row
  })
  return {
    offices,
    candidates,
    skipped: info.skipped,
    paused: state.paused,
    receipt: state.last?.receipt,
    rules: state.records.map((r) => ({
      name: r.name ?? candidates.find((p) => p.id === r.id)?.name,
      id: r.id,
      provider: r.provider,
      folder: r.folder,
      office: idFor(r.dest),
      remember: r.remember,
    })),
  }
}

// A single atomic private record for directory changes. None of the writer,
// project permission or provider state stores are writable here.
export function createIntake(ports) {
  const store = ports.store ?? privateFile(ports.directory, 'garden-arrangements.json')
  const scan = ports.scan ?? inventory,
    now = ports.now ?? Date.now
  const stamps = new Map(),
    seen = new Set()
  let snapshot,
    writing = false,
    epoch = 0
  const load = () => {
    const state = store.read() ?? empty()
    if (state.version !== 1 || !Array.isArray(state.records) || state.records.length > 256)
      throw Error('Invalid directory')
    return state
  }
  const save = (state) => {
    if (state.records.length > 256 || Buffer.byteLength(JSON.stringify(state)) > 250000)
      return { status: 'full' }
    store.save(state)
    epoch++
    snapshot = undefined
    return { status: 'ok' }
  }
  async function intake(req, current = () => true) {
    if (!req || !current() || writing) return stale
    const state = load()
    if (req.action === 'undo') {
      if (!state.last || req.receipt !== state.last.receipt) return stale
      const { before, applied } = state.last
      return { ...save({ ...state, records: before, last: undefined }), undone: applied.length, conflicts: 0 }
    }
    if (req.action === 'pause' && typeof req.paused === 'boolean') {
      seen.clear()
      const result = save({ ...state, paused: req.paused })
      return result
    }
    if (req.action === 'forget') {
      seen.delete(req.id)
      const item = state.records.find((r) => r.id === req.id)
      if (!item) return stale
      return save({ ...state, records: state.records.filter((r) => r !== item), last: undefined })
    }
    // Restore only the current office. No history enumeration, provider
    // lookup or cross-office inventory on launch.
    if (req.action === 'display' || req.action === 'displayVisit') {
      const visiting = req.action === 'displayVisit'
      if (!state.records.length) return { status: 'ok', labels: [] }
      const row = ports.projects.list().find((o) => o.active)
      if (!row) return stale
      const projects = { list: () => [row], intakeSource: ports.projects.intakeSource }
      const before = epoch
      const saved = visiting
        ? await scan({ ...ports, projects }, current)
        : await scan({ ...ports, projects, recent: async () => [] }, current, state.records)
      if (!saved || !current() || epoch !== before) return stale
      if (visiting) {
        const match = present(saved, state).candidates.find((c) => c.id === req.id)
        return match ? { status: 'ok', row: match } : stale
      }
      const labels = present(saved, state)
        .candidates.filter((c) => c.placed && c.session && (c.alias || c.role))
        .map(({ session, provider, alias, role }) => ({ session, provider, alias, role }))
      return { status: 'ok', labels }
    }
    const arrivals = req.action === 'arrivals'
    const applying = req.action === 'apply'
    if (!applying && !arrivals && req.action !== 'discover') return stale
    const rules = state.records.filter(scoped)
    if (arrivals && (state.paused || !rules.length)) return { status: 'ok', arrivals: [] }
    const original = snapshot
    if (applying) {
      if (typeof req.requestId !== 'string' || !/^[0-9a-f-]{36}$/.test(req.requestId)) return stale
      if (req.requestId === state.last?.requestId) {
        const { receipt, applied, stale: ids } = state.last
        return { status: 'ok', receipt, applied, stale: ids }
      }
      if (
        !original ||
        original.revision !== req.revision ||
        now() >= original.until ||
        !Array.isArray(req.placements) ||
        !req.placements.length ||
        req.placements.length > 256 ||
        !req.placements.every(valid) ||
        new Set(req.placements.map((p) => p.id)).size !== req.placements.length
      )
        return stale
      writing = true
    }
    const at = epoch,
      until = now() + 12000
    const fresh = () => current() && at === epoch && now() < until
    let timer
    try {
      const info = await Promise.race([
        scan(ports, fresh, arrivals ? rules : undefined),
        new Promise((resolve) => {
          timer = setTimeout(resolve, 12000)
        }),
      ])
      if (!fresh() || !info) return stale
      for (const o of info.offices) stamps.set(o.id, o.stamp)
      const display = present(info, state)
      if (arrivals) {
        const items = display.candidates.filter((c) => c.suggested && !seen.has(c.id))
        for (const item of items) seen.add(item.id)
        return { status: 'ok', arrivals: items }
      }
      if (!applying) {
        snapshot = { revision: randomUUID(), until: now() + 300000, info }
        return { status: 'ok', revision: snapshot.revision, ...display }
      }
      if (original !== snapshot) return stale
      const applied = [],
        changed = [],
        records = new Map(state.records.map((r) => [r.id, r]))
      for (const pick of req.placements) {
        const before = original.info.people.find((p) => p.id === pick.id)
        const dest = original.info.offices.find((o) => o.id === pick.office)?.stamp
        const p = info.people.find((p) => p.id === pick.id)
        if (
          !before ||
          !dest ||
          !info.offices.some((o) => o.id === pick.office && o.stamp === dest) ||
          !p ||
          fingerprint(before) !== fingerprint(p) ||
          (scoped(pick) && !p.activity)
        ) {
          changed.push(pick.id)
          continue
        }
        const { id, provider, checkout, link, origin, folder } = p
        if (scoped(pick)) {
          for (const [key, record] of records)
            if (matches(record, p) && scoped(record)) records.set(key, { ...record, remember: 'person' })
        }
        records.set(id, {
          id,
          provider,
          checkout,
          link,
          origin,
          folder,
          dest,
          role: pick.role,
          name: pick.name ?? records.get(id)?.name,
          hq: pick.hq,
          remember: pick.remember,
        })
        applied.push(id)
        seen.add(id)
      }
      if (!applied.length) return stale
      const receipt = randomUUID()
      const result = save({
        ...state,
        records: [...records.values()],
        last: {
          receipt,
          requestId: req.requestId,
          before: state.records,
          applied,
          stale: changed,
        },
      })
      return { ...result, receipt, applied, stale: changed }
    } finally {
      clearTimeout(timer)
      if (applying) writing = false
    }
  }
  intake.forgetOffice = (key) => {
    const stamp = stamps.get(key)
    epoch++
    snapshot = undefined
    const state = load()
    if (stamp)
      save({
        ...state,
        records: state.records.filter((r) => r.origin !== stamp && r.dest !== stamp),
        last: undefined,
      })
  }
  return intake
}
