import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'
import { atelierKit } from './atelier-kit.js'
import { detailGeometry, finish } from './architecture.js'

const porcelain = 0xffedd0,
  copper = 0xb97443,
  teal = 0x367776,
  dark = 0x34414c
const tau = 2 * Math.PI

// Draw tiny mechanical parts and wheel-thrown profiles with a modest number
// of segments. A whole arrangement bakes down to one opaque draw.
function miniature() {
  const { add, bake } = atelierKit()
  const block = (w, h, d, color, ...position) => add(new T.BoxGeometry(w, h, d), color, ...position)
  const round = (w, h, d, r, color, ...position) =>
    add(new RoundedBoxGeometry(w, h, d, 1, r), color, ...position)
  const rod = (r, h, color, ...position) => add(new T.CylinderGeometry(r, r, h, 10), color, ...position)
  const lathe = (profile, segments = 18) =>
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      segments,
    )
  const leaf = (color, x, y, z, angle, size, tilt) => {
    const face = new T.Shape()
    face.moveTo(0, 0)
    face.quadraticCurveTo(-0.38, 0.38, 0, 1)
    face.quadraticCurveTo(0.38, 0.38, 0, 0)
    const blade = new T.ShapeGeometry(face, 5)
    const p = blade.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.13 * Math.sin(Math.PI * p.getY(i)))
    blade.computeVertexNormals()
    blade.scale(size, size, size).rotateX(tilt).rotateY(angle)
    const reverse = blade.clone()
    reverse.index.array.reverse()
    reverse.computeVertexNormals()
    add(blade, color, x, y, z)
    add(reverse, color, x, y, z)
  }
  const roof = (x, y, z, w, h, d, wall, tile) => {
    add(detailGeometry('gable').scale(w, h, d), wall, x, y + h / 2, z)
    const pitch = Math.atan2(h, w / 2)
    for (const sign of [-1, 1])
      block(
        Math.hypot(h, w / 2) + 0.022,
        0.018,
        d + 0.037,
        tile,
        x + sign * (w / 4 + 0.005),
        y + h / 2 + 0.011,
        z,
        0,
        0,
        -sign * pitch,
      )
    rod(0.012, d + 0.041, tile, x, y + h + 0.016, z, Math.PI / 2)
  }
  return { add, bake, block, round, rod, lathe, leaf, roof }
}

// A maple picture stand with a brass lip and an ivory mat. The frame
// follows the photo's aspect ratio within the cabinet's allotted space.
// This mesh and texture belong to one room and never enter the prop cache.
export function pictureStand(image) {
  const { block, round, rod, bake } = miniature()
  const ratio = image.width / image.height
  const h = Math.min(0.291, 0.425 / ratio)
  const w = h * ratio
  const width = Math.max(0.229, w + 0.065)
  const height = Math.max(0.196, h + 0.065)
  const walnut = 0x985f42
  const maple = 0xe2aa78
  const brass = 0xd59a56
  const tilt = -0.19
  const center = 0.018 + (height * Math.cos(tilt)) / 2
  const forward = (z) => [0, center - z * Math.sin(tilt), z * Math.cos(tilt)]
  round(width * 0.79, 0.027, 0.177, 0.008, walnut, 0, 0.0135, -0.016)
  round(width * 0.76, 0.009, 0.161, 0.003, maple, 0, 0.029, -0.016)
  round(width, height, 0.031, 0.009, walnut, ...forward(0), tilt)
  round(width - 0.005, height - 0.005, 0.012, 0.005, maple, ...forward(0.013), tilt)
  block(width - 0.023, height - 0.023, 0.004, brass, ...forward(0.019), tilt)
  block(width - 0.029, height - 0.029, 0.003, porcelain, ...forward(0.021), tilt)
  for (const s of [-1, 1]) {
    const x = width * 0.283 * s
    round(0.021, 0.025, 0.015, 0.004, brass, x, 0.04, 0.058)
    rod(0.003, 0.003, dark, x, 0.041, 0.067, Math.PI / 2)
  }
  const frame = bake()
  const map = new T.CanvasTexture(image)
  map.colorSpace = T.SRGBColorSpace
  const print = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, roughness: 0.87 }))
  print.position.set(...forward(0.023))
  print.rotation.x = tilt
  print.receiveShadow = true
  frame.add(print)
  frame.rotation.y = 0.1
  return frame
}

