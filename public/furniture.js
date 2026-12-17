import * as THREE from './three.js'
import { drawAlbum, drawPrint, postcardUV, studios } from './regional-interiors.js'
import { espressoHousing } from './espresso.js'

// All dimensions are metres. Materials stay shared so the room can batch static meshes.
const { PI, sin, cos } = Math
const tau = PI * 2
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const materials = new Map()
const geometries = new Map()
function cached(pool, key, build) {
  if (!pool.has(key)) pool.set(key, build())
  return pool.get(key)
}
function texture(w, h, draw) {
  const sheet = document.createElement('canvas')
  sheet.width = w
  sheet.height = h
  const ctx = sheet.getContext('2d')
  let seed = 8317
  draw(ctx, () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296)
  const map = new THREE.CanvasTexture(sheet)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function grain(kind) {
  return texture(512, 256, (c, random) => {
    c.fillStyle = '#f9f7f2'
    c.fillRect(0, 0, 512, 256)
    if (kind === 'oak') {
      for (let i = 0; i < 440; i++) {
        c.beginPath()
        const row = random() * 266 - 5
        const t = 2 * sin(row / 11) + 6
        for (let x = 0; x <= 512; x += 8) {
          c.lineTo(x, row + t * sin(x * 0.011 + row * 0.026) + random() * 0.5)
        }
        c.strokeStyle = random() > 0.5 ? '#ffffff53' : '#92472128'
        c.lineWidth = random() * 1.5
        c.stroke()
      }
    }
    for (let i = 0; i < (kind === 'linen' ? 44000 : 9000); i++) {
      const size = random()
      c.fillStyle = i % 2 ? '#ffffffb0' : '#76595142'
      c.fillRect(random() * 512, random() * 256, kind === 'stone' ? size * 3.5 : size * 1.7, size * 2)
    }
  })
}
function mat(color, finish = '') {
  if (color.isMaterial) return color
  return cached(materials, color + '/' + finish, () => {
    const textured = ['oak', 'linen', 'stone'].includes(finish)
    const metal = finish === 'metal'
    return new THREE.MeshStandardMaterial({
      color,
      metalness: metal ? 0.38 : 0.03,
      roughness: metal ? 0.3 : finish === 'glaze' ? 0.27 : 0.78,
      map: textured ? cached(materials, 'grain/' + finish, () => grain(finish)) : null,
      side: finish === 'leaf' ? THREE.DoubleSide : THREE.FrontSide,
    })
  })
}
const oak = () => mat('#efc795', 'oak')
const cream = () => mat('#fff1df', 'glaze')
const brass = mat('#d8a263', 'metal')
const silver = mat('#d8d6cf', 'metal')
const pewter = mat('#79695d', 'metal')
const ink = '#414247'
const bookColors = ['#9bb7ab', '#c3805e', '#77869b', '#cfacc1', '#dda753']
function place(group, node, x, y, z) {
  node.position.set(x, y, z)
  group.add(node)
  return node
}
function detail(group, name, x, y, z, turn = 0) {
  const g = place(group, new THREE.Group(), x, y, z)
  g.name = name
  g.rotation.y = turn
  return g
}
function mesh(group, geometry, material, x, y, z) {
  const m = place(group, new THREE.Mesh(geometry, mat(material)), x, y, z)
  m.castShadow = m.receiveShadow = !m.material.isMeshBasicMaterial
  return m
}
function geometry(vertices, uvs, triangles, normals) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(triangles)
  if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  else g.computeVertexNormals()
  return g
}

// Mill the top and bottom edges independently of the plan's corner radius.
function rounded(w, h, d, r, bevel) {
  if (!r) return new THREE.BoxGeometry(w, h, d)
  r = Math.min(r, w * 0.49, d * 0.49)
  const b = Math.min(r * 0.94, h * 0.48, bevel)
  const verts = [],
    normals = [],
    uvs = [],
    indices = []
  const steps = r >= 0.04 ? 6 : r >= 0.01 ? 3 : 1
  const ring = 4 * (steps + 1)
  const levels = b > 0.003 ? [-2, -1, 0, 0, 1, 2] : [-2, 0, 0, 2]
  levels.forEach((level, row) => {
    const angle = (level * PI) / 4
    const radius = r - b * (1 - cos(angle))
    const y = (h * 0.5 - b) * (row < levels.length / 2 ? -1 : 1) + b * sin(angle)
    for (let corner = 0; corner < 4; corner++) {
      for (let j = 0; j <= steps; j++) {
        const t = ((corner + j / steps) * PI) / 2
        const x = (corner === 1 || corner === 2 ? -1 : 1) * (w * 0.5 - r) + radius * cos(t)
        const z = (corner > 1 ? -1 : 1) * (d * 0.5 - r) + radius * sin(t)
        verts.push(x, y, z)
        normals.push(cos(t) * cos(angle), sin(angle), sin(t) * cos(angle))
        uvs.push(x / w + 0.5, z / d + 0.5)
        if (row) {
          const k = corner * (steps + 1) + j
          const a = (row - 1) * ring + k,
            next = (row - 1) * ring + ((k + 1) % ring)
          indices.push(a, a + ring, next, next, a + ring, next + ring)
        }
      }
    }
  })
  const top = (levels.length - 1) * ring
  for (let i = 1; i < ring - 1; i++) indices.push(0, i, i + 1, top, top + i + 1, top + i)
  return geometry(verts, uvs, indices, normals)
}
function block(g, color, x, y, z, w, h, d, r = 0, bevel = 0.008) {
  const geo = cached(geometries, [w, h, d, r, bevel].join(), () => rounded(w, h, d, r, bevel))
  return mesh(g, geo, color, x, y, z)
}
function lathe(g, color, x, y, z, points, segments = 24) {
  const geo = cached(
    geometries,
    'lathe/' + [segments, ...points].join(),
    () =>
      new THREE.LatheGeometry(
        points.map(([r, h]) => new THREE.Vector2(r, h)),
        segments,
      ),
  )
  return mesh(g, geo, color, x, y, z)
}
function cylinder(g, color, x, y, z, radius, height, top = radius, n = 16) {
  const geo = cached(
    geometries,
    'cylinder/' + [radius, height, top, n].join(),
    () => new THREE.CylinderGeometry(top, radius, height, n),
  )
  return mesh(g, geo, color, x, y, z)
}
function span(g, color, start, end, radius, taper = radius) {
  const a = V(...start),
    b = V(...end),
    mid = a.clone().lerp(b, 0.5)
  const m = cylinder(g, color, mid.x, mid.y, mid.z, radius, a.distanceTo(b), taper, 8)
  m.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize())
  return m
}
function curve(g, color, points, radius) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => V(...p)))
  mesh(g, new THREE.TubeGeometry(path, points.length * 3, radius, 6), color, 0, 0, 0)
}
function decal(g, material, x, y, z, width, height, back = false) {
  const obj = mesh(g, new THREE.PlaneGeometry(width, height), material, x, y, z)
  if (back) obj.rotation.y = PI
  return obj
}

