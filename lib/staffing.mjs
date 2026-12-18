import { gitReader } from './git.mjs'
import { historyNote, overlapNote } from '../public/contracts-history.js'
const DAY = 86400
const MAX_COMMITS = 120

// Each commit can count towards several areas, but at most once per area.
// "solo" means the only classified area in that commit, not a single author.
export const sampleSummary = {
  status: 'sample',
  commits: 64,
  days: 28,
  pairing: { areas: ['Interface', 'Services'], commits: 7 },
  areas: [
    { name: 'Interface', commits: 27, solo: 12 },
    { name: 'Services', commits: 21, solo: 8 },
    { name: 'Tests', commits: 16, solo: 4 },
    { name: 'Documentation', commits: 11, solo: 7 },
    { name: 'Data', commits: 9, solo: 1 },
    { name: 'Delivery', commits: 4, solo: 1 },
  ],
}

// Only fixed labels leave this module. Never use a project string in a voice,
// role title, error message or client-facing explanation.
const categories = [
  [
    'Tests',
    /(^|\/)(__tests__|tests?|specs?|e2e|fixtures|cypress|playwright)(\/|$)|[._-](test|spec)\.|\/test_[^/]+\.py$/,
  ],
  ['Documentation', /(^|\/)(docs?|guides?|manual|wiki)\/|\.(mdx?|rst|adoc)$|\/(readme|changelog)(\.|$)/],
  [
    'Delivery',
    /(^|\/)(\.github|\.gitlab|ci|infra|deploy|k8s|terraform|docker|ops)\/|\/(dockerfile|jenkinsfile|\.gitlab-ci\.yml|compose\.ya?ml)|\.tf$/,
  ],
  ['Data', /(^|\/)(data|db|database|migrations?|schemas?|models?|prisma)\/|\.(sql|prisma|parquet|csv)$/],
  ['Visual assets', /\.(png|jpe?g|svg|webp|avif|gif|blend|glb|gltf|woff2?|ttf|fig)$/],
  [
    'Interface',
    /(^|\/)(frontend|ui|views?|components?|client|pages|web|styles?|screens?)\/|\.(tsx|jsx|html?|vue|svelte|[ls]ess|s?css|sass)$/,
  ],
  [
    'Services',
    /(^|\/)(backend|server|services?|api|routes?|controllers?|endpoints?|handlers?)\/|\.(graphql|proto)$/,
  ],
  [
    'Core',
    /(^|\/)(lib|src|packages|core)\/|\.(m?[jt]s|cjs|py|go|rb|php|rs|cs|java|kt|swift|cpp|c|h|dart|scala|ex|lua|sh|ps1)$/,
  ],
]

export function classify(path) {
  const name = '/' + path.toLowerCase()
  if (/\/(node_modules|vendor|dist|coverage|\.next|build|generated|target)\/|\.min\.(js|css)$/.test(name))
    return
  return categories.find(([, pattern]) => pattern.test(name))?.[0]
}

function failure(error) {
  let issue = 'unreadable'
  if (error.code === 'ENOENT') issue = 'git'
  else if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') issue = 'size'
  else if (error.killed) issue = 'timeout'
  else if (error.code === 128 && /not a git repository/i.test(error.stderr)) issue = 'folder'
  return { status: 'unavailable', issue }
}

// Keep commit IDs in memory only until the samples from related checkouts
// can be deduplicated. No paths or free-form Git text enter a plan.
export async function readChanges(projectPath, timeout) {
  if (typeof projectPath !== 'string' || !projectPath.trim()) return { status: 'unavailable' }
  const git = gitReader(projectPath, timeout)

  let history
  try {
    await git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'])
  } catch (err) {
    return err.code === 1 ? { status: 'empty' } : failure(err)
  }
  try {
    const { stdout } = await git([
      'log',
      '--root',
      '--no-merges',
      '--no-renames',
      '--no-show-signature',
      '--no-notes',
      '--no-decorate',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      '--relative',
      '--max-count=' + MAX_COMMITS,
      '--format=%x00%H %ct',
      '--name-only',
      '-z',
      'HEAD',
      '--',
      '.',
    ])
    history = stdout
  } catch (error) {
    return failure(error)
  }
  if (!history) return { status: 'empty' }
  const changes = []
  // Git never allows NULs in paths. Two NULs separate commits and one
  // separates names, including filenames containing spaces or line breaks.
  for (const part of history.slice(1).split('\0\0')) {
    const [header, ...paths] = part.split('\0')
    const match = /^([a-f0-9]{40}|[a-f0-9]{64}) (\d+)$/.exec(header)
    if (!match || !Number.isSafeInteger(Number(match[2]))) continue
    const touched = new Set(paths.map((path) => classify(path.replace(/^\n/, ''))).filter(Boolean))
    changes.push({ id: match[1], at: Number(match[2]), touched })
  }
  return changes.length ? { status: 'ok', changes } : { status: 'unavailable' }
}

