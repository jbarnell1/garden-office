import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'

export const originalLinen = (floor) => [
  floor ? 0xc99677 : 0x84a59b,
  floor ? 0xf4c49f : 0xb4cabc,
  0xffe2ac,
  0xfae6da,
  0xf8e4bd,
  0xba7867,
  0xf8e7c3,
]

// Re-dye the existing bench, blanket and cushions in place. The cat,
// reading animation, seat geometry and shadow receiver stay attached.
// Record contiguous colour runs only when the user first changes the linen.
export function upholstery(mesh, floor) {
  const linen = originalLinen(floor)
  const fabrics = {
    linen,
    indigo: [0x405977, 0x7395b5, 0xffcf85, 0xfce3c1, 0xddebf1, 0x2b5079, 0xf9d299],
    rose: [0xa85755, 0xdf9395, 0xffd291, 0x873f52, 0xffddac, 0xab465d, 0xffedcc],
    moss: [0x476752, 0x839f6a, 0xffdda0, 0xe59d62, 0xe7c286, 0x367668, 0xffeacf],
  }
  const fabric = mesh.geometry.getAttribute('color')
  let current = 'linen',
    runs
  function spans() {
    const c = new T.Color()
    const ranges = []
    for (let i = 0, end; i < fabric.count; i = end) {
      c.fromBufferAttribute(fabric, i)
      end = i + 1
      while (
        end < fabric.count &&
        fabric.getX(end) === c.r &&
        fabric.getY(end) === c.g &&
        fabric.getZ(end) === c.b
      )
        end++
      const dye = linen.indexOf(c.getHex())
      if (dye >= 0) ranges.push([i, end, dye])
    }
    return ranges
  }
  return (name = 'linen') => {
    if (name === current || !Object.hasOwn(fabrics, name)) return
    runs ??= spans()
    const dyes = fabrics[name].map((tone) => new T.Color(tone))
    for (const [start, end, index] of runs) {
      const c = dyes[index]
      for (let i = start; i < end; i++) fabric.setXYZ(i, c.r, c.g, c.b)
    }
    fabric.needsUpdate = true
    current = name
  }
}

const radius = 1.32,
  tau = 2 * Math.PI
const palettes = {
  classic: [0xd5aba0, 0xf8dcca],
  sunrise: [0xc46c54, 0xffd597, 0xf4ac51, 0xf7e3bd, 0x874f4d],
  tide: [0x508f96, 0xe5edd2, 0x9ccdc3, 0x336677, 0xf9d89b],
  quilt: [0x856889, 0xffe7cb, 0xd49eab, 0x786489, 0xd87c67],
}

// Each design is cut inside the original ellipse. Millimetre-high layers
// stay below chair shadows and the feet of anyone crossing the rug.
export function meetingRug(kind = 'classic', floor = 0) {
  const { add, cloth, bake } = atelierKit()
  cloth(true)
  const [base, cream, accent, ink, rust] = palettes[kind]
  const flat = (g, tint, y, x = 0, z = 0) => add(g, tint, x, y, z, -Math.PI / 2)
  const ring = (inner, outer, tint, y = 0.005, start = 0, len = tau, n = 72) =>
    flat(new T.RingGeometry(inner, outer, n, 1, start, len), tint, y)
  const disk = (size, tint, y, x, z) => flat(new T.CircleGeometry(size, 56), tint, y, x, z)
  add(
    new T.CylinderGeometry(radius, radius, 0.008, 72),
    kind === 'classic' && floor ? 0x81aba2 : base,
    0,
    0,
    0,
  )
  if (kind === 'classic') {
    for (let i = 0; i < 4; i++) ring(1.17 + i * 0.032, 1.18 + i * 0.032, cream)
  } else {
    ring(1.205, 1.254, cream)
    ring(1.269, 1.288, cream)
    if (kind === 'sunrise') {
      // Ochre rays radiating into a scalloped border.
      disk(0.755, accent, 0.005)
      ring(0.755, 0.79, rust)
      for (let i = 0; i < 24; i++) {
        const a = (i * tau) / 24
        ring(0.814, i % 2 ? 1.051 : 1.139, i % 2 ? accent : cream, 0.005, a, 0.129, 5)
        const stitch = a + tau / 24 - 0.062
        disk(0.037, ink, 0.005, 1.123 * Math.cos(stitch), 1.123 * Math.sin(stitch))
      }
    } else if (kind === 'tide') {
      // Undulating bands stitched as a single indexed strip per colour.
      function wave(r, width, tint, offset) {
        const vertices = [],
          faces = []
        for (let i = 0; i <= 128; i++) {
          const a = (i * tau) / 128
          const edge = r + 0.064 * Math.sin(5 * a + offset)
          for (const d of [edge, edge + width]) vertices.push(d * Math.cos(a), d * Math.sin(a), 0)
          const k = i * 2
          if (i) faces.push(k - 2, k - 1, k, k, k - 1, k + 1)
        }
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
        g.setIndex(faces)
        g.computeVertexNormals()
        flat(g, tint, 0.005)
      }
      wave(0.507, 0.159, ink, 0.6)
      wave(0.733, 0.065, cream, 0.96)
      wave(0.864, 0.142, accent, 1.1)
      wave(1.054, 0.033, rust, 1.35)
    } else {
      for (let i = 0; i < 16; i++) {
        const a = (i * tau) / 16
        const diamond = new T.Shape([
          new T.Vector2(0.57, 0),
          new T.Vector2(0.88, 0.161),
          new T.Vector2(1.168, 0),
          new T.Vector2(0.88, -0.161),
        ])
        flat(new T.ShapeGeometry(diamond).rotateZ(a), i % 2 ? cream : accent, 0.005)
        flat(
          new T.PlaneGeometry(0.121, 0.121)
            .rotateZ(Math.PI / 4)
            .translate(0.88, 0, 0)
            .rotateZ(a),
          i % 2 ? rust : ink,
          0.006,
        )
      }
    }
  }
  const rug = bake()
  rug.scale.x = 1.17
  rug.castShadow = false
  return rug
}
