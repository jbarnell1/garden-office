// Separate development entry point. The packaged app never loads this helper.
import assert from 'node:assert/strict'
import { app, dialog, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { projectKey } from '../observer/project.mjs'
import { recordHook } from '../observer/index.mjs'
import { startServer } from '../server.mjs'

const home = process.env.GARDEN_CHECK_HOME
const pictures = process.env.GARDEN_DESKTOP_PICTURES
const studio = join(home, 'Juniper Studio')
const profile = join(home, 'profile')
for (const folder of [studio, profile]) mkdirSync(folder)
if (pictures) mkdirSync(pictures, { recursive: true })
app.setPath('userData', profile)
process.env.GARDEN_OFFICE_HOME = join(home, 'office')
delete process.env.GARDEN_RETURN
delete process.env.GARDEN_SEAT
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
const scope = await projectKey(studio)
const signal = (i, event) =>
  recordHook(scope, ['claude', 'codex', 'copilot'][i % 3], {
    cwd: studio,
    session_id: 'bench-' + i,
    tool_name: 'Read',
    hook_event_name: event,
  })
for (let i = 0; i < 52; i++) await signal(i, 'PreToolUse')

function fail(reason) {
  console.error(reason)
  app.exit(1)
}
dialog.showErrorBox = () => fail('Unexpected native error')
dialog.showMessageBox = () => fail('Unexpected native prompt')
shell.openExternal = () => fail('Unexpected external launch')

function instrument() {
  // Count callbacks that actually clear the WebGL framebuffer. This measures
  // JS submission time only, not GPU time or a battery-life estimate.
  const canvas = document.getElementById('scene')
  const context = canvas.getContext('webgl2')
  let focused = true
  Object.defineProperty(document, 'hasFocus', { value: () => focused })
  window.focused = (next) => {
    focused = next
    dispatchEvent(new Event(next ? 'focus' : 'blur'))
  }
  window.cadence = (mode) => {
    document.documentElement.dataset.cadence = mode
    dispatchEvent(new Event('garden-cadence'))
  }
  window.loss = context.getExtension('WEBGL_lose_context')
  const clear = context.clear.bind(context)
  const frame = window.requestAnimationFrame.bind(window)
  let current, frames, calls, js, updates, start
  context.clear = (...args) => {
    if (current) current.painted = true
    return clear(...args)
  }
  window.requestAnimationFrame = (callback) =>
    frame((stamp) => {
      const before = performance.now()
      current = { painted: false }
      try {
        return callback(stamp)
      } finally {
        calls++
        if (current.painted) {
          frames++
          js += performance.now() - before
        }
        current = undefined
      }
    })
  const get = window.fetch.bind(window)
  window.fetch = (url, ...args) => {
    if (String(url).includes('api/activity')) updates++
    return get(url, ...args)
  }
  window.begin = () => {
    frames = calls = js = updates = 0
    start = performance.now()
  }
  window.result = () => {
    const seconds = (performance.now() - start) / 1000
    const rate = (n) => Math.round((n / seconds) * 10) / 10
    return {
      fps: rate(frames),
      callbacks: rate(calls),
      jsMsPerSecond: Math.round(js / seconds),
      polls: updates,
    }
  }
  window.focused(true)
}

async function measure(win) {
  const page = win.webContents
  const run = (code) => page.executeJavaScript(code)
  const wait = async (condition) => {
    for (let i = 0; i < 110; i++) {
      if (await run('!!(' + condition + ')')) return
      await delay(160)
    }
    throw Error('State timeout: ' + condition)
  }
  const sample = async (name, wait = 3100) => {
    await run('window.begin()')
    await delay(wait)
    const stats = await run('window.result()')
    console.log(name, JSON.stringify(stats))
    if (pictures)
      writeFileSync(
        join(pictures, name + '.png'),
        (await page.capturePage(undefined, { stayHidden: true })).toPNG(),
      )
    return stats
  }
  const still = async (name) => {
    const stats = await sample(name)
    // The 30-second weather refresh can request a single updated frame.
    assert.ok(stats.fps < 1 && stats.callbacks < 1, 'A still view should stop drawing')
    assert.ok(stats.polls > 0, 'Activity polling stopped')
  }
  win.setContentSize(1140, 740)
  await wait("document.querySelector('#loading')?.hidden")
  await wait("document.querySelectorAll('#people .person').length>=4")
  await wait("document.querySelector('#floor').textContent.includes('13')")
  console.log(
    'Studio',
    await run("document.querySelector('#floor').textContent"),
    await run("document.querySelector('#scene').width+'x'+document.querySelector('#scene').height"),
  )
  await run('(' + instrument.toString() + ')()')
  await delay(6500)
  console.log(
    'WebGL',
    app.getGPUFeatureStatus().webgl,
    'compositing',
    app.getGPUFeatureStatus().gpu_compositing,
  )
  const reduced = await run("matchMedia('(prefers-reduced-motion: reduce)').matches")
  if (!reduced) {
    const baseline = await sample('office')
    assert.ok(baseline.fps > 0 && baseline.fps <= 32, 'Expected an animated office at up to 30 fps')
    await run(
      "document.querySelector('#scene').dispatchEvent(new WheelEvent('wheel',{deltaY:-640,cancelable:true}))",
    )
    await sample('camera', 760)
    await delay(1500)
    await run('window.focused(false)')
    await delay(1800)
    await sample('unfocused')
    await run('window.focused(true); document.getElementById("building").click()')
    await delay(2600)
    await sample('tower')
    await run('document.getElementById("building").click()')
    await wait('document.querySelector("#directory").hidden')
    await run("document.querySelector('#quiet').click()")
    win.setContentSize(560, 396)
    await wait("document.body.classList.contains('quiet-view')")
    await run('window.focused(false)')
    await delay(2200)
    await sample('companion')
    await run("window.cadence('reserve')")
    await delay(500)
    await sample('reserve')
    await run("window.cadence('pause')")
    await still('paused')
    await signal(0, 'PermissionRequest')
    await wait("document.querySelector('#quiet-need[data-visit]')")
    await run("window.cadence('normal')")
    await delay(500)
    assert.ok((await sample('request', 1300)).fps > 0)
    await run('window.focused(true); document.querySelector("#quiet-exit").click()')
    win.setContentSize(1140, 740)
    await delay(1800)
    await run("document.querySelector('#scene').style.transform='translateX(-200vw)'")
    await delay(700)
    await still('outside')
    await run("document.querySelector('#scene').style.transform=''")
    await delay(550)
    assert.ok((await sample('returned', 1300)).fps > 0)
    await run("document.getElementById('more').click()")
    await delay(1650)
    await still('sheet')
    await run("document.getElementById('motion').click(); document.getElementById('sheet').close()")
  } else console.log('Reduced motion requested by the system. Skipping animated samples.')
  await delay(1700)
  await still('still')
  if (await run('!!window.loss')) {
    await run('window.loss.loseContext()')
    await wait("document.querySelector('#scene').getContext('webgl2').isContextLost()")
    await delay(400)
    await run('window.begin(); window.loss.restoreContext()')
    await wait(
      "!document.querySelector('#scene').getContext('webgl2').isContextLost() && window.result().fps>0",
    )
    await delay(1200)
    await still('restored')
  } else console.log('WEBGL_lose_context unavailable. Skipping the GPU recovery test.')
  // An explicit play command can run a single example with ambient motion
  // off. The final pose and timeline must be painted before the clock rests.
  await run(`document.getElementById('example').click()
    document.getElementById('more').click()
    if (document.getElementById('loop').checked) document.getElementById('loop').click()
    document.getElementById('sheet').close()
    const timeline = document.getElementById('timeline')
    timeline.value = 990
    timeline.dispatchEvent(new Event('input'))
    document.getElementById('play').click()`)
  await wait(
    "document.getElementById('timeline').value==='1000' && document.getElementById('play').ariaLabel==='Play'",
  )
  await delay(500)
  await still('endpoint')
  writeFileSync(join(home, 'passed'), 'ok')
  win.close()
}
setTimeout(() => fail('Timed out waiting for frames'), 140000)
app
  .whenReady()
  .then(async () => {
    const server = await startServer({ projectPath: studio })
    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        offscreen: true,
        backgroundThrottling: false,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    win.webContents.setFrameRate(60)
    win.webContents.on('paint', () => {})
    await win.loadURL(server.url)
    try {
      await measure(win)
    } catch (error) {
      fail(error)
    } finally {
      await server.close()
      app.quit()
    }
  })
  .catch(fail)
