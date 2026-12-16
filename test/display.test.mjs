import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServer } from '../server.mjs'
import { displayPrefs, localDay, motionEnabled } from '../public/display.js'
import { displayControls } from '../public/display-controls.js'
import { filterPrefs } from '../lib/preferences.mjs'

test('old city preferences open in the same landscape after the regional rename', () => {
  assert.deepEqual(displayPrefs({ region: 'sandiego', sky: 'mist' }), { region: 'socal', sky: 'mist' })
  assert.deepEqual(displayPrefs({ region: ['socal'] }), {})
  assert.deepEqual(displayPrefs({ region: 'San Diego' }), {})
})

test('display choices are bounded and cannot store example casts or host data', () => {
  const clean = {
    region: 'atlantic',
    setting: 'studio',
    sky: 'snow',
    season: 'Winter',
    minute: null,
    motion: false,
    illustrate: false,
    weather: true,
    loop: false,
    tags: false,
    requests: true,
    stops: false,
    weekdays: true,
    deferStandup: false,
    daily: '08:20',
    quietStart: '',
    quietEnd: '18:30',
    lastTour: 20260301,
  }
  const dirty = {
    ...clean,
    cast: { secret: 'private' },
    example: {},
    threads: ['sensitive'],
    selectedId: 'x',
  }
  assert.deepEqual(displayPrefs(dirty), clean)
  assert.deepEqual(filterPrefs({ display: dirty }).display, clean)
  for (const input of [
    null,
    [],
    false,
    {
      minute: 479,
      season: 'winter',
      sky: '__proto__',
      tags: 'yes',
      region: ['cascadia'],
      quietEnd: '08:70',
      weekdays: 1,
      deferStandup: 'yes',
      daily: '24:00',
      lastTour: 'private',
      motion: 1,
      setting: 'random',
    },
  ]) {
    assert.deepEqual(displayPrefs(input), {})
  }
  assert.deepEqual(displayPrefs({ minute: 480 }), { minute: 480 })
  assert.deepEqual(displayPrefs({ minute: 1020 }), { minute: 1020 })
  assert.deepEqual(displayPrefs({ minute: 1021 }), {})
  assert.equal(localDay(new Date(2026, 2, 1, 23, 59)), 20260301)
})

test('system motion preference takes priority and platform controls stay scoped', () => {
  assert.equal(motionEnabled(true, false), true)
  assert.equal(motionEnabled(true, true), false)
  assert.equal(motionEnabled(false, false), false)
  const controls = displayControls(
    { quietStart: '18:00', quietEnd: '08:00' },
    { mac: true, simulation: false },
  )
  assert.match(controls, /Translucent edges/)
  assert.match(controls, /Quiet hours/)
  assert.doesNotMatch(displayControls({}, { mac: false, simulation: true }), /id="edges"|id="requests"/)
})

test('display changes, classic edits, window material and layout saves coexist across launches', async (t) => {
  const previous = process.env.GARDEN_OFFICE_HOME
  const base = await mkdtemp(join(tmpdir(), 'office-display-'))
  process.env.GARDEN_OFFICE_HOME = base
  const folder = join(base, 'example'),
    other = join(base, 'second')
  await mkdir(folder)
  await mkdir(other)
  let app = await startServer({ projectPath: folder, native: true })
  t.after(async () => {
    await app.close()
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    await rm(base, { recursive: true, force: true })
  })
  const load = async () => (await fetch(app.url + 'api/preferences')).json()
  const post = (endpoint, body, origin = new URL(app.url).origin) =>
    fetch(app.url + 'api/' + endpoint, {
      method: 'POST',
      headers: { origin, 'X-Garden': 'preferences' },
      body: JSON.stringify(body),
    })
  assert.equal((await post('display', { motion: false }, 'https://other.test')).status, 403)
  assert.equal((await post('display', { secret: 'x'.repeat(1500) })).status, 413)
  assert.equal(await app.readGlass(), true)
  const responses = await Promise.all([
    post('display', { region: 'socal', minute: 750, quietStart: '18:00' }),
    post('display', { requests: true, example: { hidden: 'private' } }),
    post('studio', { roles: ['review'], floorNames: ['Heron'] }),
    post('preferences', { motion: true, minute: 540, display: { sky: 'mist' } }),
  ])
  assert.ok(responses.every((r) => r.ok))
  await post('display', { minute: null, quietStart: '' })
  const pending = app.saveGlass(false)
  await app.close()
  await pending
  app = await startServer({ projectPath: other, native: true })
  assert.equal((await load()).display, undefined)
  assert.equal(await app.readGlass(), true)
  await app.close()
  app = await startServer({ projectPath: folder, native: true })
  const saved = await load()
  assert.equal(saved.minute, 540)
  assert.equal(saved.motion, true)
  assert.equal(saved.studio.floorNames[0], 'Heron')
  assert.equal(await app.readGlass(), false)
  assert.deepEqual(saved.display, { region: 'socal', minute: null, requests: true, quietStart: '' })
})
