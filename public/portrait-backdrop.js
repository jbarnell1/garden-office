import { hasArcades, hasSashes } from './climate.js'
// A second use for the studio's local horizon paintings. The only
// source accepted here is a packaged illustration, never a project URL.
const windows = {
  cascadia: {
    art: new URL('./cascadia.webp', import.meta.url),
    wall: ['#f3ca94', '#ce845a'],
    trim: '#914d34',
    accent: '#ffd08e',
    sky: ['#bedbd5', '#ffcca5', '#c2dbcf'],
  },
  atlantic: {
    art: new URL('./atlantic.webp', import.meta.url),
    wall: ['#fff4d6', '#d3d5c5'],
    trim: '#417082',
    accent: '#ecc37b',
    sky: ['#acbfea', '#f5c6c5', '#86a9d2'],
  },
  socal: {
    art: new URL('./socal.webp', import.meta.url),
    wall: ['#ffecc2', '#edaa89'],
    trim: '#bf694e',
    accent: '#ffdb9b',
    sky: ['#9ecae2', '#f5ccb1', '#84cfcc'],
  },
}
windows.kyoto = {
  ...windows.cascadia,
  art: new URL('./kyoto.webp', import.meta.url),
  trim: '#653831',
  accent: '#dd7555',
}
windows.venice = {
  ...windows.socal,
  art: new URL('./venice.webp', import.meta.url),
  trim: '#357b77',
  accent: '#eda966',
}
windows.cape = {
  ...windows.atlantic,
  art: new URL('./cape.webp', import.meta.url),
  trim: '#32655b',
  accent: '#ffaca1',
}
export const portraitRegions = Object.freeze(Object.keys(windows))

function aperture(region) {
  const path = new Path2D()
  if (hasSashes(region)) path.arc(500, 512, 463, 0, Math.PI * 2)
  else if (hasArcades(region)) {
    path.moveTo(59, 1000)
    path.lineTo(59, 430)
    path.ellipse(500, 430, 441, 379, 0, Math.PI, 2 * Math.PI)
    path.lineTo(941, 1000)
    path.closePath()
  } else path.roundRect(55, 55, 890, 1000, 48)
  return path
}

// Brass fasteners on the boathouse porthole, or a pair of inset glazed
// tiles in the plaster spandrels of the coastal courtyard.
function details(g, region) {
  if (hasSashes(region)) {
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      const x = 500 + 454 * Math.cos(a),
        y = 512 + 454 * Math.sin(a)
      g.fillStyle = '#264d65'
      g.beginPath()
      g.arc(x, y + 1, 5, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#ffe9ac'
      g.beginPath()
      g.arc(x - 1, y - 1, 3.5, 0, Math.PI * 2)
      g.fill()
    }
  } else if (hasArcades(region)) {
    for (const x of [93, 907]) {
      g.save()
      g.translate(x, 92)
      g.rotate(Math.PI / 4)
      for (const [r, ink] of [
        [41, '#c36547'],
        [35, '#fff1c9'],
        [31, '#3c8984'],
      ]) {
        g.fillStyle = ink
        g.fillRect(-r, -r, 2 * r, 2 * r)
      }
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2)
        g.fillStyle = '#ffdda2'
        g.beginPath()
        g.ellipse(15, 0, 10, 5, 0, 0, Math.PI * 2)
        g.fill()
      }
      g.restore()
    }
  }
}

export async function portraitBackdrop(region, size) {
  const { art, wall, trim, accent, sky } = windows[region]
  const image = new Image()
  image.src = art.href
  // A missing cached painting on an offline client still leaves a pastel sky.
  const painted = await image.decode().then(
    () => true,
    () => false,
  )
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d', { alpha: false })
  g.scale(size / 1000, size / 1000)
  function wash(colors, direction = [0, 0, 0, 1000]) {
    const gradient = g.createLinearGradient(...direction)
    colors.forEach((tone, i) => gradient.addColorStop(i / (colors.length - 1), tone))
    g.fillStyle = gradient
    g.fillRect(0, 0, 1000, 1000)
  }
  wash(wall, [0, 0, 921, 889])
  if (region === 'cascadia' || region === 'kyoto') {
    g.fillStyle = '#86462729'
    for (let i = 0; i < 24; i++) g.fillRect(6 + i * 43, 0, 3, 1000)
  }
  const frame = aperture(region)
  for (const [width, color] of [
    [61, trim],
    [53, accent],
    [48, trim],
    [33, accent],
    [28, trim],
  ]) {
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke(frame)
  }
  g.save()
  g.clip(frame)
  wash(sky)
  if (painted) {
    // Keep the lighthouse and ridge inside the two sides of the frame.
    const y = 117,
      h = 738
    const w = hasSashes(region) ? 935 : 984
    const x = (1000 - w) / 2
    g.drawImage(image, 0, 0, image.width, 1, x, 0, w, y)
    g.drawImage(image, x, y, w, h)
    g.drawImage(image, 0, image.height - 92, image.width, 92, x, y + h - 63, w, 1063 - y - h)
  }
  wash(['#fff2c750', '#fff4e227', '#fdecc65f'])
  if (region === 'cascadia') {
    g.fillStyle = trim
    g.fillRect(36, 124, 930, 13)
    g.fillStyle = accent
    g.fillRect(36, 124, 930, 4)
    for (const x of [198, 348, 652, 802]) {
      g.fillStyle = trim
      g.fillRect(x, 45, 10, 79)
      g.fillStyle = accent
      g.fillRect(x, 45, 3, 79)
    }
  }
  const haze = g.createRadialGradient(211, 188, 20, 220, 190, 504)
  haze.addColorStop(0, '#fffbd887')
  haze.addColorStop(1, '#fff3db00')
  g.fillStyle = haze
  g.fillRect(0, 0, 1000, 1000)
  for (const [x, y, r] of [
    [230, 313, 13],
    [262, 268, 5],
    [738, 202, 8],
    [846, 318, 12],
    [878, 358, 4],
    [324, 624, 8],
    [138, 572, 9],
  ]) {
    g.fillStyle = '#fff7ddea'
    g.beginPath()
    g.moveTo(x, y - r)
    for (const [sx, sy] of [
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ])
      g.quadraticCurveTo(
        x + sx * r * 0.14,
        y + sy * r * 0.16,
        x + (sx === sy ? 0 : sx * r * 0.73),
        y + (sx === sy ? sy * r : 0),
      )
    g.fill()
  }
  g.restore()
  details(g, region)
  g.shadowColor = '#67381f88'
  g.shadowBlur = size * 0.014
  g.shadowOffsetX = size * 0.006
  g.shadowOffsetY = size * 0.008
  g.strokeStyle = '#ffeaba'
  g.lineWidth = 4
  g.stroke(frame)
  return canvas
}
