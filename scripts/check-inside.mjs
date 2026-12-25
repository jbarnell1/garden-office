// Step inside the fictional office. A scripted walk crosses every built-in
// layout in all six regions, then keys and pointer drive the real page.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { pretendPointer } from './pretend-pointer.mjs'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const files = new Map(await assembleSite())
// This copy of the page exposes its own controller to the check.
function reveal(name, from, to) {
  const text = String(files.get(name)).replaceAll('\r\n', '\n')
  assert.equal(text.split(from).length, 2, name)
  files.set(name, Buffer.from(text.replace(from, to)))
}
reveal('studio.js', '  views = viewPicker({', '  globalThis.inside = { walk, engine, canStepInside }\n  views = viewPicker({')
reveal('scene.js', '    get layoutVersion() {', '    lens: () => [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements],\n    // The first drawn surface under a visitor\'s shoulders, measured apart\n    // from the survey they walk on.\n    under(x, y, z) {\n      const moving = new Set([...actors.map((a) => a.root), ...chairs, card, signals.root, nook.cat, canopy])\n      const ray = new T.Raycaster(new T.Vector3(x, y, z), new T.Vector3(0, -1, 0), 0, 3)\n      const shown = (o) => { for (; o; o = o.parent) if (!o.visible || moving.has(o)) return false; return true }\n      const solid = []\n      floorRoot.traverse((o) => o.isMesh && shown(o) && solid.push(o))\n      const drawn = ray.intersectObjects(solid, false)[0]?.point.y\n      if (drawn !== undefined) return drawn\n      const hill = exterior.scene.getObjectByName("Alpine headland")\n      return ray.intersectObject(hill, false)[0]?.point.y\n    },\n    get layoutVersion() {')
const browser = await chromium.launch({ channel: values.channel })
const issues = []
async function open(size = { width: 1280, height: 800 }, prepare) {
  const fixture = await fixturePage(browser, files, size)
  const { page, base } = fixture
  page.setDefaultTimeout(20000)
  await pretendPointer(page)
  if (prepare) await page.addInitScript(prepare)
  await page.goto(base)
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.waitForFunction(() => globalThis.inside && document.querySelector('#labels [data-person]'))
  issues.push(fixture.issues)
  return page
}

async function layouts(regions) {
  const page = await open({ width: 720, height: 480 })
  const rows = await page.evaluate(async (regions) => {
    const rules = await import('./walk-rules.js')
    const { roomTemplates } = await import('./room-templates.js')
    const { buildOffice } = await import('./work.js')
    const { terracePlaces } = await import('./terrace-seat.js')
    const { engine } = globalThis.inside
    const at = Date.now()
    const crew = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, type: 'working', at, host: 'claude', history: [] }))
    const plans = [
      ['one person', buildOffice('a', {}, crew(1), at).floors[0].plan],
      ['six people', buildOffice('a', {}, crew(6), at).floors[0].plan],
      ['upstairs', buildOffice('a', {}, crew(12), at).floors[1].plan],
      ...roomTemplates.map(({ name, plan, decor }) => [name, buildOffice('a', { ...plan, decor }, crew(4), at).floors[0].plan]),
    ]
    const rows = []
    for (const region of regions)
      for (const [name, base] of plans) {
        engine.rebuild(base, 'Spring', region, base)
        engine.changeSeason('Spring', region, base)
        const field = engine.ground()
        const plan = engine.room
        const start = [plan.lift[0] - 1.3, plan.lift[1]]
        const area = field.reach(...start)
        const v = rules.visitorAt(field, ...start)
        const faults = []
        const goals = [
          ...plan.seats.map((s, i) => ['desk ' + (i + 1), rules.besidePerson(field, s)]),
          ['coffee', { x: plan.coffee[0], z: plan.coffee[1] }],
          ['table', { x: plan.table[0], z: plan.table[1] }],
          ['sofa', { x: plan.nook[0], z: plan.nook[1] + 1 }],
          ...terracePlaces(plan, region).map((s, i) => ['terrace ' + (i + 1), s]),
          ['lift', { x: start[0], z: start[1] }],
        ]
        // The garden belongs to the ground floor.
        const shore = engine.places().find((p) => p.id === 'shore')
        if (!(plan.storey ?? plan.floor)) goals.splice(4, 0, ['the water', shore])
        else if (shore) faults.push('a garden upstairs')
        let steps = 0
        for (const [label, goal] of goals) {
          const near = goal && field.nearest(goal.x, goal.z)
          const route = near && field.route([v.x, v.z], near)
          if (!route) {
            faults.push('no way to ' + label)
            continue
          }
          for (let i = 0; route.length && i < 4000; i++, steps++) {
            const next = rules.followRoute(v, route, field)
            if (!next) break
            rules.walkStep(v, next, 1 / 30, field)
            if (!field.stands(v.x, v.z)) faults.push('off the floor by ' + label)
            if (steps % 12) continue
            const floor = field.height(v.x, v.z)
            // A shoe covers the gap between two boards, or a narrow drain. A single
            // ray doesn't. Nothing excuses standing in something solid.
            const above = engine.under(v.x, floor + 1.25, v.z) - floor
            const shoe = above > 0 ? [[0, 0], [0.03, 0]] : [[0, 0], [0.03, 0], [0, 0.12], [0, -0.12], [0.12, 0], [-0.12, 0]]
            const stands = shoe.some(([x, z]) => Math.abs(engine.under(v.x + x, floor + 1.25, v.z + z) - floor) < 0.23)
            if (!stands) faults.push('standing in something by ' + label + ' at ' + v.x.toFixed(2) + ',' + v.z.toFixed(2))
          }
          if (Math.hypot(v.x - near[0], v.z - near[1]) > 0.3) faults.push('stuck before ' + label)
          if (Math.hypot(near[0] - goal.x, near[1] - goal.z) > 1.7) faults.push(label + ' is out of reach')
        }
        // Lean on every wall and corner for a while, one long frame included.
        for (let i = 0; i < 260; i++) {
          v.yaw = i * 2.399
          for (let j = 0; j < 7; j++) rules.walkStep(v, { forward: 1, side: 0, fast: true }, j ? 0.1 : 1, field)
          if (!field.stands(v.x, v.z)) faults.push('pushed through something')
        }
        rows.push({ region, name, area, steps, faults: [...new Set(faults)] })
      }
    return rows
  }, regions)
  await page.close()
  return rows
}

