import { hasArcades, hasSashes } from './climate.js'
import { barrelTiles } from './architecture.js'

// Window gardens grow along the closed side of the shell, outside the
// walkable polygon. Both views measure from the same rear corner.
export function gardenBays({ region, depth, floor = 0, headquarters = false, snow = false }, part) {
  const count = Math.max(1, Math.floor((depth - 3.4) / 3.45))
  const step = (depth - 3.4) / count
  const cream = 0xffedce,
    brass = 0xbf8650,
    tile = 0xb75941,
    blue = 0x466783,
    cedar = 0xa56545
  const trim = headquarters ? 0x347166 : region === 'atlantic' ? blue : region === 'socal' ? tile : 0x335750
  const pale = snow ? 0xfffaf5 : cream
  for (let i = 0; i < count; i++) {
    const mid = 2.26 + (i + 0.5) * step,
      width = Math.min(2.96, step - 0.28),
      half = width / 2
    const box = (t, u, y, inset, w, h, d, roll = 0) => part('box', t, mid + u, y, -inset, w, h, d, 0, 0, roll)
    const planter = (u, y, inset, w) => {
      box(trim, u, y, inset, w, 0.26, 0.47)
      box(brass, u, y + 0.129, inset, w + 0.04, 0.034, 0.49)
      for (let j = 0; j < w * 8; j++) {
        const x = mid + u - w / 2 + 0.068 + j * 0.123
        part(
          'leaf',
          j % 2 ? 0x54765d : 0x7b9971,
          x,
          y + 0.21,
          -inset,
          0.175,
          0.24 + (j % 3) * 0.058,
          0.29,
          0,
          j * 2.4,
          0.2 * Math.cos(j * 4),
        )
        if (snow || j % 3 === 1)
          part(
            snow ? 'snow' : 'leaf',
            snow ? pale : region === 'socal' ? 0xe4818d : 0xffd69d,
            x,
            y + 0.36,
            -inset,
            0.12,
            0.084,
            0.116,
            j,
          )
      }
    }
    box(trim, 0, 0.03, 0.454, width, 0.134, 1.04)
    box(cream, 0, 0.118, 0.454, width, 0.053, 1.04)
    for (const s of [-1, 1]) {
      box(brass, s * (half - 0.19), -0.099, 0.32, 0.103, 0.214, 0.106)
      part('box', trim, mid + s * (half - 0.19), -0.105, -0.447, 0.099, 0.079, 0.906, -0.18)
    }
    if (headquarters) {
      // Copper ribs with a tall central glasshouse lantern.
      for (const s of [-1, 1]) box(trim, s * half, 1.24, 0.89, 0.07, 2.2, 0.07)
      part('arch', trim, mid, 2.515, -0.89, width + 0.1, 0.585, 0.09)
      part('arch', brass, mid, 2.51, -0.89, width - 0.136, 0.421, 0.116)
      box(brass, 0, 2.49, 0.89, 0.029, 0.438, 0.03)
      part('lamp', cream, mid, 2.216, -0.89, 0.188, 0.204, 0.167)
      planter(0, 0.312, 0.749, width - 0.02)
    } else if (hasArcades(region)) {
      // A tiny tiled courtyard, with a scalloped fountain and a clay canopy.
      for (const s of [-1, 1]) {
        box(cream, s * (half - 0.099), 1.203, 0.822, 0.206, 2.18, 0.21)
        box(tile, s * (half - 0.099), 2.184, 0.822, 0.279, 0.092, 0.27)
        planter(s * (half - 0.49), 0.295, 0.719, 0.65)
      }
      part('arch', cream, mid, 2.513, -0.824, width, 0.62, 0.216)
      barrelTiles(part, mid, 2.854, -0.53, width + 0.243, 1.21, -0.16, snow)
      for (let j = -3; j <= 3; j++)
        box(j % 2 ? 0x448991 : cream, j * 0.119, 0.311, 0.554, 0.114, 0.295, 0.718)
      box(0x71c3be, 0, 0.47, 0.554, 0.805, 0.025, 0.65)
      box(cream, 0, 0.58, 0.567, 0.13, 0.225, 0.131)
      box(0x6aacac, 0, 0.706, 0.567, 0.375, 0.064, 0.375)
    } else if (hasSashes(region)) {
      // Pitched reading bay with a cushion, books and a warm sconce.
      for (const s of [-1, 1]) {
        box(cream, s * (half - 0.062), 1.23, 0.853, 0.107, 2.24, 0.111)
        box(snow ? pale : blue, (s * half) / 2, 2.61, 0.531, half * 1.14, 0.14, 1.19, -s * 0.29)
        box(cream, (s * half) / 2, 2.529, 1.088, half * 1.14, 0.113, 0.111, -s * 0.29)
        box(blue, s * (half - 0.33), 0.59, 0.512, 0.44, 0.247, 0.374, s * 0.19)
      }
      box(cream, 0, 0.26, 0.548, width, 0.254, 0.814)
      box(0xd48d73, 0, 0.427, 0.53, width - 0.198, 0.112, 0.663)
      for (let j = 0; j < 3; j++)
        box([blue, cream, brass][j], 0.342, 0.519 + j * 0.059, 0.559, 0.32 - 0.019 * j, 0.054, 0.219)
      box(brass, -half + 0.22, 2.099, 0.788, 0.036, 0.51, 0.041)
      part('lamp', cream, mid - half + 0.22, 1.834, -0.788, 0.256, 0.223, 0.237)
    } else {
      // A chain spills from the eave into alternating cedar rain gardens.
      const end = (i + floor) % 2 ? 1 : -1
      for (let j = 0; j < 11; j++) box(cedar, 0, 0.194 + j * 0.038, 0.673, width - 0.05, 0.026, 0.484)
      planter(0, 0.574, 0.674, width - 0.094)
      planter(end * 0.24, 0.289, 1.016, width - 0.582)
      box(trim, 0, 0.134, 1.037, width, 0.11, 0.526)
      box(cedar, 0, 2.997, 0.472, width, 0.133, 1.092)
      box(snow ? pale : trim, 0, 3.087, 0.474, width + 0.062, 0.05, 1.132)
      box(brass, end * (half - 0.179), 1.91, 0.779, 0.022, 2.109, 0.021)
      for (let j = 0; j < 10; j++)
        box(0xcc8654, end * (half - 0.179), 0.976 + j * 0.203, 0.779, 0.092, 0.064, 0.093)
    }
  }
}