export function galleryObject(kind = 'books', region = 'cascadia') {
  const { add, bake, block, round, rod, lathe, leaf, roof } = miniature()
  const { swatches, trim, post, shade } = finish(region)
  let dome
  if (kind === 'books') {
    const stack = [swatches[3], 0x96acae, swatches[1]]
    for (const [i, color] of stack.entries()) {
      const w = 0.386 - 0.031 * i,
        y = 0.024 + i * 0.049
      block(w, 0.047, 0.22, color, 0, y, 0)
      block(w - 0.017, 0.032, 0.002, porcelain, 0, y, 0.111)
      block(0.017, 0.046, 0.008, 0xb36551, w * 0.28, y, 0.115)
    }
  } else if (kind === 'vinyl') {
    // Keep the existing postcard choice, but leave only one playable
    // turntable in the room. A fruit crate holds favourite singles.
    round(0.342, 0.028, 0.238, 0.007, copper, 0, 0.014, 0)
    for (const s of [-1, 1]) {
      block(0.018, 0.181, 0.234, 0x906044, s * 0.16, 0.105, 0)
      for (const [i, tint] of [0xdc975e, 0xeaa568, 0xe7ad74].entries()) {
        const y = 0.048 + i * 0.058
        block(0.337, 0.051, 0.014, tint, 0, y, s * 0.114)
        if (s > 0) for (const x of [-0.149, 0.149]) rod(0.005, 0.004, dark, x, y, 0.122, Math.PI / 2)
      }
    }
    block(0.102, 0.024, 0.005, copper, 0, 0.164, 0.122)
    block(0.091, 0.014, 0.005, dark, 0, 0.164, 0.124)
    const jackets = [0xe37958, 0xf7c46f, porcelain, 0x79bca1, 0xb26b71, 0xf09261, 0x577d90]
    for (const [i, tint] of jackets.entries()) {
      const angle = 0.044 * Math.sin(i * 4)
      block(0.277, 0.277, 0.019, tint, 0, 0.17 + i * 0.005, 0.078 - i * 0.026, 0, 0, angle)
    }
    add(new T.CircleGeometry(0.071, 28), porcelain, 0, 0.212, 0.089)
    for (const i of [-1, 0, 1])
      add(new T.CircleGeometry(0.025, 16), i ? teal : dark, 0.045 * i, 0.214, 0.093 + i * 0.002)
  } else if (kind === 'terrarium') {
    add(
      lathe(
        [
          [0, 0],
          [0.147, 0],
          [0.152, 0.026],
          [0.151, 0.038],
          [0.122, 0.047],
          [0, 0.047],
        ],
        24,
      ),
      copper,
      0,
      0,
      0,
    )
    add(new T.IcosahedronGeometry(0.117, 1).scale(1, 0.346, 1), 0x69815c, 0, 0.042, 0)
    for (const [i, x] of [-0.044, 0.038].entries()) {
      const y = i ? 0.137 : 0.192
      rod(0.015, y - 0.06, porcelain, x, (y + 0.06) / 2, 0.017)
      add(
        lathe(
          [
            [0, -0.006],
            [0.051, -0.005],
            [0.048, 0.015],
            [0.029, 0.037],
            [0.018, 0.044],
            [0, 0.045],
          ],
          14,
        ),
        i ? 0xeeb454 : 0xd0593c,
        x,
        y,
        0.017,
      )
      for (let j = 0; j < 5; j++)
        add(
          new T.IcosahedronGeometry(0.007, 0),
          porcelain,
          x + 0.038 * Math.cos((j * tau) / 5),
          y + 0.028,
          0.017 + 0.038 * Math.sin((j * tau) / 5),
        )
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      leaf(
        i % 2 ? 0x4c9768 : 0x96b360,
        0.054 * Math.sin(a),
        0.063,
        0.054 * Math.cos(a),
        a,
        0.089 - 0.026 * Math.cos(a),
        0.51,
      )
    }
    rod(0.021, 0.022, copper, 0, 0.318, 0)
    add(new T.TorusGeometry(0.024, 0.006, 6, 16), copper, 0, 0.349, 0)
    // A curved highlight follows the bell's shoulder even in diffuse light.
    const bell = [
      [0.133, 0.041],
      [0.132, 0.192],
      [0.128, 0.226],
      [0.109, 0.26],
      [0.079, 0.292],
      [0.042, 0.31],
      [0, 0.315],
    ]
    const glint = new T.CatmullRomCurve3(
      bell.slice(1, 5).map(([r, y]) => new T.Vector3(-r * 0.71, y, r * 0.711)),
    )
    add(new T.TubeGeometry(glint, 12, 0.003, 5, false), 0xeafff7, 0, 0, 0)
    add(new T.IcosahedronGeometry(0.004, 0), 0xeafff7, -0.094, 0.176, 0.095)
    add(new T.TorusGeometry(0.131, 0.004, 6, 32), 0xe7b66d, 0, 0.047, 0, Math.PI / 2)
    dome = new T.Mesh(
      lathe(bell, 32),
      new T.MeshPhongMaterial({
        color: 0xcbffff,
        transparent: true,
        opacity: 0.19,
        depthWrite: false,
        shininess: 46,
        specular: 0xedffff,
      }),
    )
  } else if (kind === 'model') {
    round(0.461, 0.038, 0.279, 0.011, copper, 0, 0.02, 0)
    block(0.445, 0.009, 0.259, 0xb1b678, 0, 0.043, 0)
    block(0.265, 0.177, 0.188, post, -0.049, 0.135, 0)
    roof(-0.049, 0.223, 0, 0.265, 0.103, 0.188, post, shade)
    block(0.059, 0.123, 0.015, trim, -0.124, 0.107, 0.097)
    block(0.099, 0.084, 0.015, 0x51808a, -0.015, 0.149, 0.097)
    block(0.009, 0.084, 0.017, porcelain, -0.015, 0.149, 0.098)
    add(new T.CircleGeometry(0.024, 16), trim, -0.049, 0.252, 0.095)
    block(0.042, 0.181, 0.046, copper, 0.028, 0.264, -0.031)
    block(0.055, 0.014, 0.056, 0xd88262, 0.028, 0.356, -0.031)
    block(0.107, 0.009, 0.025, porcelain, -0.015, 0.107, 0.103)
    rod(0.005, 0.009, porcelain, -0.104, 0.104, 0.107, Math.PI / 2)
    rod(0.01, 0.167, copper, 0.152, 0.123, -0.019)
    for (let i = 0; i < 3; i++)
      add(
        new T.ConeGeometry(0.062 - i * 0.012, 0.119, 9),
        i % 2 ? 0x51835e : 0x365848,
        0.152,
        0.162 + i * 0.047,
        -0.019,
      )
  }
  const root = bake()
  if (dome) root.add(dome)
  return root
}