// Original, fictional screen contents. Never samples the user's display or session.
function display(index) {
  return cached(materials, 'display/' + index, () => {
    const map = texture(960, 540, (c, rand) => {
      function rect(x, y, w, h, color, r = 0) {
        c.fillStyle = color
        c.beginPath()
        c.roundRect(x, y, w, h, r)
        c.fill()
      }
      function label(str, x, y, size, color) {
        c.fillStyle = color
        c.font = '600 ' + size + 'px system-ui, sans-serif'
        c.fillText(str, x, y)
      }
      if (index === 2) {
        rect(0, 0, 960, 540, '#334c66')
        for (let i = 0; i < 48; i++) rect(i * 20, 0, 1, 540, '#425e7d')
        for (let i = 0; i < 27; i++) rect(0, i * 20, 960, 1, '#425e7d')
        label('STUDY   04    /    EAST PAVILION', 55, 77, 22, '#fff1c3')
        c.strokeStyle = '#f2e2be'
        c.lineWidth = 5
        c.strokeRect(57, 125, 663, 347)
        for (const [x, y, w, h] of [
          [57, 125, 190, 260],
          [247, 125, 473, 145],
          [545, 270, 175, 202],
          [302, 312, 172, 118],
        ]) {
          c.strokeRect(x, y, w, h)
          rect(x + 12, y + 12, w - 24, h - 24, '#53787f', 3)
        }
        for (let i = 0; i < 9; i++)
          rect(762, 123 + i * 35, 65 + rand() * 74, 10, i === 0 ? '#edb072' : '#95b4bc', 3)
      } else if (index === 3) {
        rect(0, 0, 960, 540, '#f6f1e4')
        rect(0, 0, 960, 61, '#70576e')
        label('NOTEBOOK      /      09', 38, 39, 20, '#fff0c9')
        label('Working in the garden', 76, 153, 41, '#405849')
        for (let i = 0; i < 10; i++) {
          rect(79, 206 + i * 27, 389 + rand() * 95, 9, '#9c9894', 4)
          rect(591, 193 + i * 28, 9, 9, '#bf9878', 3)
        }
        for (let i = 0; i < 3; i++) {
          rect(645, 116 + i * 118, 242, 104, ['#eab6a3', '#aed5c6', '#cebdd5'][i], 7)
          for (let j = 0; j < 3; j++) rect(671, 143 + i * 118 + j * 21, 138 + rand() * 54, 7, '#645666', 3)
        }
      } else if (!index) {
        rect(0, 0, 960, 540, '#f4f0e8')
        rect(0, 0, 960, 50, '#2d4649')
        label('STUDIO   /   MATERIALS', 32, 33, 17, '#ffefd5')
        label('Courtyard studies', 46, 119, 38, '#2c4845')
        label('PALETTE     03', 777, 115, 17, '#747369')
        for (let i = 0; i < 3; i++) {
          const x = 46 + i * 296
          rect(x, 158, 276, 234, ['#ebbb97', '#b7cfce', '#b7b5ce'][i], 12)
          c.fillStyle = '#ffe7b2'
          c.beginPath()
          c.arc(x + 67 + i * 44, 220 + i * 15, 32, 0, tau)
          c.fill()
          for (let row = 0; row < 3; row++) {
            c.beginPath()
            c.moveTo(x, 380)
            for (let j = 0; j <= 23; j++)
              c.lineTo(x + j * 12, 274 + row * 32 + 24 * sin(j * 0.2 + i + row * 2))
            c.lineTo(x + 276, 385)
            c.lineTo(x, 385)
            c.fillStyle = ['#c1826e', '#65847c', '#354f55'][(row + i) % 3]
            c.fill()
          }
          for (let j = 0; j < 4; j++) rect(x + j * 70, 410, 65, 44, bookColors[(i + j) % 5], 6)
          label(['01   Ash', '02   Eucalyptus', '03   Lilac'][i], x, 495, 18, '#3e504e')
        }
      } else {
        rect(0, 0, 960, 540, '#223144')
        rect(0, 0, 960, 43, '#35475d')
        rect(0, 43, 192, 497, '#29394c')
        for (let i = 0; i < 3; i++) rect(22 + i * 23, 15, 13, 13, ['#de8e83', '#e6b969', '#88c399'][i], 7)
        label('garden.ts', 231, 29, 16, '#d3dfec')
        const palette = ['#e4a887', '#b6aadd', '#85c9cb', '#cfdfeb', '#91c29a']
        for (let row = 0; row < 14; row++) {
          rect(29 + (row % 3) * 17, 80 + row * 24, 9, 9, palette[row % 5], 1)
          rect(46 + (row % 3) * 17, 82 + row * 24, 42 + rand() * 58, 6, '#8596ac', 3)
        }
        for (let row = 0; row < 18; row++) {
          label(String(row + 1), 208, 78 + row * 20, 12, '#71849a')
          if (row === 4 || row === 14) continue
          let x = 250 + 22 * (row % 5)
          for (let k = 0; k < 3 + (row % 4); k++) {
            const w = 14 + rand() * 90
            rect(x, 69 + row * 20, w, 9, palette[(k + row) % 5], 2)
            x += w + 10
          }
        }
        rect(192, 443, 768, 2, '#526378')
        label('✓   Tests passed', 224, 491, 18, '#b3daa2')
        rect(0, 519, 960, 21, '#54847e')
      }
    })
    return new THREE.MeshBasicMaterial({ map, toneMapped: false })
  })
}

