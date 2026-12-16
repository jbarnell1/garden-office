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