// Repeated overlap in the same pair of checkouts is a prompt to ask about
// a boundary, never proof of a dependency. Ignore mirrored commits entirely
// here. A single busy day counts once, however many commits it contains.
function linkedOverlap(recent) {
  const days = new Map()
  const pairs = new Map()
  for (const { origin, at, touched } of recent) {
    if (origin === null || !touched.size) continue
    const date = Math.floor(at / DAY)
    const seen = days.get(date) ?? []
    for (const prior of seen) {
      if (prior.origin === origin) continue
      for (const area of touched) {
        for (const other of prior.touched) {
          if (area === other) continue
          const names = [area, other].sort()
          const key =
            origin < prior.origin
              ? [origin, area, prior.origin, other].join('/')
              : [prior.origin, other, origin, area].join('/')
          const pair = pairs.get(key) ?? { areas: names, days: new Set() }
          pair.days.add(date)
          pairs.set(key, pair)
        }
      }
    }
    seen.push({ origin, touched })
    days.set(date, seen)
  }
  const [best] = [...pairs.values()].sort(
    (a, b) => b.days.size - a.days.size || a.areas.join().localeCompare(b.areas.join()),
  )
  if (best?.days.size >= 2) return { areas: best.areas, days: best.days.size }
}

export function summarizeChanges(samples) {
  const unique = new Map()
  for (const [origin, sample] of samples.entries()) {
    for (const change of sample.changes ?? []) {
      const existing = unique.get(change.id)
      if (!existing) unique.set(change.id, { ...change, origin, touched: new Set(change.touched) })
      else {
        existing.origin = null
        for (const area of change.touched) existing.touched.add(area)
      }
    }
  }
  if (!unique.size) {
    const empty = samples.some((row) => row.status === 'empty')
    const issue = !empty && samples.find((row) => row.issue)?.issue
    return {
      status: empty ? 'empty' : 'unavailable',
      ...(issue && { issue }),
      commits: 0,
      days: 0,
      areas: [],
    }
  }
  const counts = new Map()
  const pairs = new Map()
  const dates = []
  // Ties must not depend on which checkout finished reading first.
  const recent = [...unique.values()]
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
    .slice(0, MAX_COMMITS)
  const overlap = samples.length > 1 && linkedOverlap(recent)
  for (const { at, touched } of recent) {
    dates.push(Math.floor(at / DAY))
    for (const name of touched) {
      for (const other of touched) {
        if (name >= other) continue
        const key = name + '/' + other
        const pair = pairs.get(key) ?? { areas: [name, other], commits: 0 }
        pair.commits++
        pairs.set(key, pair)
      }
      const area = counts.get(name) ?? { name, commits: 0, solo: 0 }
      area.commits++
      if (touched.size === 1) area.solo++
      counts.set(name, area)
    }
  }
  const [pairing] = [...pairs.values()].sort((a, b) => b.commits - a.commits)
  return {
    status: 'ok',
    ...(overlap && { overlap }),
    ...(pairing?.commits >= 2 && { pairing }),
    commits: dates.length,
    days: Math.max(...dates) - Math.min(...dates) + 1,
    areas: [...counts.values()].sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name)),
  }
}

export async function analyzeRepo(projectPath) {
  return summarizeChanges([await readChanges(projectPath)])
}

const specialties = new Map([
  ['Interface', ['UI builder', 'studio', 'Describe the interaction from the user’s point of view.']],
  ['Services', ['API builder', 'github', 'Give a concrete request and its expected response.']],
  ['Data', ['Data steward', 'planning', 'Explain the data change and how to check it.']],
  ['Tests', ['Test engineer', 'github', 'Show the smallest example that would catch the regression.']],
  ['Documentation', ['Technical writer', 'studio', 'Use plain language and one short example.']],
  ['Delivery', ['Release engineer', 'github', 'Lead with readiness, blockers and a rollback option.']],
  ['Visual assets', ['Visual designer', 'studio', 'Explain one visual choice and its intended effect.']],
  ['Core', ['Core developer', 'studio', 'State the behavior change and the assumption behind it.']],
])

const options = [
  [
    'Planner',
    'planning',
    'Separate parallel tasks from dependencies.',
    'Sketch the next two steps and their dependencies.',
  ],
  [
    'Liaison',
    'teams',
    'Prepare a short handoff for collaborators.',
    'Close with the decision the reader needs to make.',
  ],
  [
    'Intake editor',
    'front',
    'Gather incoming requests and clarify their scope.',
    'Open with the request in one sentence.',
  ],
  ['Researcher', 'studio', 'Check assumptions against references.', 'Pair each finding with its source.'],
  [
    'Accessibility reviewer',
    'review',
    'Check keyboard access and legibility.',
    'Describe the barrier and who it affects.',
  ],
  [
    'Change investigator',
    'github',
    'Trace an unexpected change through earlier revisions.',
    'Distinguish what changed from what is still uncertain.',
  ],
  [
    'Archivist',
    'studio',
    'Preserve decisions for future contributors.',
    'Capture the decision and one reason for it.',
  ],
  ['Editor', 'review', 'Check the final explanation for clarity.', 'Put the most useful takeaway first.'],
]