function monitor(g, index, { print, lacquer }) {
  const stand = detail(g, 'Adjustable monitor', 0, 0.74, 0.166)
  block(stand, silver, 0, 0.009, 0, 0.222, 0.018, 0.153, 0.03, 0.005)
  block(stand, silver, 0, 0.173, 0.044, 0.069, 0.316, 0.032, 0.008)
  cylinder(stand, pewter, 0, 0.327, 0.043, 0.018, 0.094).rotation.z = PI / 2
  const panel = detail(stand, 'Display', 0, 0.343, 0)
  panel.rotation.x = 0.08
  block(panel, lacquer, 0, 0, 0, 0.642, 0.036, 0.385, 0.018, 0.006).rotation.x = PI / 2
  block(panel, ink, 0, 0.008, -0.018, 0.635, 0.006, 0.359, 0.013, 0.002).rotation.x = PI / 2
  decal(panel, display(index), 0, 0.008, -0.0214, 0.612, 0.34425, true)
  const snapshot = detail(panel, 'Taped travel photo', -0.179, 0.031, 0.019)
  snapshot.rotation.z = 0.12 - 0.08 * index
  block(snapshot, '#fffaf0', 0, 0, 0, 0.213, 0.176, 0.001)
  print(snapshot, index, 0, 0.009, 0.0011, 0.195, 0.138)
  block(snapshot, '#ffe09b', -0.012, 0.088, 0.0014, 0.072, 0.023, 0.001).rotation.z = 0.105
  for (let i = 0; i < 2; i++) {
    const note = detail(panel, 'Page marker', 0.185 + i * 0.09, 0.114 - i * 0.035, 0.019)
    note.rotation.z = i ? 0.08 : -0.092
    block(note, i ? '#f0baa3' : '#ffe09b', 0, 0, 0, 0.083, 0.082, 0.001)
    for (let k = 0; k < 3; k++)
      block(note, '#ac7f70', -0.004 * k, 0.019 - 0.014 * k, 0.0008, 0.055 - 0.008 * k, 0.002, 0.0007)
  }
  cylinder(panel, ink, 0, 0.183, -0.021, 0.0023, 0.002).rotation.x = PI / 2
  block(panel, silver, 0, 0.006, 0.021, 0.131, 0.02, 0.117, 0.017).rotation.x = PI / 2
  // Low contrast rear air vents
  for (let i = 0; i < 15; i++) block(panel, pewter, (i - 7) * 0.009, -0.101, 0.018, 0.003, 0.014, 0.001)
}
function inputDevices(g, index) {
  block(g, mat(upholstery[index][3], 'linen'), -0.027, 0.742, -0.173, 0.833, 0.004, 0.336, 0.033)
  const kb = detail(g, 'Keyboard', 0, 0.744, -0.18)
  block(kb, silver, 0, 0.004, 0, 0.386, 0.008, 0.13, 0.009)
  for (let row = 0; row < 6; row++) {
    const widths =
      row === 0
        ? [1, 1, 1, 1, 7, 1, 1, 1, 1, 1, 1, 1]
        : row === 1
          ? [2.4, ...Array(13).fill(1), 2.6]
          : row === 2
            ? [1.8, ...Array(14).fill(1), 2.2]
            : row === 3
              ? [1.4, ...Array(15).fill(1), 1.6]
              : Array(18).fill(1)
    let left = -0.1845
    widths.forEach((s, i) => {
      block(
        kb,
        i === 0 && row === 5 ? '#ea9278' : '#fffaf0',
        left + 0.01025 * s,
        0.011,
        row * 0.0205 - 0.051,
        0.0205 * s - 0.002,
        0.006,
        0.0183,
        0.002,
        0.001,
      )
      left += 0.0205 * s
    })
  }
  const mouse = detail(g, 'Mouse', -0.302, 0.744, -0.18, 0.14)
  const shell = lathe(mouse, cream(), 0, 0, 0, [
    [0, 0],
    [0.03, 0],
    [0.035, 0.009],
    [0.034, 0.022],
    [0.024, 0.03],
    [0, 0.034],
  ])
  shell.scale.z = 1.61
  block(mouse, silver, 0, 0.033, 0.021, 0.004, 0.002, 0.018, 0.0015)
}

function cup(group, x, y, z, color, turn = 0, filled = true) {
  const g = detail(group, 'Stoneware', x, y, z, turn)
  lathe(g, color, 0, 0, 0, [
    [0, 0],
    [0.031, 0],
    [0.034, 0.005],
    [0.041, 0.018],
    [0.044, 0.071],
    [0.043, 0.083],
    [0.039, 0.084],
    [0.038, 0.076],
    [0.036, 0.015],
    [0, 0.014],
  ])
  curve(
    g,
    color,
    [
      [0.04, 0.067, 0],
      [0.067, 0.066, 0],
      [0.068, 0.046, 0],
      [0.059, 0.027, 0],
      [0.039, 0.018, 0],
    ],
    0.006,
  )
  if (filled) {
    cylinder(g, '#9d5f39', 0, 0.068, 0, 0.038, 0.002, 0.038, 24)
    for (const side of [-1, 1]) {
      const milk = cylinder(g, '#fff0cc', side * 0.008, 0.0695, 0.003, 0.011, 0.0008)
      milk.scale.z = 1.65
      milk.rotation.y = side * 0.61
    }
  }
}

function plant(group, x, y, z, size = 1) {
  const g = detail(group, 'Pepper plant', x, y, z)
  g.scale.setScalar(size)
  lathe(g, mat('#e9bd9f', 'glaze'), 0, 0, 0, [
    [0, 0],
    [0.054, 0],
    [0.067, 0.016],
    [0.076, 0.1],
    [0.074, 0.123],
    [0.069, 0.126],
    [0.065, 0.12],
    [0.064, 0.1],
    [0, 0.09],
  ])
  cylinder(g, '#655040', 0, 0.105, 0, 0.067, 0.01)
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.4
    const a = detail(g, 'Leaf', 0, 0.105, 0, angle)
    const h = 0.073 + (0.074 * i) / 14
    const u = 0.021 + 0.044 * (1 - i / 14)
    span(a, '#6a773b', [0, 0, 0], [u, h, 0], 0.0025, 0.0016)
    const verts = [],
      uv = [],
      faces = []
    const l = 0.082 + 0.031 * cos(i)
    for (let j = 0; j <= 8; j++) {
      const t = j / 8
      const w = 0.033 * sin(t * PI) ** 0.7
      const top = h + 0.038 * sin(t * PI) + t * (i * 0.009 - 0.066)
      for (const side of [-1, 0, 1]) {
        verts.push(u + l * t, top + Math.abs(side) * w * 0.28, side * w)
        uv.push(t, side * 0.5 + 0.5)
      }
      if (j > 0)
        for (const k of [0, 1]) {
          const b = j * 3 + k
          faces.push(b - 3, b - 2, b, b - 2, b + 1, b)
        }
    }
    const c = mat(['#76a05a', '#567d49', '#93b363', '#749947'][i % 4], 'leaf')
    mesh(a, geometry(verts, uv, faces), c, 0, 0, 0)
  }
}

function deskLamp(g, x, z) {
  const lamp = detail(g, 'Opal reading lamp', x, 0.74, z)
  lathe(lamp, brass, 0, 0, 0, [
    [0, 0],
    [0.076, 0],
    [0.079, 0.007],
    [0.068, 0.014],
    [0.035, 0.017],
    [0.031, 0.026],
    [0.028, 0.228],
    [0.046, 0.24],
    [0.047, 0.257],
    [0, 0.26],
  ])
  const glass = glow
  lathe(
    lamp,
    glass,
    0,
    0.226,
    0,
    [
      [0, 0.01],
      [0.114, 0.002],
      [0.136, 0.002],
      [0.138, 0.007],
      [0.133, 0.049],
      [0.121, 0.076],
      [0.094, 0.106],
      [0.061, 0.121],
      [0.025, 0.126],
      [0, 0.127],
    ],
    32,
  )
  cylinder(lamp, brass, 0, 0.355, 0, 0.019, 0.008)
}

