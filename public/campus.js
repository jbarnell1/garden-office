import { postcards } from './postcards.js'
import { locations, regionKey } from './climate.js'

// The public campus contains only authored examples and predefined routes.
// Native offices are addressed by ephemeral keys, never paths or hash strings.
export function demoCampus(hash) {
  return [
    {
      name: 'Canopy',
      key: '#morning',
      region: 'cascadia',
      floors: 2,
      description: 'Find the approval waiting upstairs.',
    },
    {
      name: 'Sun terrace',
      key: new URL(postcards[1].link).hash,
      region: 'socal',
      floors: 1,
      description: 'Explore a sunlit planning loft.',
    },
    {
      name: 'Snow day',
      key: new URL(postcards[2].link).hash,
      region: 'atlantic',
      floors: 2,
      snow: true,
      description: 'Visit a winter studio by the lighthouse.',
    },
  ].map((row) => ({ ...row, active: hash === row.key }))
}

export function officeLabel(row) {
  return row.duplicate ? row.name + ' · ' + row.number : row.name
}
export function describeOffice(row) {
  if (row.counts && row.count) return row.count + (row.count === 1 ? ' Claude session' : ' Claude sessions')
  const region = locations[regionKey(row.region)] ?? 'Garden Office'
  return row.floors ? region + ' · ' + row.floors + (row.floors === 1 ? ' floor' : ' floors') : region
}

const recent = (at, now) => Number.isFinite(at) && at <= now && now - at < 60000

export function activityLabel(counts, now) {
  if (!counts) return
  const { at, waiting, working } = counts
  if (!recent(at, now)) return
  if (waiting) return waiting + ' waiting'
  if (working) return working + ' working'
  if (counts.incomplete) return 'Check incomplete'
  if (counts.shared) return 'Counted elsewhere'
  return 'No recent activity'
}

// One reading belongs to the open map. A shortcut moves through its
// waiting islands in map order without asking for the hook files again.
export function officeReading(rows, result, now = Date.now()) {
  if (!Array.isArray(result)) throw Error('No office counts')
  const counts = new Map()
  const waiting = []
  let oldest = now
  let missing = 0,
    partial = false,
    overlap = false
  for (const [index, row] of rows.entries()) {
    if (row.active) continue
    const info = result.find((entry) => entry?.key === row.key)?.counts
    if (
      !info ||
      !recent(info.at, now) ||
      ![info.waiting, info.working].every((value) => Number.isSafeInteger(value) && value >= 0)
    ) {
      missing++
      continue
    }
    const incomplete = info.incomplete === true
    const shared = Number.isSafeInteger(info.shared) && info.shared > 0 ? info.shared : 0
    partial ||= incomplete
    overlap ||= !!shared
    counts.set(row.key, {
      at: info.at,
      waiting: info.waiting,
      working: info.working,
      ...(incomplete && { incomplete }),
      ...(shared && { shared }),
    })
    oldest = Math.min(oldest, info.at)
    if (info.waiting) waiting.push(index)
  }
  return {
    counts,
    missing,
    partial,
    overlap,
    waiting: waiting.length,
    fresh: (time) => time >= now && recent(oldest, time),
    next: (index) => waiting.find((i) => i > index) ?? waiting[0],
  }
}

// Centre the short final row. Z runs toward the viewer, so the bridges and
// the keyboard order form the same path on a tall or wide screen.
export function campusPlan(n, aspect) {
  if (!Number.isInteger(n) || n < 1 || n > 6 || !Number.isFinite(aspect) || aspect <= 0)
    throw RangeError('A campus holds one to six projects.')
  const cols = Math.min(
    n,
    aspect < 0.72
      ? n === 2 || (n === 3 && aspect < 0.61)
        ? 1
        : 2
      : n === 4 && aspect < 2.1
        ? 2
        : aspect < 1.21
          ? 2
          : 3,
  )
  const rows = Math.ceil(n / cols)
  const sites = Array.from({ length: n }, (_, index) => {
    const r = Math.floor(index / cols)
    const i = index % cols
    const count = Math.min(cols, n - r * cols)
    const x = (i - (count - 1) / 2) * 25 + (cols === 1 && rows > 1 ? (r % 2 ? 4 : -4) : 0)
    const z =
      (r - (rows - 1) / 2) * 31 + (rows === 1 ? (n === 3 ? [1, 11, -4][i] : i % 2 ? 3 : -3) : i % 2 ? 1 : -1)
    return { x, z, turn: (i + r) % 2 ? 0.32 : -0.32 }
  })
  const links = []
  for (let i = 1; i < sites.length; i++) {
    let next = 0
    let best = Infinity
    const { x, z } = sites[i]
    for (let j = 0; j < i; j++) {
      const len = Math.hypot(sites[j].x - x, sites[j].z - z)
      if (len < best) {
        best = len
        next = j
      }
    }
    links.push([next, i])
  }
  return { sites, links, cols, rows }
}
