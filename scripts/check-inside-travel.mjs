// Ride the glass lift through ten floors while people come and go, look down
// from the top, and walk down to the water. Synthetic sessions only.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { pretendPointer } from './pretend-pointer.mjs'
import { chooseFloor } from './lift-steps.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-inside-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
let browser
const opened = []
async function office(name, count) {
  const projectPath = join(root, name)
  await mkdir(projectPath)
  const server = await startServer({ projectPath })
  opened.push(server)
  const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const hook = (session_id, hook_event_name) => recordHook(key, 'claude', { cwd: projectPath, session_id, hook_event_name })
  for (let i = 0; i < count; i++) await hook(name + i, 'SessionStart')
  return { server, hook }
}
async function visit({ server }, region, reduced) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 }, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  await pretendPointer(page)
  page.setDefaultTimeout(12000)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.stack))
  const rewrite = (name, from, to) =>
    page.route('**/' + name, async (route) => {
      const response = await route.fetch()
      const body = (await response.text()).replace(/\r\n/g, '\n')
      assert.equal(body.split(from).length, 2, name)
      await route.fulfill({ response, body: body.replace(from, to) })
    })
  await rewrite('studio.js', '  views = viewPicker({', '  globalThis.visit = { walk, engine, floors: floorCount, region: (n) => { options.region = n; landscape.update() } }\n  views = viewPicker({')
  await rewrite('walk.js', '  return {\n    moving: false,', '  return {\n    put(o) { Object.assign(visitor, o); looking = true; office.invalidate() },\n    get ground() { return field },\n    get journey() { return journey },\n    moving: false,')
  await page.goto(server.url)
  await page.waitForFunction(() => globalThis.visit && document.querySelector('#labels [data-person]'))
  await page.evaluate((n) => globalThis.visit.region(n), region)
  await page.waitForTimeout(900)
  await page.keyboard.press('i')
  const at = () => page.evaluate(() => globalThis.visit.walk.at)
  const until = (fn, arg, timeout) =>
    page.waitForFunction(fn, arg, { timeout }).catch(async () => {
      if (values.shots) await page.screenshot({ path: join(values.shots, 'travel-failed.png') })
      throw Error(region + ' waited for ' + String(fn).slice(0, 120) + ' ' + JSON.stringify(await at()))
    })
  const mode = (name) => until((name) => globalThis.visit.walk.at?.mode === name, name)
  const shot = (name) => values.shots && page.screenshot({ path: join(values.shots, `travel-${region}-${name}.png`) })
  const go = async (place) => {
    await page.keyboard.press('g')
    await page.fill('#walk-list input', place)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(700)
  }
  await mode('walking')
  return { page, issues, at, until, mode, shot, go }
}
/** Pixels where nothing at all was drawn. The page behind is painted magenta. */
async function gaps(page) {
  const paint = await page.addStyleTag({ content: 'body,body *{background-color:transparent!important;background-image:none!important}html{background:#f0f!important}#stage>:not(canvas){visibility:hidden!important}' })
  const seen = []
  for (const pitch of [-0.2, -0.55, -0.9, -1.3])
    for (let i = 0; i < 6; i++) {
      await page.evaluate(([yaw, pitch]) => globalThis.visit.walk.put({ yaw, pitch }), [(i * Math.PI) / 3, pitch])
      await page.waitForTimeout(120)
      const png = (await page.screenshot({ scale: 'css' })).toString('base64')
      const bare = await page.evaluate(async (png) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))])).catch(() => null)
        if (!image) return -1
        const canvas = new OffscreenCanvas(image.width, image.height)
        const g = canvas.getContext('2d')
        g.drawImage(image, 0, 0)
        const { data } = g.getImageData(0, 0, image.width, image.height)
        let n = 0
        for (let i = 0; i < data.length; i += 4) if (data[i] > 225 && data[i + 1] < 60 && data[i + 2] > 225) n++
        return n
      }, png)
      seen.push([pitch, i, bare])
    }
  await paint.evaluate((el) => el.remove())
  return seen
}