function stationery(g, print) {
  const pin = detail(g, 'Samples', -0.577, 0.74, 0.303, -0.08)
  block(pin, oak(), 0, 0.153, 0, 0.378, 0.306, 0.023, 0.008)
  // Hanging linen cards on the gallery side of the pinboard.
  span(pin, brass, [-0.162, 0.264, 0.021], [0.162, 0.264, 0.021], 0.005)
  for (const x of [-0.159, 0.159]) block(pin, brass, x, 0.264, 0.017, 0.013, 0.019, 0.019, 0.003)
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.061
    block(pin, '#fff5e3', x, 0.177, 0.023, 0.055, 0.167, 0.002)
    block(pin, mat(bookColors[i], 'linen'), x, 0.191, 0.025, 0.055, 0.113, 0.003)
    block(pin, pewter, x, 0.115, 0.025, 0.032, 0.005, 0.002)
    block(pin, brass, x, 0.258, 0.026, 0.015, 0.025, 0.009, 0.002)
  }
  block(pin, mat('#c6ae94', 'linen'), 0, 0.153, -0.012, 0.35, 0.281, 0.003)
  for (const [i, x, y, turn] of [
    [0, 0.095, 0.193, 0.1],
    [1, -0.079, 0.222, -0.09],
    [2, -0.059, 0.091, 0.04],
  ]) {
    const sheet = detail(pin, 'Swatch', x, y, -0.015)
    sheet.rotation.z = turn
    block(sheet, '#fff6e2', 0, 0, 0, 0.114, 0.111, 0.002)
    print(sheet, i, 0, 0.009, -0.0015, 0.101, 0.074, true)
    block(sheet, pewter, 0.019, -0.038, -0.0015, 0.055, 0.004, 0.001)
    cylinder(sheet, brass, 0, 0.05, -0.004, 0.006, 0.005).rotation.x = PI / 2
  }
  block(pin, oak(), 0, 0.012, 0, 0.397, 0.024, 0.111, 0.009)
  const holder = detail(g, 'Pencils', -0.67, 0.74, 0.036)
  lathe(holder, brass, 0, 0, 0, [
    [0, 0],
    [0.038, 0],
    [0.041, 0.01],
    [0.041, 0.087],
    [0.037, 0.087],
    [0.035, 0.018],
    [0, 0.018],
  ])
  for (let i = 0; i < 5; i++) {
    const t = i * 2.4
    const x = 0.038 * cos(t),
      z = 0.038 * sin(t),
      h = 0.162 + 0.02 * sin(t * 2)
    span(holder, bookColors[i], [0, 0.02, 0], [x, h, z], 0.005)
    span(holder, '#e6ba86', [x, h, z], [x * 1.11, h + 0.015, z * 1.11], 0.005, 0.0006)
  }
}
function books(parent, x, y, z, i = 0) {
  const g = detail(parent, 'Journals', x, y, z, 0.06)
  for (let j = 0; j < 2; j++) {
    const book = detail(g, 'Notebook', 0, 0.027 * j, 0, -0.09 * j)
    block(book, bookColors[(i + j) % 5], 0, 0.0135, 0, 0.193, 0.027, 0.244, 0.009, 0.003)
    block(book, '#fff1dc', -0.003, 0.0135, -0.001, 0.19, 0.018, 0.245, 0.005, 0.002)
    block(book, brass, 0, 0.027, 0, 0.064, 0.002, 0.026, 0.005)
    block(book, '#867166', -0.065, 0.027, 0, 0.008, 0.002, 0.244)
  }
  const pen = detail(g, 'Fountain pen', 0.009, 0.062, 0, 0.45)
  cylinder(pen, pewter, 0, 0, 0, 0.006, 0.137).rotation.x = PI / 2
  cylinder(pen, brass, 0, 0, 0.041, 0.0065, 0.009).rotation.x = PI / 2
}

// A few personal possessions are more legible across the room than a crowded desktop.
const upholstery = [
  ['#dfbca9', '#edd0bd', '#bc806c', '#c4b3c9', '#e9b6a6'],
  ['#96b7ac', '#b2cec0', '#6f948c', '#98b3c4', '#78aa9f'],
  ['#ceab75', '#efd29f', '#a57752', '#adc7b6', '#efae64'],
  ['#9d9cbe', '#c0bfd5', '#7e729b', '#e6c4b0', '#ad99ba'],
]
const glow = new THREE.MeshStandardMaterial({
  color: '#fff1d6',
  emissive: '#ffbf77',
  emissiveIntensity: 0.48,
  roughness: 0.5,
})

// Keep the same material identities through desk cloning and lift previews.
// Repainting happens only when the region changes, never on the render loop.
export function studioFinishes() {
  const timber = oak().clone()
  const enamel = cream().clone()
  const lacquer = oak().clone()
  const clay = cream().clone()
  const swatches = { timber, enamel, lacquer, clay }
  const housings = new Map()
  const album = texture(768, 544, () => {})
  album.userData.shared = true
  const postcard = new THREE.MeshStandardMaterial({ map: album, roughness: 0.84 })
  const menu = new THREE.MeshStandardMaterial({ map: texture(384, 272, () => {}), roughness: 0.84 })
  let current
  function change(region) {
    if (!Object.hasOwn(studios, region)) region = 'cascadia'
    if (current === region) return
    current = region
    for (const [name, part] of housings) part.material.visible = name === region
    for (const [name, mat] of Object.entries(swatches)) mat.color.set(studios[region][name])
    drawAlbum(album.image, region)
    drawPrint(menu.map.image.getContext('2d'), region, 4)
    album.needsUpdate = menu.map.needsUpdate = true
  }
  function print(group, index, ...coords) {
    postcardUV(decal(group, postcard, ...coords).geometry, index)
  }
  function housing(group) {
    for (const region of Object.keys(studios)) {
      const part = cached(housings, region, () => espressoHousing(region))
      part.material.visible = region === current
      group.add(part.clone())
    }
  }
  change('cascadia')
  return { ...swatches, print, change, album, menu, housing }
}

