import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { practice } from '../lib/practice.mjs'
import { practiceMatch, practiceRole, practiceSuggestion } from '../public/contracts-practice.js'
import { specialistCard, readSpecialistCard } from '../public/contracts-specialist.js'

const members = [
  { name: 'Alba', provider: 'claude', role: 'Lead · secret topic' },
  { name: 'Cleo', provider: 'codex', role: 'Technical writer · secret brief' },
  { name: 'Pip', provider: 'copilot', role: 'Check secret document' },
]
const run = (n, returned = [0, 1, 2]) => ({
  id: digest('run', n),
  members,
  returned,
  goal: 'secret goal',
  context: 'secret context',
  events: [{ from: 'Cleo', text: 'secret reply', state: 'answered' }],
  evidence: { leadReplied: returned.includes(0), incomplete: false },
})
const status = { action: 'status' }
const vote = ({ version }, team, member = 1, rating = 'useful', rememberName = true) => ({
  action: 'rate',
  version,
  team: team.id,
  member,
  rating,
  rememberName,
})
const set = ({ version, profiles }, preference) => ({
  action: 'set',
  version,
  id: profiles[0].id,
  preference,
})
async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-practice-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const root = join(base, 'repo')
  await mkdir(root)
  const home = join(base, 'home')
  const project = digest(root)
  const file = join(home, 'residents', project, 'practice.json')
  const clock = { at: 10 * 86400000 }
  const open = () => practice(root, project, { home, now: () => clock.at }).request
  const request = open()
  return { root, home, file, open, request, clock }
}

test('only attributed returns are eligible and votes are explicit, scoped and single-use', async (t) => {
  const { request, home, file, open } = await fixture(t)
  const team = run(1, [1])
  const first = await request(status, { team })
  assert.deepEqual(
    first.eligible.map((m) => m.member),
    [1],
  )
  assert.deepEqual(first.profiles, [])
  assert.deepEqual((await request(status, { team: run(1, []) })).eligible, [])
  const ballot = vote(first, team, 1, 'rework', false)
  for (const body of [vote(first, team, 0), vote(first, team, 2), vote(first, run(2))])
    assert.equal((await request(body, { team })).status, 'changed')
  for (const body of [
    null,
    { ...ballot, rating: 'great' },
    { ...ballot, rememberName: 1 },
    { ...ballot, name: 'new' },
    { ...status, team },
  ])
    assert.equal((await request(body, { team })).status, 'invalid')
  assert.equal((await request(ballot, { team, signal: AbortSignal.abort() })).status, 'unavailable')
  await assert.rejects(access(home))
  const replies = await Promise.all([request(ballot, { team }), open()(ballot, { team })])
  assert.deepEqual(replies.map((r) => r.status).sort(), ['changed', 'ok'])
  const saved = await open()(status, { team })
  assert.equal(saved.eligible[0].rating, 'rework')
  assert.equal(saved.profiles[0].name, undefined)
  assert.equal((await request(vote(saved, team), { team })).status, 'changed')
  assert.equal((await request(set(saved, 'preferred'))).status, 'changed')
  const raw = await readFile(file, 'utf8')
  assert.doesNotMatch(raw, /secret|Cleo|Alba|Pip/)
  assert.ok(!raw.includes(team.id))
  assert.equal((await request(status)).eligible.length, 0)
})

test('named specialists need repeated feedback and a reversible human preference', async (t) => {
  const { request, open, file, clock } = await fixture(t)
  let state = await request(status)
  for (let n = 0; n < 3; n++) {
    assert.equal(state.suggestion, undefined)
    const team = run(n)
    state = await request(vote(state, team), { team })
  }
  const [p] = state.profiles
  assert.equal(p.name, 'Cleo')
  assert.equal(p.role, 'Technical writer')
  assert.deepEqual(state.suggestion, { id: p.id, preference: 'preferred' })
  assert.equal(practiceMatch(state.profiles, members[1], 1, 3), p)
  assert.equal(practiceMatch(state.profiles, { ...members[1], provider: 'copilot' }, 1, 3), undefined)
  assert.equal(practiceRole({ role: 'secret NDA' }, 1, 3), 'Specialist')
  assert.equal(practiceMatch(state.profiles, members[1], 1, 2), undefined)
  assert.equal(practiceSuggestion([{ ...p, useful: 1, duplicate: 2 }]).preference, 'on-call')
  assert.equal(practiceSuggestion([{ ...p, useful: 1, rework: 2 }]), undefined)
  assert.equal(practiceSuggestion([{ ...p, name: undefined }]), undefined)
  for (const pref of ['preferred', 'on-call', 'retired', 'normal']) {
    const body = set(state, pref)
    state = await open()(body)
    assert.equal(state.profiles[0].preference, pref)
    if (pref !== 'normal') assert.equal(state.suggestion, undefined)
    assert.equal((await request(body)).status, 'changed')
  }
  assert.equal(state.week.useful, 3)
  clock.at += 7 * 86400000
  state = await request(status)
  assert.equal(state.week.useful, 0)
  assert.equal(state.profiles[0].useful, 3)
  const cleared = await request({ action: 'clear', version: state.version })
  assert.deepEqual(cleared.profiles, [])
  assert.doesNotMatch(await readFile(file, 'utf8'), /secret|Cleo|Technical writer/)
  assert.equal((await request(set(state, 'preferred'))).status, 'changed')
})