// Use the front bed as a miniature garden. Leaves remain rooted in the
// planter, with new accents occupying the same height as seasonal blooms.
export function planterObject(kind) {
  if (!kind || kind === 'seasonal') return
  const { add, bake, block, rod, lathe, roof, leaf } = miniature()
  let candles
  if (kind === 'herbs') {
    for (const [i, center] of [-0.56, 0, 0.56].entries()) {
      const palette = [
        [0x557c4b, 0x84aa54],
        [0x415e5a, 0x8da985],
        [0x57723a, 0x8ba653],
      ][i]
      for (let j = 0; j < 8; j++) {
        const a = j * 2.4
        const x = center + 0.165 * Math.cos(a),
          z = -0.04 + 0.087 * Math.sin(a)
        const h = 0.369 + 0.048 * Math.cos(5.84 * j + i * 3)
        rod(0.008, h, palette[0], x, h / 2, z)
        for (let k = 0; k < 5; k++)
          leaf(palette[k % 2], x, h - 0.102 + k * 0.024, z, a + k * 2.4, 0.118 - k * 0.009, 0.846)
        if (i === 1)
          for (let k = 0; k < 4; k++)
            add(
              new T.IcosahedronGeometry(0.027 - k * 0.003, 0),
              k % 2 ? 0x9781ba : 0xb39ac9,
              x,
              h + 0.044 + 0.028 * k,
              z,
            )
        else if (j % 2)
          for (let k = 0; k < 5; k++)
            add(
              new T.IcosahedronGeometry(0.013, 0),
              i ? 0xffb85b : porcelain,
              x + 0.014 * Math.sin((k * tau) / 5),
              h + 0.054,
              z + 0.014 * Math.cos((k * tau) / 5),
            )
      }
      rod(0.012, 0.36, copper, center, 0.18, 0.173)
      block(0.214, 0.125, 0.022, porcelain, center, 0.348, 0.179)
      for (let j = 0; j < 3; j++)
        add(
          new T.CircleGeometry(0.032, 12).scale(0.48, 1, 1),
          i === 1 ? 0x9b78b5 : palette[0],
          center + (j - 1) * 0.026,
          0.348 + (j === 1 ? 0.018 : -0.012),
          0.191,
          0,
          0,
          1 - j,
        )
    }
  } else if (kind === 'birdhouses') {
    for (const [i, x] of [-0.61, -0.052, 0.56].entries()) {
      const y = [0.282, 0.197, 0.244][i]
      const z = i === 1 ? 0.081 : -0.046
      const wall = [0xffcd74, 0xfbefe0, 0x9dc5c9][i]
      const tile = [teal, 0xc75337, 0x375475][i]
      rod(0.024, y, copper, x, y / 2, z)
      block(0.23, 0.208, 0.196, wall, x, y + 0.104, z)
      block(0.271, 0.025, 0.237, tile, x, y, z)
      roof(x, y + 0.208, z, 0.23, 0.104, 0.19, wall, tile)
      add(new T.CircleGeometry(0.046, 18), dark, x, y + 0.142, z + 0.101)
      rod(0.012, 0.062, copper, x, y + 0.063, z + 0.124, Math.PI / 2)
    }
  } else if (kind === 'lanterns') {
    candles = atelierKit()
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.365,
        y = i % 2 ? 0.343 : 0.267,
        z = (i % 2 ? -1 : 1) * 0.082
      const rib = i % 2 ? teal : 0xa6563a
      rod(0.014, y, copper, x, y / 2, z)
      rod(0.102, 0.034, rib, x, y, z)
      rod(0.085, 0.009, copper, x, y + 0.027, z)
      rod(0.082, 0.009, copper, x, y + 0.141, z)
      candles.add(new T.CylinderGeometry(0.072, 0.079, 0.145, 14), 0xffefa7, x, y + 0.084, z)
      for (const s of [-1, 1]) rod(0.008, 0.155, rib, x + s * 0.079, y + 0.082, z)
      add(
        lathe(
          [
            [0.113, 0],
            [0.101, 0.016],
            [0.044, 0.059],
            [0, 0.068],
          ],
          16,
        ),
        rib,
        x,
        y + 0.151,
        z,
      )
      add(new T.TorusGeometry(0.028, 0.006, 6, 12), copper, x, y + 0.241, z)
    }
  }
  const root = bake()
  if (candles) {
    const lamp = candles.bake()
    lamp.name = 'Planter lights'
    lamp.castShadow = lamp.receiveShadow = false
    lamp.material.emissive.set(0xffaa4c)
    lamp.material.emissiveIntensity = 0
    root.add(lamp)
  }
  return root
}
