import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const DAY = 86400
const MAX_COMMITS = 120

// Each commit can count towards several areas, but at most once per area.
// "solo" means the only classified area in that commit, not a single author.
export const sampleSummary = {
  status: 'sample',
  commits: 64,
  days: 28,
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

function classify(path) {
  const name = '/' + path.toLowerCase()
  if (/\/(node_modules|vendor|dist|coverage|\.next|build|generated|target)\/|\.min\.(js|css)$/.test(name))
    return
  return categories.find(([, pattern]) => pattern.test(name))?.[0]
}

function summary(status) {
  return { status, commits: 0, days: 0, areas: [] }
}

export async function analyzeRepo(projectPath) {
  if (typeof projectPath !== 'string' || !projectPath.trim()) return summary('unavailable')
  // Ignore an inherited Git directory, extra configuration and tracing. Do
  // not fetch missing objects in partial clones or run external diff drivers.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_ALLOW_PROTOCOL: '',
    GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
  })
  const git = (args) =>
    run('git', ['--no-pager', '--no-replace-objects', ...args], {
      cwd: projectPath,
      windowsHide: true,
      env,
      timeout: 6000,
      maxBuffer: 4 * 1024 * 1024,
    })

  let history
  try {
    await git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'])
  } catch (err) {
    return summary(err.code === 1 ? 'empty' : 'unavailable')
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
      '--format=%x00%ct',
      '--name-only',
      '-z',
      'HEAD',
      '--',
      '.',
    ])
    history = stdout
  } catch {
    return summary('unavailable')
  }
  if (!history) return summary('empty')

  const counts = new Map()
  const dates = []
  // Git never allows NULs in paths. Two NULs separate commits and one
  // separates names, including filenames containing spaces or line breaks.
  for (const part of history.slice(1).split('\0\0')) {
    const [timestamp, ...paths] = part.split('\0')
    if (!/^\d+$/.test(timestamp)) continue
    dates.push(Math.floor(Number(timestamp) / DAY))
    const touched = new Set(paths.map((path) => classify(path.replace(/^\n/, ''))).filter(Boolean))
    for (const name of touched) {
      const area = counts.get(name) ?? { name, commits: 0, solo: 0 }
      area.commits++
      if (touched.size === 1) area.solo++
      counts.set(name, area)
    }
  }
  if (!dates.length) return summary('unavailable')
  return {
    status: 'ok',
    commits: dates.length,
    days: Math.max(...dates) - Math.min(...dates) + 1,
    areas: [...counts.values()].sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name)),
  }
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

export function recommend(history, count = 'auto') {
  if (count !== 'auto' && (!Number.isInteger(count) || count < 1 || count > 50)) {
    throw new RangeError('Choose auto or a whole number from 1 to 50.')
  }
  const { commits, areas, status } = history
  // Repeated solo changes suggest separable work. Protect against overstaffing
  // tiny samples, blanket edits and a few isolated files in larger projects.
  const known = areas.filter((area) => specialties.has(area.name) && area.commits > 0)
  const streams = known.filter((area) => area.commits >= Math.max(3, commits * 0.1) && area.solo >= 2)
  const sparse = commits < 6 || !known.length
  const suggested = sparse ? 1 : 2 + Math.max(0, streams.length - 1)
  const seats = count === 'auto' ? suggested : count
  const dominant = streams[0] ?? known[0]
  let reason
  if (status === 'unavailable')
    reason = 'Git history is unavailable. Start with one generalist or choose a team size.'
  else if (!commits) reason = 'No relevant commits yet. Start with one generalist.'
  else if (sparse)
    reason = 'Too little classified history to justify splitting the work. Start with one generalist.'
  else if (streams.length < 2)
    reason = 'Few areas change independently. Try one lead and a separate reviewer.'
  else
    reason = `${streams.length} areas regularly change on their own. Try a lead covering ${dominant.name}, one specialist per other area and a reviewer.`

  const roles = []
  function add(title, room, why, voice) {
    if (roles.length < seats) roles.push({ title, reason: why, room, voice })
  }
  const leadWork =
    dominant && seats <= suggested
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
  const ranked =
    streams.length > 1 ? [...new Set([...streams.slice(1), ...known])] : [...new Set([...streams, ...known])]
  for (const area of ranked) {
    const [title, room, voice] = specialties.get(area.name)
    const why = `${area.name} appears in ${area.commits} of ${commits} commits.`
    add(title, room, why, voice)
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
  return { suggested, count: seats, reason, roles }
}
