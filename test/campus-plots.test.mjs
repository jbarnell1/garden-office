import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { preferences } from '../lib/preferences.mjs'
import { identifyFolder, projectShelf } from '../desktop/projects.mjs'
import { officeRegister } from '../desktop/offices.mjs'
import { startServer } from '../server.mjs'
import { campusPlan, demoCampus, demoPlot, harbor, harborSize } from '../public/campus.js'
import { locations } from '../public/climate.js'
import { readPostcard } from '../public/postcards.js'
import { officeLook, openRegion, plainLight, wearRoom } from '../public/look.js'

async function place(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-plots-'))
  const prior = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(base, 'private')
  t.after(async () => {
    if (prior === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = prior
    await rm(base, { recursive: true, force: true, maxRetries: 3 })
  })
  await mkdir(join(base, 'app'))
  return {
    app: join(base, 'app'),
    async folder(name) {
      await mkdir(join(base, name), { recursive: true })
      return identifyFolder(join(base, name))
    },
  }
}

test('open ground takes the coast with the fewest buildings, and buildings may repeat', () => {
  const order = Object.keys(locations)
  const taken = []
  for (let i = 0; i < 14; i++) taken.push(openRegion(taken))
  assert.deepEqual(taken, [...order, ...order, ...order.slice(0, 2)])
  assert.equal(openRegion([undefined, 'unknown']), order[1], 'an unrecorded office stands in the first one')
  assert.equal(openRegion(['cascadia', 'sandiego', 'atlantic', 'kyoto', 'venice']), 'cape')
})

test('every office has a building, and a new one opens in the landscape its plot showed', async (t) => {
  const { app, folder } = await place(t)
  const register = officeRegister(app)
  const shelf = projectShelf(register)
  for (let i = 0; i < 9; i++) {
    const { region } = shelf.plot()
    const next = await folder('Project ' + i)
    assert.equal(await preferences(digest(next.root)).begin(region), true)
    shelf.visit(next)
    shelf.design({ region, floors: 1 })
    await shelf.name('Office ' + i)
    assert.equal(shelf.campus()[0].region, region)
  }
  assert.equal(shelf.campus().length, 9)
  assert.equal(new Set(shelf.campus().map((row) => row.region)).size, 6)
  assert.doesNotMatch(JSON.stringify([shelf.campus(), shelf.plot()]), /garden-plots|root/)
  const app9 = await startServer({ projectPath: (await folder('Project 1')).root })
  t.after(() => app9.close?.() ?? app9.server?.close())
  const { display } = await (await fetch(new URL('api/preferences', app9.url))).json()
  assert.equal(display.region, shelf.campus().find((row) => row.name === 'Office 1').region)
})

test('choosing a landscape for a newcomer never touches an office that has settings', async (t) => {
  const { folder } = await place(t)
  const store = preferences(digest((await folder('Orchard')).root))
  await store.save({ keys: false }, 'display')
  assert.equal(await store.begin('kyoto'), false)
  assert.deepEqual(await store.load(), { custom: {}, display: { keys: false } })
})

test('a look carries the building and its light, and nothing about the work', async (t) => {
  const { app, folder } = await place(t)
  const orchard = await folder('Orchard')
  const spruce = await folder('Spruce')
  const chat = digest('someone')
  await preferences(digest(orchard.root)).save(
    { region: 'kyoto', sky: 'rain', season: 'Autumn', decor: { rug: 'tide' }, quietStart: '18:00', cat: 'juniper' },
    'display',
  )
  await preferences(digest(orchard.root)).save(
    {
      roles: ['studio', 'review'],
      titles: ['Private title', ''],
      floorNames: ['Private floor'],
      assigned: { [chat]: 2 },
      cast: { ['chat:' + chat]: { name: 'Private person', role: 'Private role', sprite: 1 } },
      width: 13.8,
      depth: 10.4,
      glass: true,
    },
    'studio',
  )
  const shelf = projectShelf(officeRegister(app))
  shelf.visit(orchard)
  shelf.visit(spruce)
  const [row, ...rest] = await shelf.looks()
  assert.equal(rest.length, 0, 'the office you are in is not a choice')
  assert.equal(row.name, 'Orchard')
  assert.deepEqual(row.look, {
    light: { ...plainLight, region: 'kyoto', sky: 'rain', season: 'Autumn' },
    room: { width: 13.8, depth: 10.4, glass: true },
    decor: { rug: 'tide' },
  })
  assert.doesNotMatch(JSON.stringify(row), /Private|roles|18:00|juniper|garden-plots/)
  const mine = { roles: ['github'], homes: { [chat]: 1 }, width: 9.8, veranda: true, floorNames: ['Mine'] }
  assert.deepEqual(wearRoom(mine, row.look.room), {
    roles: ['github'],
    homes: { [chat]: 1 },
    floorNames: ['Mine'],
    width: 13.8,
    depth: 10.4,
    glass: true,
  })
  assert.deepEqual(wearRoom(mine, { width: 400, glass: 'yes', roles: ['x'] }), {
    roles: ['github'],
    homes: { [chat]: 1 },
    floorNames: ['Mine'],
  })
  // Damaged settings are not mistaken for an office that never chose a look.
  const file = join(process.env.GARDEN_OFFICE_HOME, 'studios', digest(orchard.root) + '.json')
  await writeFile(file, (await readFile(file, 'utf8')).slice(0, 40))
  assert.deepEqual(await shelf.looks(), [])
  assert.deepEqual(officeLook(), { light: plainLight, room: {}, decor: {} })
})

test('offices beyond six fill another harbor, each with open ground and the same landscapes again', () => {
  const sent = [...Array.from({ length: 14 }, (_, i) => ({ key: String(i) })), { plot: true, region: 'cape' }]
  const seen = []
  for (let page = 0; ; ) {
    const trip = harbor(sent, page)
    assert.ok(trip.rows.length <= harborSize)
    assert.equal(trip.pages, 3)
    assert.equal(trip.plot.region, 'cape')
    assert.equal(trip.start, seen.length)
    seen.push(...trip.rows.map((row) => row.key))
    if (!(page = trip.next)) break
  }
  assert.deepEqual(seen, sent.slice(0, 14).map((row) => row.key))
  for (const page of [-1, 3, 1.5, NaN, undefined]) assert.equal(harbor(sent, page).page, 0)
  const nobody = harbor([{ plot: true, region: 'cascadia' }])
  assert.deepEqual([nobody.pages, nobody.rows, nobody.offices], [1, [], []])
  assert.equal(harbor(sent.slice(0, 6)).pages, 1)

  const demo = demoCampus('')
  assert.ok(new Set(demo.map((row) => row.region)).size < demo.length)
  assert.equal(new Set(demo.map((row) => row.key)).size, demo.length)
  assert.equal(readPostcard(demoPlot(demo).key).light.region, demoPlot(demo).region)
})

test('open ground is its own island. Every bridge joins two real buildings', () => {
  for (let offices = 0; offices <= 6; offices++)
    for (const aspect of [0.46, 0.9, 1.5, 2.2]) {
      const n = offices + 2
      const { sites, links } = campusPlan(n, aspect, { extra: 2, open: offices })
      assert.equal(sites.length, n)
      const joined = new Set([offices ? 0 : n - 1])
      for (const [a, b] of links) {
        assert.ok(a !== offices && b !== offices)
        assert.ok(joined.has(a))
        joined.add(b)
      }
      assert.equal(joined.size, offices + 1)
      for (const [i, a] of sites.entries())
        for (const b of sites.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 25)
    }
})