// Repeated observed work can fill seats that would otherwise be generalists.
// The lead and independent reviewer remain first for project continuity.
const activityRoles = [
  ['handoff', 'Subagent handoffs', options[0]],
  ['teams', 'Teams activity', options[1]],
  ['github', 'GitHub activity', options[5]],
  ['test', 'Test activity', specialties.get('Tests')],
  ['plan', 'Planning activity', options[0]],
  ['read', 'Research activity', options[3]],
]

function coordination(history, workflow, seats) {
  const tips = []
  if (history.overlap) tips.push(overlapNote(history.overlap))
  const { pairing } = history
  if (pairing && pairing.areas.every((name) => specialties.has(name))) {
    const areas = pairing.areas.join(' and ')
    tips.push(`${areas} changed together in ${pairing.commits} commits. Review both in one pass.`)
  }
  const signals = workflow?.signals
  if (signals?.handoff)
    tips.push(
      seats > 1
        ? 'Keep a desk near the lead for incoming subagents. Return results to the parent session.'
        : 'Let the lead check each subagent handoff before starting the next task.',
    )
  if (signals?.waiting) tips.push('Check requests in the host before scheduling dependent work.')
  if (signals?.write >= 2 && !signals.test)
    tips.push('Edits recur without a test signal. Check how changes were verified in the host.')
  if (!tips.length)
    tips.push(
      seats > 1
        ? 'Let the lead define the goal and the reviewer check it before the final handoff.'
        : 'Keep planning and verification with the lead until work starts to overlap.',
    )
  return tips
}

export function recommend(history, count = 'auto', workflow) {
  if (count !== 'auto' && (!Number.isInteger(count) || count < 1 || count > 50)) {
    throw new RangeError('Choose auto or a whole number from 1 to 50.')
  }
  const { commits, areas, status } = history
  // Repeated solo changes suggest separable work. Protect against overstaffing
  // tiny samples, blanket edits and a few isolated files in larger projects.
  const known = areas.filter((area) => specialties.has(area.name) && area.commits > 0)
  const streams = known.filter((area) => area.commits >= Math.max(3, commits * 0.1) && area.solo >= 2)
  const sparse = commits < 6 || !known.length
  const gitSeats = sparse ? 1 : 2 + Math.max(0, streams.length - 1)
  const repeated = workflow?.repeated ?? 0
  const suggested = Math.max(gitSeats, repeated)
  const seats = count === 'auto' ? suggested : count
  const dominant = streams[0] ?? known[0]
  let reason
  if (repeated > gitSeats)
    reason = `At least ${repeated} workers signaled activity within 90 seconds on multiple days. Reserve ${repeated} desks to cover that overlap.`
  else if (status === 'unavailable')
    reason = historyNote(history) + ' Start with one generalist or choose a team size.'
  else if (!commits) reason = 'No relevant commits yet. Start with one generalist.'
  else if (sparse)
    reason = 'Too little classified history to justify splitting the work. Start with one generalist.'
  else if (streams.length < 2)
    reason = 'Few areas change independently. Try one lead and a separate reviewer.'
  else
    reason = `${streams.length} areas regularly change on their own. Try a lead covering ${dominant.name}, one specialist per other area and a reviewer.`

  const roles = []
  function add(title, room, why, voice) {
    if (roles.length < seats && !roles.some((role) => role.title === title))
      roles.push({ title, reason: why, room, voice })
  }
  const leadWork = dominant
    ? `Cover ${dominant.name} (${dominant.commits} of ${commits} changes) and coordinate the brief.`
    : 'Keep the goal and the final handoff together.'
  add('Project lead', 'front', leadWork, 'Lead with the goal and one next step.')
  add(
    'Reviewer',
    'review',
    'Check the result independently against the original goal.',
    'Name the strongest evidence and the biggest open question.',
  )
  // Give the lead's own area a dedicated seat only after all other
  // independent streams have owners. Preserve seat order when sizing up.
  function addSpecialist(area) {
    const [title, room, voice] = specialties.get(area.name)
    const why = `${area.name} appears in ${area.commits} of ${commits} commits.`
    add(title, room, why, voice)
  }
  if (!sparse) streams.slice(1).forEach(addSpecialist)
  for (const [key, label, role] of activityRoles) {
    const days = workflow?.signals[key]
    if (days >= 2) add(role[0], role[1], `${label} on ${days} days.`, role.at(-1))
  }
  if (dominant) addSpecialist(dominant)
  known.forEach(addSpecialist)
  if (dominant && roles.some((role) => role.title === specialties.get(dominant.name)[0])) {
    roles[0].reason = 'Keep the goal and the final handoff together.'
  }
  for (const role of options) add(...role)
  for (let i = 1; roles.length < seats; i++) {
    add(
      `Reserve ${i}`,
      'studio',
      'Keep this seat open until there is a separate task.',
      'Summarize the assigned task in one sentence.',
    )
  }
  return {
    suggested,
    count: seats,
    reason,
    roles,
    workflow,
    coordination: coordination(history, workflow, seats),
  }
}
