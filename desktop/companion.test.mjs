import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import test from 'node:test'
import { companionController } from './companion.mjs'
import { placement, fitWindow, watchDisplay } from './placement.mjs'

const primary = { x: 0, y: 30, width: 1440, height: 870 }
const left = { x: -1080, y: -220, width: 1080, height: 1800 }
const initial = { x: 24, y: 40, width: 820, height: 560 }
const desk = { id: 'a'.repeat(24), personId: 'b'.repeat(24) }

test('native drawing hints and player stops respect power events even while minimized', () => {
  const sent = []
  const stops = []
  let bounds = initial,
    battery = false,
    minimized = false,
    destroyed = false
  const win = Object.assign(new EventEmitter(), {
    getBounds: () => bounds,
    isDestroyed: () => false,
    isMinimized: () => minimized,
    webContents: {
      isDestroyed: () => destroyed,
      send(channel, ...args) {
        if (channel === 'garden:sound-stop') return stops.push(args)
        assert.equal(channel, 'garden:cadence')
        sent.push(args[0])
      },
    },
  })
  const displays = Object.assign(new EventEmitter(), {
    getAllDisplays: () => [{ bounds: primary }, { bounds: left }],
  })
  const power = Object.assign(new EventEmitter(), { isOnBatteryPower: () => battery })
  const ready = watchDisplay(win, displays, power)
  ready()
  bounds = { ...initial, x: -1080 }
  win.emit('move')
  battery = true
  power.emit('on-battery')
  power.emit('lock-screen')
  power.emit('suspend')
  power.emit('unlock-screen')
  power.emit('resume')
  bounds = { ...initial, x: 1440 }
  win.emit('move')
  battery = false
  power.emit('on-ac')
  minimized = true
  bounds = initial
  win.emit('move')
  assert.deepEqual(stops, [[], []])
  for (const name of [
    'lock-screen',
    'suspend',
    'resume',
    'unlock-screen',
    'user-did-resign-active',
    'user-did-become-active',
  ])
    power.emit(name, { private: true })
  minimized = false
  win.emit('restore')
  power.emit('speed-limit-change', { limit: 75 })
  ready()
  power.emit('speed-limit-change', { limit: 100 })
  destroyed = true
  power.emit('lock-screen')
  assert.deepEqual(sent, [
    'normal',
    'reserve',
    'pause',
    'reserve',
    'pause',
    'normal',
    'reserve',
    'reserve',
    'normal',
  ])
  assert.deepEqual(stops, [[], [], [], [], []])
  win.emit('closed')
  assert.deepEqual(power.eventNames(), [])
  assert.deepEqual(displays.eventNames(), [])
  assert.deepEqual(win.eventNames(), [])
})