function bloom(parent, x, y, z, size = 1) {
  const g = detail(parent, 'Market flowers', x, y, z)
  g.scale.setScalar(size)
  lathe(g, cream(), 0, 0, 0, [
    [0, 0],
    [0.048, 0],
    [0.069, 0.04],
    [0.071, 0.079],
    [0.06, 0.12],
    [0.026, 0.15],
    [0.029, 0.177],
    [0.021, 0.18],
    [0.018, 0.145],
    [0, 0.137],
  ])
  const stem = '#647d51'
  for (let i = 0; i < 11; i++) {
    const sprig = detail(g, 'Cosmos', 0, 0.154, 0, i * 2.4)
    const h = 0.15 + 0.116 * (1 - i / 11) + 0.025 * sin(i * 4)
    const u = 0.026 + (0.124 * i) / 11
    curve(
      sprig,
      stem,
      [
        [0, 0, 0],
        [u * 0.28, h * 0.56, 0],
        [u, h, 0],
      ],
      0.0024,
    )
    const leaf = mesh(
      sprig,
      new THREE.SphereGeometry(0.022, 7, 5),
      i % 2 ? '#819553' : stem,
      u * 0.32,
      h * 0.57,
      0.022,
    )
    leaf.scale.set(0.55, 0.21, 1.74)
    leaf.rotation.x = -0.7
    const flower = detail(sprig, 'Bloom', u, h, 0)
    flower.rotation.z = -0.37 - i * 0.09
    cylinder(flower, '#d58039', 0, 0.006, 0, 0.009, 0.012, 0.006, 8)
    const color = ['#fff1c5', '#dc7954', '#ffb095', '#fff9f5'][i % 4]
    for (let k = 0; k < 7; k++) {
      const petal = detail(flower, 'Petal', 0, 0, 0, (k * tau) / 7)
      const lobe = mesh(
        petal,
        cached(geometries, 'petal', () => new THREE.SphereGeometry(0.01, 6, 4)),
        color,
        0.015,
        0.005,
        0,
      )
      lobe.scale.set(1.4, 0.32, 0.81)
      lobe.rotation.z = 0.36
    }
  }
}

function taskLamp(parent, idx) {
  const g = detail(parent, 'Articulated reading light', 0.672, 0.74, 0.21)
  const paint = mat(idx === 1 ? '#5c8e84' : '#c27456', 'glaze')
  cylinder(g, paint, 0, 0.011, 0, 0.086, 0.022, 0.072, 28)
  span(g, brass, [0, 0.015, 0], [0.066, 0.276, 0.066], 0.009)
  span(g, brass, [0.066, 0.276, 0.066], [-0.119, 0.421, -0.026], 0.01)
  for (const [x, y, z] of [
    [0, 0.029, 0.004],
    [0.066, 0.276, 0.066],
    [-0.119, 0.421, -0.026],
  ]) {
    cylinder(g, paint, x, y, z, 0.022, 0.035).rotation.x = PI / 2
    cylinder(g, brass, x, y, z, 0.01, 0.039).rotation.x = PI / 2
  }
  const shade = detail(g, 'Enamel reflector', -0.119, 0.421, -0.026)
  shade.rotation.z = -0.48
  shade.rotation.x = 0.33
  lathe(shade, paint, 0, 0, 0, [
    [0.089, -0.133],
    [0.098, -0.133],
    [0.099, -0.127],
    [0.068, -0.061],
    [0.052, -0.048],
    [0.029, -0.04],
    [0.026, -0.009],
    [0, -0.008],
  ])
  cylinder(shade, glow, 0, -0.127, 0, 0.093, 0.007, 0.083, 24)
}

function headphones(parent) {
  const g = detail(parent, 'Studio headphones', -0.657, 0.74, -0.111, 0.37)
  block(g, pewter, 0, 0.008, 0, 0.152, 0.016, 0.106, 0.025)
  cylinder(g, brass, 0, 0.149, 0.024, 0.008, 0.28)
  block(g, oak(), 0, 0.279, 0, 0.061, 0.022, 0.083, 0.01)
  curve(
    g,
    ink,
    [
      [-0.101, 0.153, 0],
      [-0.099, 0.223, 0],
      [-0.061, 0.283, 0],
      [0, 0.3, 0],
      [0.061, 0.283, 0],
      [0.099, 0.223, 0],
      [0.101, 0.153, 0],
    ],
    0.015,
  )
  for (const side of [-1, 1]) {
    cylinder(g, ink, side * 0.078, 0.146, 0, 0.058, 0.038, 0.058, 20).rotation.z = PI / 2
    cylinder(g, '#708a86', side * 0.106, 0.146, 0, 0.052, 0.024, 0.052, 20).rotation.z = PI / 2
    cylinder(g, brass, side * 0.119, 0.146, 0, 0.019, 0.004).rotation.z = PI / 2
  }
}

function library(g) {
  const shelf = detail(g, 'Personal library', -0.602, 0.74, 0.218, -0.14)
  block(shelf, oak(), 0, 0.012, 0, 0.402, 0.024, 0.213, 0.009)
  for (const x of [-0.18, 0.18]) block(shelf, brass, x, 0.114, 0, 0.01, 0.196, 0.194, 0.004)
  for (let i = 0; i < 8; i++) {
    const x = -0.147 + 0.0415 * i,
      h = 0.215 + 0.057 * cos(i * 4)
    block(shelf, bookColors[i % 5], x, 0.024 + h / 2, 0, 0.04, h, 0.182, 0.004)
    block(shelf, '#fff0da', x, 0.024 + h, 0, 0.033, 0.001, 0.161)
    for (const y of [0.047, h - 0.018]) block(shelf, brass, x, y, -0.092, 0.035, 0.006, 0.002)
  }
}

function satchel(g) {
  const bag = detail(g, 'Field satchel', 0.507, 0.227, 0.332)
  const linen = mat('#79978d', 'linen'),
    leather = '#916044'
  block(bag, linen, 0, 0.148, 0, 0.287, 0.286, 0.085, 0.031, 0.019)
  block(bag, leather, 0, 0.028, 0, 0.289, 0.052, 0.088, 0.028, 0.012)
  block(bag, leather, 0, 0.283, 0, 0.291, 0.032, 0.088, 0.024)
  block(bag, linen, 0, 0.202, 0.044, 0.245, 0.148, 0.017, 0.007).rotation.x = 0.045
  for (const x of [-0.096, 0.096]) {
    block(bag, leather, x, 0.204, 0.054, 0.019, 0.169, 0.012, 0.004)
    block(bag, brass, x, 0.164, 0.061, 0.025, 0.021, 0.004, 0.002)
    curve(
      bag,
      leather,
      [
        [x, 0.264, 0.018],
        [x * 0.68, 0.375, 0.018],
        [x * 0.17, 0.417, 0.01],
        [0, 0.419, -0.016],
      ],
      0.008,
    )
  }
  block(bag, '#f2d9af', 0, 0.203, 0.056, 0.074, 0.044, 0.005)
  block(bag, leather, 0, 0.203, 0.059, 0.043, 0.007, 0.002)
  block(bag, brass, 0, 0.429, -0.034, 0.046, 0.079, 0.012, 0.006)
  span(bag, brass, [0, 0.416, -0.036], [0, 0.413, 0.017], 0.009)
}