test('compare lead feedback on the same brief only after enough solo and coordinated outcomes', async (t) => {
  const { request } = await fixture(t)
  let state = await request(status)
  async function rate(team, rating = 'useful') {
    state = await request(vote(state, team, 0, rating, false), { team })
    assert.equal(state.status, 'ok')
  }
  for (let i = 0; i < 3; i++) await rate({ ...run(i, [0]), members: [members[0]] })
  await rate(run(3), 'duplicate')
  await rate(run(4))
  await rate(run(5, [0]))
  await rate({ ...run(6), goal: 'Other goal' })
  await rate({ ...run(7), context: 'Changed constraints' })
  await rate({ ...run(8), members: [{ ...members[0], provider: 'codex' }, ...members.slice(1)] })
  await rate({ ...run(9), evidence: { leadReplied: true, incomplete: true } })
  assert.equal(state.comparison, undefined)
  await rate(run(10), 'rework')
  assert.deepEqual(state.comparison, { solo: { total: 3, useful: 3 }, team: { total: 3, useful: 1 } })
})

test('foreign, partial, malformed and replaced practice records fail closed', async (t) => {
  const { root, file, request, open } = await fixture(t)
  const team = run(0)
  const state = await request(vote(await request(status), team), { team })
  const raw = await readFile(file, 'utf8')
  const record = JSON.parse(raw)
  for (const source of [
    '{',
    JSON.stringify({ ...record, project: digest('other') }),
    JSON.stringify({ ...record, votes: [...record.votes, ...record.votes] }),
    JSON.stringify({ ...record, profiles: [{ ...record.profiles[0], name: 'Other' }] }),
  ]) {
    await writeFile(file, source)
    assert.equal((await request(status)).status, 'unavailable')
    assert.equal(await readFile(file, 'utf8'), source)
  }
  await writeFile(file, raw)
  await rename(root, root + '-previous')
  await mkdir(root)
  assert.equal((await request(set(state, 'retired'))).status, 'changed')
  assert.equal((await open()(status)).status, 'changed')
  assert.equal(await readFile(file, 'utf8'), raw)
})

test('a full record keeps the oldest ballot replay-proof until the user clears it', async (t) => {
  const { file, request } = await fixture(t)
  const first = run(0)
  const state = await request(vote(await request(status), first), { team: first })
  const record = JSON.parse(await readFile(file, 'utf8'))
  for (let n = 1; n < 500; n++) record.votes.push({ ...record.votes[0], key: digest('other', n) })
  await writeFile(file, JSON.stringify(record))
  const team = run(1)
  assert.equal((await request(vote(state, team), { team })).status, 'full')
  assert.equal((await request(vote(state, first), { team: first })).status, 'changed')
  assert.equal((await request({ action: 'clear', version: state.version })).profiles.length, 0)
})

test('a named responsibility can travel on call without exporting local authority or attributed work', async (t) => {
  const from = await fixture(t)
  const to = await fixture(t)
  let local = await from.request(status)
  for (const [i, reason] of ['defect', 'clear', 'accepted'].entries()) {
    const team = run(i)
    const body = vote(local, team)
    for (const bad of ['unclear', 'relay', null, 'secret', ['defect']])
      assert.equal((await from.request({ ...body, reason: bad }, { team })).status, 'invalid')
    local = await from.request({ ...body, reason }, { team })
  }
  local = await from.open()(status)
  const [p] = local.profiles
  assert.deepEqual(
    p.history.map((event) => event.reason),
    ['accepted', 'clear', 'defect'],
  )
  assert.equal(local.suggestion.preference, 'preferred')
  const card = specialistCard(p)
  assert.equal(card, 'Cleo · Technical writer · codex · 3 useful · 0 rework · 0 repeated')
  const { version } = await to.request(status)
  const bring = { action: 'bring', version, card }
  for (const bad of [
    null,
    123,
    card + ' extra',
    card.replace('codex', 'unknown'),
    card.replace('3 useful', '501 useful'),
  ]) {
    assert.equal(readSpecialistCard(bad), undefined)
    assert.equal((await to.request({ ...bring, card: bad })).status, 'invalid')
  }
  assert.equal((await to.request({ ...bring, preference: 'preferred' })).status, 'invalid')
  assert.equal((await to.request(bring)).status, 'ok')
  assert.equal((await to.request(bring)).status, 'changed')
  const moved = await to.open()(status)
  const [q] = moved.profiles
  assert.equal(q.preference, 'on-call')
  assert.notEqual(q.id, p.id)
  assert.equal(q.prior.useful, 3)
  assert.equal(q.useful, 0)
  assert.equal(moved.suggestion, undefined)
  assert.equal(moved.week.useful, 0)
  assert.deepEqual(q.history, [])
  assert.equal((await to.request({ ...bring, version: moved.version })).status, 'duplicate')
  const preferred = await to.request(set(moved, 'preferred'))
  const team = run(1)
  const result = await to.request({ ...vote(preferred, team, 1, 'rework'), reason: 'overhead' }, { team })
  assert.equal(result.profiles.length, 1)
  assert.equal(result.profiles[0].history[0].reason, 'overhead')
  assert.match(specialistCard(result.profiles[0]), /0 useful · 1 rework/)
  assert.doesNotMatch(await readFile(to.file, 'utf8'), /secret|defect|accepted/)
})