test('the preload sends a page-scoped listening flag and receives payload-free stops', async () => {
  const window = new EventTarget()
  const ipcRenderer = new EventEmitter()
  const events = []
  const calls = []
  let api
  ipcRenderer.invoke = async (...args) => {
    calls.push(args)
    return true
  }
  window.addEventListener('garden-sound-stop', (event) => events.push(event))
  const contextBridge = {
    exposeInMainWorld(_name, bridge) {
      api = bridge
      assert.equal(bridge.stopSound, undefined)
    },
  }
  runInNewContext(readFileSync(new URL('./preload.cjs', import.meta.url), 'utf8'), {
    window,
    Event,
    process: { platform: 'darwin' },
    require(name) {
      assert.equal(name, 'electron')
      return { contextBridge, ipcRenderer }
    },
  })
  assert.equal(await api.setListening('yes'), false)
  const pending = api.setListening(true, { extra: 'private' })
  assert.deepEqual(calls, [])
  ipcRenderer.emit('garden:ready', {}, 27)
  assert.equal(await pending, true)
  ipcRenderer.emit('garden:ready', {}, 28)
  assert.equal(await api.setListening(false), true)
  assert.deepEqual(calls, [
    ['garden:listening', 27, true],
    ['garden:listening', 27, false],
  ])
  ipcRenderer.emit('garden:sound-stop', { sender: 'private' }, 'reason')
  assert.equal(events.length, 1)
  assert.equal(events[0].detail, undefined)
  assert.equal(events[0].sender, undefined)
})

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'garden-views-'))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const getDisplayMatching = ({ x }) => ({ workArea: x < 0 ? left : primary })
  const screen = { getDisplayMatching, getPrimaryDisplay: () => ({ workArea: primary }) }
  const positions = placement(screen, directory)
  const notices = [],
    messages = []
  let tray = [],
    items = [],
    busy = false,
    otherOffices = false
  const find = (id) => items.find((item) => item.id === id)
  const controller = companionController({
    busy: () => busy,
    otherOffices: () => otherOffices,
    menu: () => ({ getMenuItemById: find }),
    positions,
    status: {
      supported: true,
      onActivate() {},
      destroy() {},
      update(count, next) {
        tray = next
      },
      notify(click, failed) {
        notices.push({ click, failed })
      },
    },
  })
  items = controller.viewItems
  const win = Object.assign(new EventEmitter(), {
    bounds: initial,
    webContents: { isDestroyed: () => false, send: (...args) => messages.push(args) },
    getNormalBounds() {
      return this.bounds
    },
    isDestroyed: () => false,
    isFullScreen: () => false,
    isMinimized: () => false,
    isMaximized() {
      return this.max
    },
    isFocused() {
      return this.active
    },
    unmaximize() {
      this.max = false
    },
    maximize() {
      this.max = true
    },
    setAlwaysOnTop(on, level) {
      this.pin = on
      this.level = level
    },
    setFullScreenable() {},
    setMinimumSize() {},
    setBounds(bounds) {
      this.bounds = bounds
    },
    show() {},
    focus() {
      this.active = true
    },
  })
  const page = controller.attach(win, true, true)
  return {
    controller,
    page,
    win,
    screen,
    directory,
    messages,
    notices,
    find,
    trayItem: (id) => tray.find((item) => item.id === id),
    busy: (value) => (busy = value),
    offices(value) {
      otherOffices = value
      controller.projectsChanged()
    },
  }
}

test('Mute player is tray-only while enabled and leaves the minimized companion undisturbed', (t) => {
  const { controller, page, win, find, trayItem, busy, messages } = fixture(t)
  controller.setSmall(true)
  win.isMinimized = () => true
  for (const invalid of ['true', null, 0, [], {}]) assert.equal(controller.setListening(page, invalid), false)
  assert.equal(trayItem('mutePlayer'), undefined)
  assert.equal(controller.setListening(page, true), true)
  assert.equal(find('mutePlayer'), undefined)
  const action = trayItem('mutePlayer')
  assert.equal(action.label, 'Mute player')
  assert.equal(controller.setListening(page, true), true)
  busy(true)
  messages.length = 0
  action.click()
  action.click()
  assert.equal(win.active, undefined)
  assert.deepEqual(messages, [['garden:sound-stop']])
  assert.equal(trayItem('mutePlayer'), undefined)
  controller.close()
})

test('player updates and mute actions cannot cross document or project boundaries', (t) => {
  const { controller, win, page, trayItem, messages } = fixture(t)
  controller.setListening(page, true)
  const previous = trayItem('mutePlayer')
  controller.reset()
  assert.equal(controller.setListening(page, true), false)
  const reloaded = controller.attach(win, true, true)
  assert.equal(controller.setListening(page, true), false)
  assert.equal(trayItem('mutePlayer'), undefined)
  assert.equal(controller.setListening(reloaded, true), true)
  previous.click()
  assert.equal(trayItem('mutePlayer').label, 'Mute player')
  assert.equal(
    messages.some(([name]) => name === 'garden:sound-stop'),
    false,
  )
  const welcome = controller.attach(Object.create(win), true, false)
  assert.equal(trayItem('mutePlayer'), undefined)
  assert.equal(controller.setListening(welcome, true), true)
  assert.equal(controller.setListening(reloaded, false), false)
  assert.equal(controller.setListening(welcome, false), true)
  assert.equal(trayItem('mutePlayer'), undefined)
  const unknown = controller.attach(win, false, true)
  assert.equal(controller.setListening(unknown, true), false)
  controller.close()
})

