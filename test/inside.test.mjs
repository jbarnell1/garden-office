import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemo } from '../scripts/pages-api.mjs'
import { behindTheBuild, chapterFor, chapterHash, chapterShelf } from '../public/inside.js'
import { roster } from '../public/roster.js'
import { createTour, nextMoment, standupMarkup } from '../public/standup.js'
import { buildOffice } from '../public/work.js'

const post = { method: 'POST', body: '{}' }
async function replay() {
  const request = await createDemo(() => assert.fail('Replay requested a plan'), false, false, true)
  const get = async (path, options) => (await request('api/' + path, options)).json()
  const project = await get('project')
  const feed = await get('activity')
  const prefs = await get('preferences')
  const now = feed.events.at(-1).at
  const people = roster(feed.events, prefs, now)
  const office = buildOffice(project.id, prefs.studio, people, now)
  const locate = (id) => ({ level: 0, index: office.floors[0].people.findIndex((p) => p.id === id) })
  return { request, get, project, feed, office, locate }
}

test('Behind the build is a separate fictional cast with no inherited requests or private data', async () => {
  const { request, project, feed, office } = await replay()
  assert.ok(project.hosted && project.simulation && project.explicit && project.inside && project.git)
  assert.equal(project.morning, false)
  assert.equal(office.floors.length, 1)
  assert.deepEqual(office.floors[0].plan.zones, ['intake', 'planning', 'review'])
  assert.deepEqual(
    feed.events.map((row) => row.type),
    ['read', 'plan', 'test'],
  )
  assert.deepEqual(
    feed.events.map((row) => row.worktree),
    feed.worktrees.map((row) => row.id),
  )
  assert.deepEqual(feed.notes, [])
  assert.equal(feed.metrics, undefined)
  assert.equal(feed.desktop, undefined)
  for (const path of ['api/advance?from=morning', 'api/advance?from=-1', 'api/chat-label']) {
    assert.equal((await request(path, post)).status, 404)
  }
  const morning = await createDemo(() => {}, true, true)
  const other = await (await morning('api/project')).json()
  assert.ok(other.morning && !other.inside && !other.git)
  assert.notEqual(other.id, project.id)
  assert.ok((await (await morning('api/activity')).json()).events.some((e) => e.type === 'waiting'))
})

test('the final observation agrees with both the staged worktree overview and pair check', async () => {
  const { get, office } = await replay()
  const rows = behindTheBuild(office)
  assert.deepEqual(
    rows.map((row) => row.name),
    ['Ivy', 'Theo', 'Elias'],
  )
  assert.ok(rows.every((row) => row.text.length < 100 && row.text.match(/[.?!]/g).length === 1))
  const {
    rows: [a, b, c],
  } = await get('worktree-overview', post)
  assert.deepEqual([a.shared, b.shared, c.shared], [2, 2, 0])
  assert.deepEqual([a.counts.conflicts, b.counts.conflicts, c.counts.conflicts], [0, 0, 0])
  const result = await get('changes', {
    method: 'POST',
    body: JSON.stringify({ tree: a.tree, compare: b.tree }),
  })
  assert.equal(result.overlap, 2)
  assert.match(rows.at(-1).text, /two changed paths.*no conflicts/)
  office.occupied.delete(2)
  assert.deepEqual(behindTheBuild(office), [])
})

test('each checked-in story leads to a working action and its own public commit', async () => {
  const { office, locate } = await replay()
  const revisions = new Set()
  for (const [hash, action] of [
    ['#inside', 'worktreeOverview'],
    ['#inside=portrait', 'tryPortrait'],
    ['#inside=records', 'tryRecords'],
    ['#inside=landscape', 'tryLandscape'],
    ['#inside=shortcuts', 'tryShortcuts'],
  ]) {
    const chapter = chapterFor(hash)
    assert.equal(chapterHash(chapter), hash)
    const shelf = chapterShelf(chapter.try)
    assert.equal(shelf.match(/aria-current="true"/g).length, 1)
    assert.ok(shelf.includes(chapter.title))
    const tour = createTour(behindTheBuild(office, hash), { inside: true })
    assert.equal(tour.rows.length, 3)
    assert.deepEqual(
      tour.rows.map((r) => r.text),
      [chapter.question, chapter.approach, chapter.result],
    )
    assert.ok(tour.rows.every((r) => r.text.length <= 110))
    for (const _ of tour.rows) nextMoment(tour, locate, 0, false)
    const final = standupMarkup(tour, { motion: false })
    assert.ok(final.includes('data-act="' + action + '"'))
    assert.ok(final.includes('/commit/' + chapter.revision))
    revisions.add(chapter.revision)
  }
  assert.equal(revisions.size, 5)
  for (const hash of [
    '#inside=unknown',
    '#inside=__proto__',
    '#inside=portrait?project=real',
    '#inside=https://example.com',
  ]) {
    assert.equal(chapterFor(hash), undefined)
    assert.deepEqual(behindTheBuild(office, hash), [])
  }
})

test('the replay shares desk navigation, clearly labels the staging and holds the last stop', async () => {
  const { office, locate } = await replay()
  for (const motion of [true, false]) {
    const tour = createTour(behindTheBuild(office), { inside: true, motion })
    for (let i = 0; i < 3; i++) {
      assert.ok(nextMoment(tour, locate, 0, motion))
      assert.equal(tour.speaker, i)
      assert.equal(tour.paused, !motion || i === 2)
      const html = standupMarkup(tour, { motion })
      assert.match(html, /Replay · fictional cast/)
      assert.match(html, /Behind the build/)
      assert.match(html, /datetime="2026-12-16"/)
      assert.ok(
        html.includes(
          'https://github.com/jbarnell1/garden-office/commit/41da90c60f56a4cae2096d8f05890941ffdb3837',
        ),
      )
      assert.match(html, /rel="noopener noreferrer"/)
      assert.match(html, /Skip replay/)
      assert.doesNotMatch(html, /data-visit|reviewMoment|sourceMoment|<script/)
      assert.equal(html.includes('data-act="pauseTour"'), motion && i < 2)
      assert.equal(html.includes('data-act="advance"'), i < 2)
      assert.equal(html.includes('data-act="worktreeOverview"'), i === 2)
      assert.equal(html.includes('Try it yourself'), i === 2)
    }
    tour.index = -1
    assert.ok(nextMoment(tour, locate, 0, motion))
    assert.equal(tour.paused, !motion)
    tour.paused = true
    nextMoment(tour, locate, 0, motion)
    assert.equal(tour.paused, true)
  }
})
