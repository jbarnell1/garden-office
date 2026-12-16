import { randomUUID } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const minimum = { width: 420, height: 480 }
const compact = { width: 360, height: 270 }
const clamp = (n, min, max) => Math.min(Math.max(n, min), max)

// Store only DIP rectangles. A missing display or a newly moved Dock must
// never strand the window's title bar beyond the available work area.
function rectangle(value) {
  if (!value) return
  const { x, y, width, height } = value
  if (
    [x, y, width, height].every((v) => Number.isInteger(v) && Math.abs(v) <= 100000) &&
    width > 0 &&
    height > 0
  )
    return { x, y, width, height }
}

export function fitWindow(saved, area, companion = false) {
  const size = companion ? compact : minimum
  const width = clamp(saved?.width ?? (companion ? 560 : 1400), size.width, area.width)
  const height = clamp(saved?.height ?? (companion ? 396 : 920), size.height, area.height)
  const dx = area.width - width
  const dy = area.height - height
  const x = saved?.x ?? area.x + (companion ? dx - 24 : Math.floor(dx / 2))
  const y = saved?.y ?? area.y + (companion ? 24 : Math.floor(dy / 2))
  return { x: clamp(x, area.x, area.x + dx), y: clamp(y, area.y, area.y + dy), width, height }
}

// DOM visibility handles tab switches and hidden windows. A desktop window
// can also be entirely beyond a display edge or behind a locked screen.
// Keep monitor geometry and the reason for a sound stop in this process.
export function watchDisplay(win, screen, power) {
  let battery = power.isOnBatteryPower()
  let limited = false
  let sleeping = false
  let locked = false
  let previous
  const releases = []
  const alive = () => !win.isDestroyed() && !win.webContents.isDestroyed()
  function refresh() {
    if (!alive()) return
    const { x, y, width, height } = win.getBounds()
    const displays = screen.getAllDisplays()
    const outside =
      displays.length > 0 &&
      !displays.some(
        ({ bounds: b }) => x < b.x + b.width && y < b.y + b.height && x + width > b.x && y + height > b.y,
      )
    const pause = sleeping || locked || outside || win.isMinimized()
    const mode = pause ? 'pause' : battery || limited ? 'reserve' : 'normal'
    if (previous === mode) return
    previous = mode
    win.webContents.send('garden:cadence', mode)
  }
  function listen(source, events, handler) {
    for (const name of events) {
      source.on(name, handler)
      releases.push(() => source.off(name, handler))
    }
  }
  function watch(source, events, update) {
    listen(source, events, (event) => {
      update?.(event)
      refresh()
    })
  }
  // A minimized office may already be paused for drawing. Its player
  // still needs a stop signal, with no matching autoplay on return.
  listen(power, ['lock-screen', 'suspend', 'user-did-resign-active'], () => {
    if (alive()) win.webContents.send('garden:sound-stop')
  })
  watch(win, ['move', 'resize', 'minimize', 'restore'])
  watch(screen, ['display-added', 'display-removed', 'display-metrics-changed'])
  watch(power, ['on-ac', 'on-battery'], () => (battery = power.isOnBatteryPower()))
  watch(power, ['speed-limit-change'], ({ limit }) => (limited = limit < 100))
  watch(power, ['lock-screen'], () => (locked = true))
  watch(power, ['unlock-screen'], () => (locked = false))
  watch(power, ['suspend'], () => (sleeping = true))
  watch(power, ['resume'], () => (sleeping = false))
  win.once('closed', () => releases.forEach((release) => release()))
  return () => {
    // New pages have their own preload and need the current state, even if unchanged.
    previous = undefined
    refresh()
  }
}

export function placement(screen, directory) {
  const file = join(directory, 'garden-windows.json')
  let office, companion
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'))
    office = rectangle(data.office)
    companion = rectangle(data.companion)
  } catch {
    // First launch or invalid state. Fall back to the primary display.
  }
  function capture(win, small) {
    if (win.isDestroyed() || win.isFullScreen()) return
    const bounds = rectangle(win.getNormalBounds())
    if (!bounds) return
    if (small) companion = bounds
    else office = bounds
  }
  function bounds(small = false) {
    const saved = small ? companion : office
    const display = saved || office ? screen.getDisplayMatching(saved ?? office) : screen.getPrimaryDisplay()
    return fitWindow(saved, display.workArea, small)
  }
  function change(win, small) {
    const size = small ? compact : minimum
    if (win.isMaximized()) win.unmaximize()
    win.setMinimumSize(size.width, size.height)
    win.setBounds(bounds(small))
  }
  function save() {
    try {
      const tmp = file + '.' + randomUUID()
      writeFileSync(tmp, JSON.stringify({ office, companion }), { flag: 'wx', mode: 0o600 })
      renameSync(tmp, file)
    } catch {
      console.warn('Could not save Garden Office window positions.')
    }
  }
  return { bounds, capture, change, save }
}