async function ride(tall) {
  const { page, issues, at, until, mode, shot, go } = await visit(tall, 'cascadia')
  assert.equal(await page.evaluate(() => globalThis.visit.floors()), 10)
  await go('lift')
  await until(() => document.querySelector('.walk-focus.on')?.textContent.includes('Step into the lift'))
  // People arrive and leave all through the ride.
  let coming = 0
  const churn = setInterval(() => {
    const n = coming++
    tall.hook('late' + n, 'SessionStart')
    if (n > 2) tall.hook('late' + (n - 3), 'SessionEnd')
  }, 300)
  await chooseFloor(page, 10)
  await mode('riding')
  const track = page.evaluate(async () => {
    const rows = []
    let from = performance.now()
    while (globalThis.visit.walk.at?.mode === 'riding' && performance.now() - from < 20000) {
      const { walk, engine } = globalThis.visit
      const { phase } = walk.journey, pose = walk.journey.pose()
      rows.push([performance.now() - from, phase, pose.level, engine.room.storey ?? engine.room.floor, walk.at.x, walk.at.z])
      await new Promise(requestAnimationFrame)
    }
    return rows
  })
  await until(() => globalThis.visit.walk.journey?.phase === 'shutting')
  assert.ok(await page.evaluate(() => globalThis.visit.walk.at.x > globalThis.visit.engine.room.lift[0] - 0.6), 'rides where they stood')
  await shot('boarding')
  await until(() => globalThis.visit.walk.journey?.pose().level > 4)
  assert.match(await page.textContent('.walk-where'), /Going up.*of 1\d/)
  await shot('riding')
  await until(() => globalThis.visit.walk.journey?.phase === 'opening')
  await shot('arriving')
  await mode('walking')
  clearInterval(churn)
  const rows = await track
  for (let i = 1; i < rows.length; i++) {
    const [, , level, , x, z] = rows[i], [, , before, , px, pz] = rows[i - 1]
    assert.ok(level >= before && level - before < 0.35, 'a jump in the ride: ' + before + ' to ' + level)
    if (rows[i][1] !== 'travelling') assert.ok(Math.hypot(x - px, z - pz) < 0.35, 'a jump on foot')
  }
  assert.ok(coming > 6)
  const top = await at()
  assert.equal(top.level, 9)
  assert.match(await page.textContent('.walk-where'), /Floor 10 of 1\d/)
  // Look all round and straight down from the highest terrace.
  await go('terrace')
  await shot('top')
  const bare = await gaps(page)
  const worst = bare.reduce((a, b) => (a[2] > b[2] ? a : b))
  assert.ok(bare.every((row) => row[2] >= 0), 'every picture was read')
  assert.ok(worst[2] < 12, 'nothing drawn at pitch ' + worst[0] + ', turn ' + worst[1] + ': ' + worst[2] + ' pixels')
  // A ride can be cut short. It still arrives where it was going.
  await go('lift')
  await chooseFloor(page, 2)
  await mode('riding')
  await until(() => globalThis.visit.walk.journey?.phase === 'travelling')
  await page.keyboard.press('e')
  await until(() => globalThis.visit.walk.at?.mode === 'walking' && globalThis.visit.walk.at.level === 1)
  await page.keyboard.press('Escape')
  await mode('paused')
  await page.keyboard.press('Escape')
  await until(() => !document.body.classList.contains('walking'))
  assert.deepEqual(issues, [])
  await page.close()
  return { seconds: (rows.at(-1)[0] / 1000).toFixed(1), bare: worst[2] }
}

async function garden(small, region) {
  const { page, issues, at, until, shot, go } = await visit(small, region)
  await go('water')
  const shore = await at()
  assert.ok(shore.y < -1.5, region + ' reached the shore at ' + shore.y)
  await shot('shore')
  // Turn round and walk back up to the letterbox with real keys.
  const route = () =>
    page.evaluate(() => {
      const { walk, engine } = globalThis.visit
      const [lx, lz] = engine.room.lift
      const path = walk.ground.route([walk.at.x, walk.at.z], [lx - 1.3, lz])
      const next = path?.find(([x, z]) => Math.hypot(x - walk.at.x, z - walk.at.z) > 0.5)
      if (next) walk.put({ yaw: Math.atan2(next[0] - walk.at.x, next[1] - walk.at.z), pitch: 0 })
      return !!path
    })
  assert.ok(await route())
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  let post
  for (let i = 0; i < 110; i++) {
    await page.waitForTimeout(90)
    await route()
    const here = await at()
    if (!post && here.y > 0) {
      post = true
      await shot('steps')
    }
    if (here.y > 1.5 && (await page.evaluate(() => globalThis.visit.walk.at.z < (globalThis.visit.engine.room.frontage?.edge ?? 99)))) break
  }
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  assert.ok((await at()).y > 1.5, region + ' came back up to the terrace, at ' + JSON.stringify(await at()))
  // The letterbox and the sign answer from the steps.
  for (const thing of ['letterbox', 'sign']) {
    await page.evaluate((thing) => {
      const { walk, engine } = globalThis.visit
      const spot = engine.outsideThing(thing)
      const near = walk.ground.nearest(spot.x, spot.z, 4)
      walk.put({ x: near[0], z: near[1], y: walk.ground.height(...near) + 1.56 })
      const { x, y, z } = walk.at
      walk.put({ yaw: Math.atan2(spot.x - x, spot.z - z), pitch: Math.atan2(spot.y - y, Math.hypot(spot.x - x, spot.z - z)) })
    }, thing)
    await page.waitForTimeout(200)
    // In a plain browser there is no list of offices for the sign to open.
    await until((thing) => globalThis.visit.engine.pickAhead(2.3)?.action === thing, thing)
    if (thing === 'letterbox') await until(() => globalThis.visit.walk.at.facing?.title === 'Open the letterbox')
    else assert.equal((await at()).facing, undefined)
  }
  assert.deepEqual(issues, [])
  await page.close()
}

try {
  const [tall, small] = await Promise.all([office('tower', 40), office('cabin', 2)])
  browser = await chromium.launch({ channel: values.channel })
  const [trip] = await Promise.all([
    ride(tall),
    (async () => {
      const regions = ['cascadia', 'kyoto', 'socal', 'atlantic', 'venice', 'cape']
      await Promise.all([0, 1].map(async (lane) => {
        for (const [i, region] of regions.entries()) if (i % 2 === lane) await garden(small, region)
      }))
    })(),
  ])
  console.log(`Rode ten floors in ${trip.seconds} s while people came and went. Nothing missing below the top terrace. Walked to the water and back in six regions.`)
} finally {
  await browser?.close()
  for (const server of opened) await server.close?.()
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
}
process.exit(process.exitCode ?? 0)