function architect(g) {
  const model = detail(g, 'Courtyard maquette', -0.564, 0.74, 0.131, -0.18)
  block(model, oak(), 0, 0.016, 0, 0.408, 0.032, 0.347, 0.023)
  block(model, '#97aa7d', 0, 0.034, 0, 0.383, 0.006, 0.326, 0.015)
  for (const [x, z, w, d, h] of [
    [-0.108, 0.021, 0.112, 0.22, 0.167],
    [0.057, 0.079, 0.198, 0.104, 0.114],
    [0.098, -0.062, 0.099, 0.156, 0.085],
  ]) {
    block(model, cream(), x, 0.037 + h / 2, z, w, h, d)
    block(model, oak(), x, 0.043 + h, z, w + 0.013, 0.012, d + 0.013, 0.002)
    for (let i = -1; i <= 1; i++)
      block(model, '#788a85', x + i * w * 0.27, 0.037 + 0.6 * h, z - d / 2, w * 0.18, h * 0.48, 0.003)
  }
  for (const x of [-0.021, 0.02]) {
    cylinder(model, '#765945', x, 0.07, -0.093, 0.003, 0.074)
    lathe(
      model,
      x > 0 ? '#71844c' : '#789755',
      x,
      0.082,
      -0.093,
      [
        [0, 0],
        [0.021, 0.012],
        [0.019, 0.047],
        [0, 0.092],
      ],
      9,
    )
  }
}

export function makeDesk(index = 0, finishes = studioFinishes()) {
  index = index % 4
  const g = new THREE.Group()
  g.name = ['Colour studio', 'Development', 'Architecture', 'Editorial'][index]
  const timber = finishes.timber
  block(g, timber, 0, 0.716, 0, 1.72, 0.048, 0.8, 0.056, 0.01)
  block(g, mat('#d7ae82', 'oak'), 0, 0.669, 0.205, 1.47, 0.051, 0.052, 0.009)
  for (const side of [-1, 1]) {
    const x = side * 0.718
    block(g, timber, x, 0.666, 0, 0.082, 0.052, 0.678, 0.026)
    for (const front of [-1, 1]) {
      const foot = [x + side * 0.036, 0.016, front * 0.312]
      span(g, mat('#e1b984'), foot, [x, 0.651, front * 0.263], 0.026, 0.042)
      cylinder(g, pewter, foot[0], 0.009, foot[2], 0.026, 0.018)
    }
  }
  block(g, timber, 0.502, 0.613, 0.005, 0.325, 0.162, 0.567, 0.014)
  block(g, '#775848', 0.502, 0.614, -0.28, 0.299, 0.138, 0.006)
  block(g, finishes.lacquer, 0.502, 0.614, -0.292, 0.294, 0.131, 0.018, 0.005)
  block(g, brass, 0.502, 0.628, -0.313, 0.113, 0.012, 0.031, 0.004)
  monitor(g, index, finishes)
  inputDevices(g, index)
  if (index === 1 || index === 2) taskLamp(g, index)
  else deskLamp(g, 0.666, 0.202)
  if (index === 0) {
    stationery(g, finishes.print)
    satchel(g)
    bloom(g, 0.414, 0.74, 0.18, 0.86)
  } else if (index === 1) {
    plant(g, -0.607, 0.74, 0.205, 1.18)
    headphones(g)
  } else if (index === 2) {
    architect(g)
    plant(g, 0.434, 0.74, 0.188, 0.62)
  } else {
    library(g)
    bloom(g, 0.418, 0.74, 0.197, 0.72)
  }
  books(g, 0.522, 0.74, -0.171, (2 * index) % 5)
  const color = mat(upholstery[index][4], 'glaze')
  const x = index === 1 ? -0.501 : -0.538,
    z = index === 1 ? -0.248 : -0.168
  cylinder(g, mat('#c4935d', 'stone'), x, 0.744, z, 0.061, 0.008)
  cup(g, x, 0.748, z, color, PI * 0.8)
  return g
}

export function makeChair(index = 0) {
  index = index % 4
  const g = new THREE.Group()
  g.name = 'Upholstered swivel chair'
  const [shell, cushion, trim] = upholstery[index].slice(0, 3).map((c) => mat(c, 'linen'))
  const enamel = mat('#ede3d4', 'metal')
  for (let i = 0; i < 5; i++) {
    const foot = detail(g, 'Base', 0, 0, 0, (i * tau) / 5)
    span(foot, enamel, [0, 0.128, 0], [0.259, 0.087, 0], 0.026, 0.016)
    cylinder(foot, enamel, 0.26, 0.074, 0, 0.017, 0.048)
    for (const s of [-1, 1]) {
      cylinder(foot, ink, 0.266, 0.031, s * 0.015, 0.031, 0.018).rotation.x = PI / 2
      cylinder(foot, enamel, 0.266, 0.031, s * 0.024, 0.017, 0.003).rotation.x = PI / 2
    }
  }
  cylinder(g, enamel, 0, 0.16, 0, 0.047, 0.153, 0.042)
  cylinder(g, silver, 0, 0.28, 0, 0.029, 0.114)
  block(g, enamel, 0, 0.338, 0, 0.225, 0.055, 0.206, 0.028)
  block(g, trim, 0, 0.363, 0, 0.502, 0.038, 0.462, 0.112, 0.015)
  block(g, shell, 0, 0.388, 0.015, 0.551, 0.046, 0.49, 0.106, 0.018)
  block(g, cushion, 0, 0.423, 0.018, 0.535, 0.074, 0.481, 0.1, 0.036)

  // Bend the upholstered panel around the shoulders, relaxing the tilt at the top.
  const back = detail(g, 'Sculpted back', 0, 0.685, -0.225)
  function pad(material, w, h, d, r, z) {
    const geo = new THREE.BoxGeometry(w, h, d, 18, 16, 4)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        t = y / h + 0.5
      const edgeX = THREE.MathUtils.clamp(x, r - w / 2, w / 2 - r)
      const edgeY = THREE.MathUtils.clamp(y, r - h / 2, h / 2 - r)
      const n = V((x - edgeX) / r, (y - edgeY) / r, (2 * pos.getZ(i)) / d)
      // A soft rounded shoulder, with a broad central field for the upholstery.
      const scale = Math.pow(n.x ** 4 + n.y ** 4 + n.z ** 4, -0.25)
      const a = edgeX + n.x * scale * r,
        b = edgeY + n.y * scale * r
      pos.setXYZ(i, a * (1 - 0.094 * t), b, 0.5 * d * n.z * scale + a * a * 1.45 - 0.07 * t * t)
    }
    geo.computeVertexNormals()
    mesh(back, geo, material, 0, 0, z)
  }
  pad(shell, 0.566, 0.552, 0.065, 0.105, 0)
  pad(cushion, 0.53, 0.508, 0.051, 0.09, 0.033)
  for (const side of [-1, 1]) {
    const seam = []
    for (let step = 0; step <= 8; step++) {
      const t = 0.1 + step * 0.1
      seam.push([side * 0.156 * (1 - 0.094 * t), (t - 0.5) * 0.552, 0.156 ** 2 * 1.45 - 0.07 * t * t - 0.034])
    }
    curve(back, trim, seam, 0.0023)
    curve(
      g,
      enamel,
      [
        [side * 0.145, 0.359, -0.141],
        [side * 0.165, 0.368, -0.206],
        [side * 0.173, 0.414, -0.222],
        [side * 0.169, 0.523, -0.218],
      ],
      0.015,
    )
  }
  return g
}

