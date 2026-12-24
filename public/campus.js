import { postcards, readPostcard } from './postcards.js'
import { locations, regionKey } from './climate.js'
import { officeLook, openRegion } from './look.js'

// Six offices to a harbor, so each one keeps its name and its own water.
export const harborSize = 6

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
    ...postcards.slice(3).map(({ link, light, title }, i) => ({
      name: title,
      key: new URL(link).hash,
      region: light.region,
      floors: 2,
      description: ['Watch the koi in Kyoto.', 'Visit a canal in Venice.', 'Meet the penguins in Cape Town.'][
        i
      ],
    })),
    ...furtherOut.map(({ card, ...row }) => ({ ...row, key: '#postcard=' + card, floors: 2 })),
  ].map((row) => ({ ...row, active: hash === row.key }))
}
// A second harbor. Landscapes repeat, and every office is still its own.
const furtherOut = [
  {
    name: 'Orchard',
    region: 'cascadia',
    card: '1.cascadia.Autumn.partly.905.73.57.3.6.isgpr',
    description: 'A second cedar studio, in autumn.',
  },
  {
    name: 'Field notes',
    region: 'socal',
    card: '1.socal.Spring.clear.690.64.52.2.7.irgspt',
    description: 'Another sun terrace, in poppy season.',
  },
  {
    name: 'Harbor desk',
    region: 'atlantic',
    card: '1.atlantic.Summer.clear.780.55.50.1.7.psgr',
    description: 'The boathouse in high summer.',
  },
]
// The same nine offices as looks to borrow in the example.
export function demoLooks() {
  return demoCampus('').flatMap(({ name, key }) => {
    const card = readPostcard(key)
    return card ? [{ key, name, look: officeLook({ display: card.light, studio: card.plan }) }] : []
  })
}
// Open ground in the example leads to an unarranged office on that coast.
export function demoPlot(rows) {
  const region = openRegion(rows.map((row) => row.region))
  return { plot: true, region, key: '#postcard=1.' + region + '.Spring.partly.640.64.52.2.7.sr' }
}

// Split what the host sent into buildings and the one piece of open ground.
/** @param {Array<{ plot?: boolean, active?: boolean }>} sent */
export function harbor(sent, page = 0) {
  const offices = sent.filter((row) => !row.plot)
  const pages = Math.max(1, Math.ceil(offices.length / harborSize))
  const at = Number.isInteger(page) && page > 0 && page < pages ? page : 0
  const start = at * harborSize
  return {
    offices,
    plot: sent.find((row) => row.plot),
    page: at,
    pages,
    start,
    rows: offices.slice(start, start + harborSize),
    next: (at + 1) % pages,
  }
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

export function intakeReason(counts) {
  if (counts?.approvals) return 'Review a permission request'
  if (counts?.questions) return 'Answer a question'
  if (counts?.waiting) return 'A local session may need you'
}

// Confirmed decisions precede observed waits. A shortcut cycles through
// one snapshot, preserving shelf order for equally actionable offices.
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
    const { approvals = 0, questions = 0 } = info ?? {}
    if (
      !info ||
      !recent(info.at, now) ||
      ![info.waiting, info.working, approvals, questions].every(
        (value) => Number.isSafeInteger(value) && value >= 0,
      ) ||
      approvals + questions > info.waiting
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
      ...(approvals && { approvals }),
      ...(questions && { questions }),
      ...(incomplete && { incomplete }),
      ...(shared && { shared }),
    })
    oldest = Math.min(oldest, info.at)
    if (info.waiting) waiting.push(index)
  }
  const rank = (i) => {
    const info = counts.get(rows[i].key)
    return info.approvals ? 0 : info.questions ? 1 : 2
  }
  waiting.sort((a, b) => rank(a) - rank(b))
  return {
    counts,
    missing,
    partial,
    overlap,
    waiting: waiting.length,
    fresh: (time) => time >= now && recent(oldest, time),
    next: (index) => {
      const position = waiting.indexOf(index)
      if (position !== -1) return waiting[position + 1] ?? waiting[0]
      if (index < 0 || waiting.some((i) => rank(i) < 2)) return waiting[0]
      return waiting.find((i) => i > index) ?? waiting[0]
    },
  }
}

// Centre the short final row. Z runs toward the viewer, so the bridges and
// the keyboard order form the same path on a tall or wide screen.
// Open ground and Headquarters come on top of the six. Nothing is moored to
// open ground, so no bridge starts or ends there.
export function campusPlan(n, aspect, { extra = 0, open = -1 } = {}) {
  if (!Number.isInteger(n) || n < 1 || n > harborSize + extra || !Number.isFinite(aspect) || aspect <= 0)
    throw RangeError('A harbor holds one to six projects.')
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
    if (i === open || (i === 1 && open === 0)) continue
    let next = 0
    let best = Infinity
    const { x, z } = sites[i]
    for (let j = 0; j < i; j++) {
      if (j === open) continue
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