test('the campus command is project-scoped, generic and returns the companion to full size', (t) => {
  const { controller, win, find, trayItem, offices, busy, messages } = fixture(t)
  const command = find('checkOffices')
  assert.equal(command.accelerator, 'CmdOrCtrl+Shift+L')
  assert.equal(command.enabled, false)
  assert.equal(trayItem('checkOffices'), undefined)
  offices(true)
  assert.equal(command.enabled, true)
  controller.setSmall(true)
  const prior = trayItem('checkOffices')
  assert.equal(prior.label, 'Check other offices…')
  busy(true)
  prior.click()
  busy(false)
  assert.equal(messages.at(-1)[1], true)
  prior.click()
  assert.equal(win.active, true)
  assert.deepEqual(messages.slice(-2), [['garden:companion', false], ['garden:campus-check']])
  prior.click()
  const stale = trayItem('checkOffices')
  offices(false)
  stale.click()
  command.click()
  assert.equal(command.enabled, false)
  offices(true)
  controller.attach(win, false, true)
  command.click()
  assert.equal(command.enabled, false)
  controller.attach(win, true, false)
  command.click()
  assert.equal(command.enabled, false)
  assert.equal(messages.filter(([name]) => name === 'garden:campus-check').length, 1)
  controller.close()
})

test('only two geometry rectangles persist, independently positioned and clamped to available displays', (t) => {
  const { controller, win, directory, screen, find } = fixture(t)
  win.max = true
  find('pin').click()
  assert.ok(controller.setSmall(true))
  assert.equal(win.level, process.platform === 'win32' ? 'pop-up-menu' : undefined)
  assert.equal(win.max, false)
  assert.equal(win.pin, true)
  const companion = { x: -1020, y: -122, width: 430, height: 375 }
  win.bounds = { ...companion, name: 'never saved' }
  controller.setSmall(false)
  assert.ok(win.max)
  assert.equal(win.pin, false)
  assert.deepEqual(win.bounds, initial)
  controller.close()
  const file = join(directory, 'garden-windows.json')
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { office: initial, companion })
  assert.deepEqual(placement(screen, directory).bounds(true), companion)
  screen.getDisplayMatching = screen.getPrimaryDisplay
  assert.deepEqual(placement(screen, directory).bounds(true), { ...companion, x: 0, y: 30 })
  writeFileSync(file, JSON.stringify({ office: { ...initial, width: 'wide' } }))
  assert.deepEqual(placement(screen, directory).bounds(), fitWindow(null, primary))
  writeFileSync(file, '{')
  assert.deepEqual(placement(screen, directory).bounds(), fitWindow(null, primary))
})

test('the first wait and a focused window stay silent, the next background request returns from companion', (t) => {
  const { controller, win, find, notices, messages } = fixture(t)
  controller.attention([desk], false)
  assert.equal(find('notify').checked, false)
  assert.equal(notices.length, 0)
  find('notify').click()
  win.active = true
  controller.attention([], false)
  controller.attention([desk], false)
  assert.equal(notices.length, 0)
  controller.setSmall(true)
  win.active = false
  controller.attention([], false)
  controller.attention([desk], false)
  assert.equal(notices.length, 1)
  notices[0].click()
  assert.equal(win.active, true)
  assert.deepEqual(messages.slice(-2), [
    ['garden:companion', false],
    ['garden:request', desk],
  ])
  controller.close()
})

test('a previous menu, alert or unknown page cannot steer a new project', (t) => {
  const { controller, win, find, trayItem, notices, messages } = fixture(t)
  controller.attention([], false)
  find('notify').click()
  controller.attention([desk], false)
  const previous = trayItem('visitWaiting')
  controller.attach(Object.create(win), true, true)
  assert.equal(find('notify').checked, false)
  controller.attention([desk], false)
  notices[0].click()
  previous.click()
  assert.equal(
    messages.some(([name]) => name === 'garden:request'),
    false,
  )
  controller.reset()
  controller.attach(win, false, true)
  assert.equal(controller.setSmall(true), false)
  assert.equal(controller.attention([desk], false), false)
  assert.equal(find('visitWaiting').enabled, false)
  controller.attach(win, true, false)
  assert.equal(controller.attention([desk], false), false)
  assert.equal(controller.setSmall(true), true)
  controller.close()
})

test('an unavailable notification service leaves the tray action available', (t) => {
  const { controller, find, notices, trayItem, messages, busy } = fixture(t)
  controller.attention([], false)
  find('notify').click()
  controller.attention([desk], false)
  notices[0].failed()
  assert.equal(find('notify').enabled, false)
  assert.equal(find('notify').checked, false)
  busy(true)
  trayItem('visitWaiting').click()
  assert.equal(
    messages.some(([name]) => name === 'garden:request'),
    false,
  )
  busy(false)
  trayItem('visitWaiting').click()
  assert.deepEqual(messages.at(-1), ['garden:request', desk])
  controller.close()
})