function espressoMachine(g, { enamel: body, timber, housing }) {
  const metal = mat('#c2c1bd', 'metal')
  block(g, pewter, 0, 0.017, 0.001, 0.545, 0.034, 0.385, 0.031)
  block(g, metal, 0, 0.054, 0, 0.581, 0.05, 0.421, 0.037)
  block(g, ink, 0, 0.08, 0.087, 0.508, 0.008, 0.195, 0.018)
  for (let i = -11; i <= 11; i++) block(g, metal, i * 0.021, 0.086, 0.087, 0.01, 0.005, 0.162, 0.003, 0.0015)
  block(g, body, 0, 0.221, -0.122, 0.56, 0.306, 0.17, 0.03)
  block(g, metal, 0, 0.21, -0.033, 0.514, 0.263, 0.014, 0.006)
  housing(g)
  block(g, brass, 0, 0.305, 0.08, 0.54, 0.022, 0.227, 0.015)
  for (let i = 0; i < 2; i++) {
    const x = i ? 0.089 : -0.111
    cylinder(g, pewter, x, 0.279, 0.093, 0.061, 0.043, 0.068)
    cylinder(g, metal, x, 0.249, 0.093, 0.049, 0.029, 0.049)
    cylinder(g, brass, x, 0.229, 0.093, 0.013, 0.02)
    const grip = detail(g, 'Portafilter', x, 0.249, 0.093, i ? 0.43 : -0.57)
    cylinder(grip, brass, 0, 0, 0.063, 0.009, 0.06).rotation.x = PI / 2
    cylinder(grip, timber, 0, 0, 0.122, 0.016, 0.097, 0.013).rotation.x = PI / 2
    cup(g, x, 0.089, 0.093, cream(), i === 0 ? PI : 0)
  }
  curve(
    g,
    metal,
    [
      [0.205, 0.313, 0.119],
      [0.215, 0.242, 0.123],
      [0.252, 0.202, 0.164],
      [0.25, 0.13, 0.175],
    ],
    0.008,
  )
  cylinder(g, ink, 0.211, 0.258, 0.12, 0.014, 0.054).rotation.z = 0.15
  for (const side of [-1, 1]) {
    cylinder(g, brass, side * 0.208, 0.379, 0.211, 0.031, 0.023).rotation.x = PI / 2
    cylinder(g, ink, side * 0.208, 0.379, 0.233, 0.026, 0.031).rotation.x = PI / 2
    for (let k = 0; k < 3; k++) {
      cylinder(
        g,
        k === 2 ? '#afbc8b' : brass,
        side * (0.086 + k * 0.027),
        0.377,
        0.213,
        0.009,
        0.016,
      ).rotation.x = PI / 2
    }
  }
  cylinder(g, brass, 0, 0.38, 0.212, 0.048, 0.024, 0.048, 24).rotation.x = PI / 2
  cylinder(g, cream(), 0, 0.38, 0.226, 0.041, 0.006, 0.041, 24).rotation.x = PI / 2
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.46
    block(g, ink, 0.032 * sin(a), 0.38 + 0.032 * cos(a), 0.23, 0.002, 0.007, 0.002).rotation.z = -a
  }
  span(g, '#b44332', [0, 0.38, 0.231], [0.019, 0.403, 0.231], 0.003, 0.0006)
}
function grinder(g, body) {
  block(g, pewter, 0, 0.018, 0, 0.221, 0.036, 0.282, 0.028)
  lathe(g, body, 0, 0.036, -0.036, [
    [0, 0],
    [0.089, 0],
    [0.081, 0.031],
    [0.071, 0.178],
    [0.092, 0.208],
    [0.1, 0.217],
    [0.1, 0.283],
    [0.093, 0.293],
    [0, 0.293],
  ])
  cylinder(g, pewter, 0, 0.345, -0.036, 0.092, 0.034, 0.088)
  cylinder(g, '#765343', 0, 0.444, -0.036, 0.056, 0.164, 0.105, 24)
  cylinder(g, brass, 0, 0.536, -0.036, 0.11, 0.02, 0.108, 24)
  cylinder(g, pewter, 0, 0.555, -0.036, 0.019, 0.018)
  block(g, pewter, 0, 0.264, 0.074, 0.056, 0.064, 0.085, 0.01)
  cylinder(g, brass, 0, 0.211, 0.105, 0.016, 0.051, 0.023)
  lathe(g, silver, 0, 0.036, 0.079, [
    [0, 0],
    [0.04, 0],
    [0.045, 0.11],
    [0.041, 0.11],
    [0.036, 0.004],
    [0, 0.004],
  ])
}
function jar(g, x, y, z, color, scale = 1) {
  const j = detail(g, 'Canister', x, y, z)
  j.scale.setScalar(scale)
  lathe(j, color, 0, 0, 0, [
    [0, 0],
    [0.058, 0],
    [0.063, 0.008],
    [0.063, 0.139],
    [0.059, 0.153],
    [0.055, 0.155],
    [0, 0.155],
  ])
  cylinder(j, oak(), 0, 0.161, 0, 0.061, 0.014)
  cylinder(j, brass, 0, 0.174, 0, 0.012, 0.012)
  block(j, '#fff9e8', 0, 0.079, 0.061, 0.043, 0.041, 0.005)
  block(j, pewter, 0, 0.079, 0.064, 0.028, 0.003, 0.002)
}
function plates(g, x, y, z, count) {
  for (let i = 0; i < count; i++)
    lathe(g, cream(), x, y + 0.012 * i, z, [
      [0, 0],
      [0.05, 0],
      [0.096, 0.021],
      [0.096, 0.025],
      [0.09, 0.024],
      [0.045, 0.008],
      [0, 0.008],
    ])
}

