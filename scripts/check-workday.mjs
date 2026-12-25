// A working day at a run: three hours in about a minute, or --hours 8 for all
// of it. Fictional sessions come, work, ask,
// go quiet and leave through the real hook journal and server, while one
// visitor walks around inside. The server and the page share a clock that
// runs fast, so every rule about time applies as it would by five o'clock.
//
// The day keeps its own record of who should be here. The office is compared
// with that, never with itself.
// Usage: node scripts/check-workday.mjs [--channel msedge] [--hours 3] [--seed 1] [--shots dir]
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'
import { digest, sessionKey } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { pretendPointer } from './pretend-pointer.mjs'
import { fictionalDay, MINUTE } from './workday.mjs'

const { values } = parseArgs({
  options: {
    channel: { type: 'string' }, shots: { type: 'string' }, hours: { type: 'string', default: '3' }, seed: { type: 'string', default: '1' },
  },
})
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-workday-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'orchard')
await mkdir(projectPath)

const wall = Date.now
const morning = new Date(wall() + 864e5)
morning.setHours(8, 30, 0, 0)
let skew = morning - wall()
Date.now = () => wall() + skew

const faults = []
const fault = (clock, text) => faults.push(clock + ' ' + text)
let browser, server
try {
  server = await startServer({ projectPath })
  const hookKey = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const project = await projectKey(projectPath)
  const idOf = (name) => sessionKey(project, 'claude', name)
  const helperOf = (name, helper) => digest(idOf(name), helper)
  browser = await chromium.launch({ channel: values.channel })
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } })
  await pretendPointer(page)
  page.setDefaultTimeout(9000)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.stack))
  await page.addInitScript((skew) => {
    globalThis.skew = skew
    const Real = Date
    globalThis.Date = class extends Real {
      constructor(...a) {
        super(...(a.length ? a : [Real.now() + globalThis.skew]))
      }
      static now() {
        return Real.now() + globalThis.skew
      }
    }
    // How long the picture ever stood still, and when.
    globalThis.stalls = []
    let shown = performance.now()
    requestAnimationFrame(function tick(now) {
      if (now - shown > 34) globalThis.stalls.push(Math.round(now - shown))
      shown = now
      requestAnimationFrame(tick)
    })
    // Everything the graphics card holds, counted as it is made and freed.
    const live = (globalThis.live = {})
    const gl = WebGL2RenderingContext.prototype
    for (const kind of ['Texture', 'Buffer', 'Program', 'Framebuffer', 'VertexArray']) {
      const make = gl['create' + kind], free = gl['delete' + kind], held = new Set()
      live[kind] = held
      gl['create' + kind] = function () {
        const it = make.call(this)
        held.add(it)
        return it
      }
      gl['delete' + kind] = function (it) {
        held.delete(it)
        return free.call(this, it)
      }
    }
  }, skew)
  const reveal = (file, from, to) =>
    page.route('**/' + file, async (route) => {
      const response = await route.fetch()
      const body = (await response.text()).replace(/\r\n/g, '\n')
      assert.equal(body.split(from).length, 2, file)
      await route.fulfill({ response, body: body.replace(from, to) })
    })
  await reveal('studio.js', '  views = viewPicker({', `  globalThis.visit = {
    walk, engine, poll, foot: hqFoot, get settled() { return !growing },
    office: () => ({ assigned: { ...office.assigned }, floors: floorCount(), level, people: sessions.map((p) => ({ id: p.id, name: p.name, type: p.type, crew: p.crew?.count ?? 0 })) }),
    landscape: (region) => { options.region = region; landscape.update() },
  }
  views = viewPicker({`)
  await reveal('walk.js', '  return {\n    moving: false,', '  return {\n    get ground() { return field },\n    moving: false,')
  const devtools = await page.context().newCDPSession(page)
  await devtools.send('Performance.enable')

  const day = fictionalDay({ hours: +values.hours, seed: +values.seed })
  let clock = '08:30', sent = 0
  /** Let one stretch of the day happen, then read the office once. */
  async function pass(minutes) {
    const from = Date.now()
    const now = from + minutes * MINUTE
    skew += minutes * MINUTE
    // Every tool call is its own process, so signals land on top of each other.
    const signals = day.next(minutes)
    for (let i = 0; i < signals.length; i += 12)
      await Promise.all(signals.slice(i, i + 12).map(({ at, session, event, extra }) =>
        recordHook(hookKey, 'claude', { cwd: projectPath, session_id: session, hook_event_name: event, ...extra }, Math.min(from + at, now - 1)),
      ))
    sent += signals.length
    clock = new Date(Date.now()).toTimeString().slice(0, 5)
    await page.evaluate(async (skew) => {
      globalThis.skew = skew
      // Finish a read that began in the past, then take a fresh one.
      await globalThis.visit.poll()
      await globalThis.visit.poll()
    }, skew)
    await page.waitForFunction(() => globalThis.visit.settled)
  }
  const at = () => page.evaluate(() => globalThis.visit.walk.at)
  const inside = () => page.waitForFunction(() => globalThis.visit.walk.at?.mode === 'walking' && !document.querySelector('.walk-veil.on'))
  const office = () => page.evaluate(() => globalThis.visit.office())
  const go = async (place) => {
    await page.keyboard.press('g')
    await page.fill('#walk-list input', place)
    await page.keyboard.press('Enter')
    await inside()
  }

  /** Everyone the day says is here has a desk, keeps it, and is asking only if they are. */
  const desks = new Map()
  const tally = { seen: 0, mostAtOnce: 0, floors: 0, requests: new Set(), away: new Set(), checks: 0 }
  async function compare() {
    const { assigned, people, floors } = await office()
    const type = new Map(people.map((p) => [p.id, p]))
    tally.checks++
    tally.floors = Math.max(tally.floors, floors)
    let here = 0
    for (const p of day.people()) {
      const id = idOf(p.session), desk = assigned[id]
      if (p.state === 'waiting') tally.requests.add(p.session + p.turn)
      // By rule an old request moves to “Check in host” and gives up its desk.
      if (p.expected === 'quiet') {
        if (p.state === 'waiting' && !desk) tally.away.add(p.session + p.turn)
        desks.delete(id)
        continue
      }
      if (p.expected === 'unsure') {
        // Right at the limit either is fair, and a released desk is not theirs to keep.
        if (!desk) desks.delete(id)
        continue
      }
      if (p.expected === 'gone') {
        if (desk) fault(clock, p.session + ' went home and still has desk ' + desk)
        desks.delete(id)
        continue
      }
      here++
      if (!desk) {
        fault(clock, `${p.session} is ${p.state} (${p.quiet} min since a sign) and has no desk`)
        continue
      }
      const shown = type.get(id)
      if (p.state === 'waiting' && shown.type !== 'waiting') fault(clock, p.session + ' needs an answer and is shown as ' + shown.type)
      if (p.state === 'working' && !p.helpers && shown.type === 'waiting') fault(clock, p.session + ' is working and is shown asking')
      if (p.helpers && shown.crew !== p.helpers) fault(clock, `${p.session} has ${p.helpers} helpers and shows ${shown.crew}`)
      const before = desks.get(id)
      if (before && before !== desk) fault(clock, `${p.session} was moved from desk ${before} to ${desk}`)
      desks.set(id, desk)
    }
    for (const p of day.people()) for (const h of p.names) if (assigned[helperOf(p.session, h)]) fault(clock, h + ' has a desk of their own')
    tally.seen += here
    tally.mostAtOnce = Math.max(tally.mostAtOnce, here)
  }

  // What a visitor does between one look at the clock and the next. Each
  // leaves them on their feet, so the next thing can start from there.
  const spent = {}, stalls = []
  const timed = async (name, job) => {
    const from = performance.now()
    await page.evaluate(() => (globalThis.stalls.length = 0))
    try {
      return await job()
    } finally {
      const list = await page.evaluate(() => globalThis.stalls.splice(0)).catch(() => [])
      for (const ms of list) stalls.push({ clock, ms, name })
      spent[name] = (spent[name] ?? 0) + performance.now() - from
    }
  }
  const errands = {
    async stroll() {
      await page.keyboard.down('w')
      await page.waitForTimeout(350)
      await page.keyboard.down('ArrowLeft')
      await page.waitForTimeout(250)
      await page.keyboard.up('ArrowLeft')
      await page.keyboard.up('w')
    },
    async coffee() {
      await go('coffee')
      await page.keyboard.press('e')
      await page.waitForTimeout(250)
    },
    async sofa() {
      await go('sofa')
      // Marmalade may be on it. Look along to the free cushion.
      await page.evaluate(async () => {
        for (const step of [...Array(14).fill(-25), ...Array(28).fill(25)]) {
          if (globalThis.visit.walk.at.facing?.seat === 'sofa') return
          document.querySelector('#scene').dispatchEvent(new PointerEvent('pointermove', { movementX: step, bubbles: true }))
          await new Promise((done) => setTimeout(done, 110))
        }
      })
      await page.keyboard.press('e')
      // Stay there while the next few minutes pass.
      await page.waitForFunction(() => globalThis.visit.walk.at.seat === 'sofa')
    },
    async records() {
      await go('record')
      await page.waitForFunction(() => document.querySelector('.walk-focus.on'))
      await page.keyboard.press('e')
      await page.waitForFunction(() => document.querySelector('#sheet').open)
      await page.keyboard.press('Escape')
      await inside()
    },
    async upstairs() {
      const { floors, level } = await office()
      if (floors > 1) await go('floor ' + (((level + 1) % floors) + 1))
    },
    async help() {
      const waiting = await page.isVisible('.walk-need')
      await page.keyboard.press('n')
      if (!waiting) return inside()
      // Their profile opens to read. Nothing here can answer for the host.
      await page.waitForFunction(() => document.body.classList.contains('walk-talking') || document.querySelector('.walk-note').textContent.includes('no longer'))
      await page.waitForTimeout(150)
      if (await page.evaluate(() => document.body.classList.contains('walk-talking'))) await page.keyboard.press('Escape')
      await inside()
      await page.keyboard.press('b')
      await inside()
    },
    async headquarters() {
      await go('headquarters')
      await page.waitForFunction(() => document.querySelector('.walk-where').textContent.includes('Reception'))
      await go('observatory')
      await go('your office')
    },
    async outdoors() {
      await go(await page.evaluate(() => globalThis.visit.office().level) ? 'floor 1' : 'terrace')
    },
    async above() {
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => globalThis.visit.walk.at?.mode === 'paused')
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => !document.body.classList.contains('walking'))
      const regions = ['kyoto', 'atlantic', 'cascadia', 'venice', 'cape', 'socal']
      await page.evaluate((r) => globalThis.visit.landscape(r), regions[tally.checks % 6])
      await page.waitForTimeout(250)
      await page.keyboard.press('i')
      await inside()
    },
  }

  const rows = []
  /** The same view each time, so only what is never given back can add up. */
  async function measure() {
    const pace = await page.evaluate(async () => {
      const gaps = []
      let last = performance.now()
      for (let i = 0; i < 50; i++) {
        document.querySelector('#scene').dispatchEvent(new PointerEvent('pointermove', { movementX: 6, bubbles: true }))
        await new Promise(requestAnimationFrame)
        const now = performance.now()
        if (i > 5) gaps.push(now - last)
        last = now
      }
      return gaps.sort((a, b) => a - b)[22]
    })
    await devtools.send('HeapProfiler.collectGarbage')
    const { metrics } = await devtools.send('Performance.getMetrics')
    const of = (name) => metrics.find((m) => m.name === name).value
    const held = await page.evaluate(() => Object.fromEntries(Object.entries(globalThis.live).map(([k, v]) => [k, v.size])))
    rows.push({ clock, frame: +pace.toFixed(1), heap: +(of('JSHeapUsedSize') / 2 ** 20).toFixed(1), nodes: of('Nodes'), listeners: of('JSEventListeners'), ...held })
  }

  await page.goto(server.url)
  await page.waitForFunction(() => globalThis.visit)
  await pass(3)
  await page.waitForFunction(() => document.querySelector('#people [data-person]'))
  await page.keyboard.press('i')
  await inside()
  const order = ['stroll', 'coffee', 'help', 'upstairs', 'records', 'stroll', 'help', 'sofa', 'upstairs', 'outdoors', 'help', 'headquarters', 'stroll', 'above']
  let turn = 0, held
  while (!day.over) {
    // Standing still while the office changes around them.
    await page.waitForFunction(() => Math.hypot(globalThis.visit.walk.at.vx, globalThis.visit.walk.at.vz) < 0.01)
    const { x, z, level, seat } = await at()
    const room = await page.evaluate(() => JSON.stringify([globalThis.visit.engine.room.width, globalThis.visit.engine.room.depth]))
    await timed('clock', () => pass(7))
    await page.waitForTimeout(60)
    held = await page.evaluate(([x, z]) => ({ at: globalThis.visit.walk.at, clear: globalThis.visit.walk.ground.stands(x, z), room: JSON.stringify([globalThis.visit.engine.room.width, globalThis.visit.engine.room.depth]) }), [x, z])
    const drift = Math.hypot(held.at.x - x, held.at.z - z)
    if (!seat && held.at.level === level && held.room === room && held.clear && drift > 0.02) {
      // People walking past do ease a visitor aside. Nothing else may.
      fault(clock, `after ${order[(turn - 1) % order.length]}, stood at ${x.toFixed(2)}, ${z.toFixed(2)} on ${level} and was moved to ${held.at.x.toFixed(2)}, ${held.at.z.toFixed(2)}`)
    }
    if (seat && !held.at.seat && held.room === room && held.at.level === level && !/make room/.test(await page.textContent('.walk-note')))
      fault(clock, 'was stood up from the sofa because somebody else came or went')
    await compare()
    const errand = order[turn++ % order.length]
    try {
      await timed(errand, errands[errand])
      // Upstairs is no errand in an office with one floor. They stay on the sofa,
      // and then what counts is that they are still on it, wherever it is now.
      const placed = await page.evaluate(async () => {
        const { walk, engine } = globalThis.visit
        for (let i = 0; i < 40; i++) {
          const { x, z, seat } = walk.at, sofa = engine.seats().find((s) => s.id === seat)
          if (!seat) return walk.ground.stands(x, z)
          if (sofa && Math.hypot(sofa.x - x, sofa.z - z) < 0.02) return true
          await new Promise((done) => setTimeout(done, 50))
        }
      })
      if (!placed) fault(clock, errand + ' left the visitor inside something at ' + JSON.stringify(await at()))
    } catch (e) {
      if (values.shots) await page.screenshot({ path: join(values.shots, 'workday-' + errand + '.png') })
      fault(clock, `${errand}: ${e.message.split('\n')[0]} ${JSON.stringify(await at())}`)
      // Get back on their feet and carry on with the day.
      for (let i = 0; i < 4 && (await at())?.mode !== 'walking'; i++) {
        await page.keyboard.press((await at()) ? 'Escape' : 'i')
        await page.waitForTimeout(500)
      }
    }
    if (turn % 9 === 0) await timed('measure', measure)
  }
  await pass(1)
  await compare()
  await measure()
  if (values.shots) await page.screenshot({ path: join(values.shots, 'workday-evening.png') })
  const events = join(process.env.GARDEN_OFFICE_HOME)
  let bytes = 0
  for (const f of await readdir(events, { recursive: true })) bytes += (await stat(join(events, f)).catch(() => ({ size: 0 }))).size

  console.table(rows)
  if (values.shots) console.log(Object.entries(spent).map(([k, v]) => k + ' ' + (v / 1000).toFixed(1) + 's').join(', '))
  console.log(
    `${values.hours} hours to ${clock}: ${sent} signals, ${day.came} people, up to ${tally.mostAtOnce} at once on ${tally.floors} floors, ` +
      `${tally.requests.size} requests seen, ${tally.away.size} left their desk unanswered. ${tally.checks} looks. ${(bytes / 1024).toFixed(0)} KB kept on disk.`,
  )
  // Frames spent behind the dark moment of a jump don't show. Those while
  // somebody simply walks, or stands as people come and go, do.
  const seen = stalls.filter((s) => ['clock', 'stroll'].includes(s.name)).sort((a, b) => b.ms - a.ms)
  console.log(`Longest pauses in the picture while standing or walking: ${seen.slice(0, 6).map((s) => `${s.ms} ms at ${s.clock}`).join(', ') || 'none over 34 ms'} (${seen.length} in all).`)
  if (values.shots) {
    const by = {}
    for (const { name, ms } of stalls) (by[name] ??= []).push(ms)
    console.log('All pauses: ' + Object.entries(by).map(([k, v]) => `${k} ${v.length}, up to ${Math.max(...v)}`).join('; '))
  }
  // The building itself growing took two seconds in one frame before it was
  // made in steps. A slower computer than this one may still need a moment.
  if (seen[0]?.ms > 600) fault(seen[0].clock, `the picture stood still for ${seen[0].ms} ms`)
  assert.deepEqual(issues, [])
  // Caches fill through the morning. After that a day must not cost anything.
  const [early, late] = [rows.slice(1, 4), rows.slice(-3)]
  const least = (list, key) => Math.min(...list.map((r) => r[key]))
  const most = (list, key) => Math.max(...list.map((r) => r[key]))
  if (rows.length > 6) {
    for (const key of ['Texture', 'Program', 'Framebuffer', 'nodes', 'listeners'])
      if (least(late, key) > most(early, key) * 1.25) fault(clock, `${key} grew from ${most(early, key)} to ${least(late, key)}`)
    if (least(late, 'heap') > most(early, 'heap') + 25) fault(clock, `memory grew from ${most(early, 'heap')} to ${least(late, 'heap')} MB`)
    if (least(late, 'frame') > most(early, 'frame') * 1.5 + 2) fault(clock, `frames slowed from ${most(early, 'frame')} to ${least(late, 'frame')} ms`)
  }
  assert.equal(faults.length, 0, faults.length + ' faults:\n' + faults.slice(0, 40).join('\n'))
  console.log('Nobody was lost, moved or misreported' + (rows.length > 6 ? ', and the evening ran as smoothly as the morning.' : '. Run --hours 8 to compare the evening with the morning.'))
} finally {
  await browser?.close()
  await server?.close?.()
  Date.now = wall
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
}