const eyeOf = (page) => page.evaluate(() => globalThis.inside.walk.at)
const mode = (page, name) => page.waitForFunction((name) => (globalThis.inside.walk.at?.mode ?? 'outside') === name, name)
async function visit() {
  const page = await open()
  const lens = () => page.evaluate(() => globalThis.inside.engine.lens())
  await page.waitForTimeout(1500)
  await page.mouse.move(400, 500)
  await page.mouse.down()
  await page.mouse.move(470, 470, { steps: 5 })
  await page.mouse.up()
  await page.waitForTimeout(1600)
  const before = await lens()
  await page.keyboard.press('i')
  await mode(page, 'walking')
  assert.equal(await page.isVisible('header'), false)
  assert.equal(await page.isVisible('aside'), false)
  const start = await eyeOf(page)
  await page.keyboard.down('w')
  await page.waitForTimeout(700)
  // Letters that are shortcuts outside do nothing here.
  for (const key of ['s', 'b', 'p', 'z']) await page.keyboard.press(key)
  await page.keyboard.up('w')
  await page.waitForTimeout(300)
  const moved = await eyeOf(page)
  assert.ok(Math.hypot(moved.x - start.x, moved.z - start.z) > 0.7)
  assert.equal(await page.isVisible('#sheet'), false)
  assert.equal(moved.level, 0)
  // Arrow keys turn the way they point. Yaw grows to the left.
  await page.keyboard.press('ArrowRight', { delay: 250 })
  const right = await eyeOf(page)
  assert.ok(swing(moved, right) < -0.2)
  await page.keyboard.press('ArrowLeft', { delay: 250 })
  assert.ok(swing(right, await eyeOf(page)) > 0.2)
  const frames = await page.evaluate(async () => {
    const times = []
    let last
    dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }))
    for (let i = 0; i < 150; i++) {
      const now = await new Promise(requestAnimationFrame)
      if (last) times.push(now - last)
      last = now
    }
    dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true }))
    times.sort((a, b) => a - b)
    return { median: times[75], slow: times[142] }
  })
  if (values.shots) await page.screenshot({ path: join(values.shots, 'inside-walk.png') })
  await page.keyboard.press('Escape')
  await mode(page, 'paused')
  if (values.shots) await page.screenshot({ path: join(values.shots, 'inside-paused.png') })
  // Held keys never survive a pause.
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await page.keyboard.press('Enter')
  await mode(page, 'walking')
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await mode(page, 'paused')
  await page.keyboard.press('Escape')
  await mode(page, 'outside')
  await page.waitForTimeout(700)
  const after = await lens()
  after.forEach((n, i) => assert.ok(Math.abs(n - before[i]) < 1e-3, 'the view came back exactly'))
  assert.equal(await page.isVisible('header'), true)
  await page.keyboard.press('b')
  await page.waitForSelector('#directory:not([hidden])')
  await page.keyboard.press('i')
  assert.equal(await eyeOf(page), undefined)
  await page.close()
  return frames
}

// No pointer capture: drag to look, click to walk.
const swing = (a, b) => Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
async function dragging() {
  const page = await open(undefined, () => {
    Element.prototype.requestPointerLock = undefined
  })
  await page.click('#view-picker')
  await page.click('[data-destination=inside]')
  await mode(page, 'walking')
  const start = await eyeOf(page)
  await page.mouse.move(700, 400)
  await page.mouse.down()
  await page.mouse.move(500, 460, { steps: 6 })
  await page.mouse.up()
  const turned = await eyeOf(page)
  // Dragging holds on to the room, so pulling it left turns you right.
  assert.ok(swing(start, turned) < -0.3)
  assert.equal(turned.x, start.x)
  await page.mouse.click(640, 640)
  await page.waitForTimeout(1200)
  const there = await eyeOf(page)
  assert.ok(Math.hypot(there.x - start.x, there.z - start.z) > 0.4, 'walked to the spot')
  await page.keyboard.press('Escape')
  await page.click('[data-walk=leave]')
  await mode(page, 'outside')
  await page.close()
}

try {
  // Measure and press keys while nothing else competes for the graphics card.
  const frames = await visit()
  const [a, b, c] = await Promise.all([
    layouts(['cascadia', 'kyoto']), layouts(['socal', 'atlantic']), layouts(['venice', 'cape']), dragging(),
  ])
  const rows = [...a, ...b, ...c]
  for (const row of rows.filter((r) => r.faults.length)) console.log(row.region, row.name, row.faults.join(', '))
  assert.equal(rows.flatMap((r) => r.faults).length, 0)
  assert.deepEqual(issues.flat(), [])
  console.log(
    `Walked ${rows.length} layouts, ${rows.reduce((n, r) => n + r.steps, 0)} steps, ${Math.round(Math.min(...rows.map((r) => r.area)))} to ${Math.round(Math.max(...rows.map((r) => r.area)))} m² each. ` +
      `Turning: ${frames.median.toFixed(1)} ms median, ${frames.slow.toFixed(1)} ms at the 95th percentile.`,
  )
} finally {
  await browser.close()
}