function citrus(parent, x, y, z) {
  const g = detail(parent, 'Satsumas', x, y, z)
  lathe(g, mat('#657e74', 'glaze'), 0, 0, 0, [
    [0, 0],
    [0.05, 0],
    [0.056, 0.011],
    [0.117, 0.041],
    [0.122, 0.064],
    [0.118, 0.068],
    [0.11, 0.062],
    [0.104, 0.045],
    [0.045, 0.021],
    [0, 0.021],
  ])
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 5
    const fruit = detail(
      g,
      'Mandarin',
      i === 5 ? 0 : 0.064 * cos(a),
      i === 5 ? 0.111 : 0.068,
      i === 5 ? 0 : 0.064 * sin(a),
      -a,
    )
    const orange = mesh(
      fruit,
      cached(geometries, 'citrus', () => new THREE.SphereGeometry(0.04, 14, 9)),
      i % 2 ? '#df7427' : '#f39a30',
      0,
      0,
      0,
    )
    orange.scale.y = 0.9
    const leaf = mesh(
      fruit,
      cached(geometries, 'rind', () => new THREE.SphereGeometry(0.015, 8, 5)),
      '#587240',
      0.015,
      0.039,
      0.008,
    )
    leaf.scale.set(1.8, 0.21, 0.81)
    leaf.rotation.z = 0.28
  }
}

function cafeBoard(g, y, menu) {
  const board = detail(g, 'Chalkboard', -0.076, y, -0.164, -0.08)
  block(board, oak(), 0, 0.018, 0, 0.595, 0.036, 0.12, 0.012)
  block(board, mat('#81573c', 'oak'), 0, 0.226, 0, 0.564, 0.418, 0.021, 0.007)
  decal(board, menu, 0, 0.227, 0.011, 0.537, 0.381)
  for (const x of [-0.22, 0.22]) cylinder(board, brass, x, 0.405, 0.015, 0.006, 0.007).rotation.x = PI / 2
}

export function makeCafe(finishes = studioFinishes()) {
  const g = new THREE.Group()
  g.name = 'Courtyard coffee bar'
  const { timber: wood, lacquer, print, clay, enamel } = finishes
  const slate = mat('#8e7765', 'metal')
  const stone = mat('#f5e7da', 'stone')
  block(g, slate, 0, 0.058, -0.015, 2.18, 0.116, 0.505, 0.035)
  block(g, wood, 0, 0.477, -0.017, 2.37, 0.762, 0.558, 0.047, 0.012)
  block(g, wood, 0, 0.154, 0.265, 2.304, 0.09, 0.018)
  block(g, brass, 0, 0.112, 0.275, 2.301, 0.016, 0.012)
  block(g, stone, 0, 0.879, 0, 2.45, 0.062, 0.65, 0.084, 0.013)
  for (let side = -1; side <= 1; side++) {
    const x = 0.769 * side
    block(g, slate, x, 0.511, 0.263, 0.766, 0.67, 0.009)
    if (side === 1) {
      for (let row = 0; row < 3; row++) {
        const y = 0.29 + row * 0.222
        block(g, lacquer, x, y, 0.275, 0.756, 0.211, 0.023, 0.006)
        block(g, brass, x, y + 0.046, 0.299, 0.232, 0.015, 0.031, 0.006)
      }
    } else {
      block(g, lacquer, x, 0.512, 0.276, 0.758, 0.656, 0.025, 0.008)
      for (let i = -9; i <= 9; i++) block(g, lacquer, x + i * 0.04, 0.512, 0.293, 0.028, 0.653, 0.018, 0.008)
    }
  }
  // A framed enamel tile echoes the postcard at the colour desk.
  block(g, brass, 0, 0.51, 0.307, 0.495, 0.359, 0.014, 0.005)
  block(g, cream(), 0, 0.51, 0.315, 0.479, 0.343, 0.005, 0.002)
  print(g, 0, 0, 0.51, 0.318, 0.452, 0.32)
  // Slender brass suspension rails hold the shelf clear of the glazing.
  for (const x of [-0.96, 0.96]) {
    cylinder(g, brass, x, 1.49, -0.275, 0.014, 1.16)
    cylinder(g, brass, x, 0.929, -0.275, 0.033, 0.038)
    for (const h of [1.57, 1.976]) {
      span(g, brass, [x, h - 0.14, -0.275], [x, h - 0.026, -0.118], 0.009)
      block(g, brass, x, h - 0.023, -0.203, 0.036, 0.015, 0.198, 0.009)
    }
  }
  for (const h of [1.57, 1.976]) {
    block(g, wood, 0, h, -0.204, 2.227, 0.034, 0.236, 0.032)
    block(g, glow, 0, h - 0.021, -0.119, 1.802, 0.008, 0.012, 0.003)
  }
  espressoMachine(detail(g, 'Espresso machine', -0.245, 0.91, -0.012), finishes)
  grinder(detail(g, 'Grinder', 0.251, 0.91, -0.044), enamel)
  bloom(g, -0.986, 0.91, -0.039, 1.19)
  plates(g, -0.707, 0.91, 0.096, 4)
  block(g, wood, 0.749, 0.925, 0.037, 0.558, 0.03, 0.31, 0.031)
  jar(g, 0.612, 0.94, -0.004, mat('#a3b6a3', 'glaze'), 1.42)
  jar(g, 0.813, 0.94, -0.02, mat('#de9f78', 'glaze'), 1.18)
  cup(g, 0.931, 0.94, 0.121, cream(), 0.16, false)
  const shelf = 1.587,
    upper = 1.993
  plates(g, -0.754, shelf, -0.181, 5)
  plates(g, -0.529, shelf, -0.181, 4)
  const pottery = [cream(), clay, enamel]
  for (let i = 0; i < 5; i++) cup(g, -0.211 + 0.144 * i, shelf, -0.172, pottery[i % 3], 0.55, false)
  jar(g, 0.595, shelf, -0.187, '#a0a992', 1.34)
  jar(g, 0.801, shelf, -0.187, '#ad8069', 1.16)
  plant(g, -0.746, upper, -0.154, 1.12)
  cafeBoard(g, upper, finishes.menu)
  citrus(g, 0.426, upper, -0.169)
  for (const x of [0.691, 0.856]) {
    const vase = lathe(g, mat(x > 0.8 ? '#97b8ac' : '#c8896b', 'glaze'), x, upper, -0.181, [
      [0, 0],
      [0.047, 0],
      [0.074, 0.029],
      [0.081, 0.077],
      [0.068, 0.124],
      [0.036, 0.151],
      [0.026, 0.184],
      [0.026, 0.235],
      [0.02, 0.235],
      [0.017, 0.165],
      [0, 0.13],
    ])
    if (x > 0.8) vase.scale.y = 0.71
  }
  return g
}
