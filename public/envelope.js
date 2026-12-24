import { fanlight, transom, border } from './regional-joinery.js'
import { gardenBays } from './garden-bays.js'
import { buildPromenade, layStudioEdge } from './promenade.js'
import { windowBoxes } from './veranda.js'
import { footprint } from './footprint.js'
import { riser } from './levels.js'
import * as THREE from './three.js'
import {
  detailGeometry,
  arcade,
  barrelTiles,
  brackets,
  pediment,
  archLight,
  cornerPots,
  galleryEdge,
} from './architecture.js'

// The floor and both window walls are fixed, even as the room changes
// occupants. Use the atelier's material batches and return the local frames
// for built-in shelves, art and light fittings.
export function buildEnvelope(plan, palette, kit) {
  const { width, depth, study, loft } = plan
  const { finishSet, cedar, coastal, patio, oak, blonde, bronze, brass, cream } = palette
  const { block, place, turned, stone, ash, clay, metal, glass } = kit
  const X = width / 2,
    Z = depth / 2
  const galleryEnd = galleryEdge(width, study)
  const gallery = (galleryEnd - 1.18) / 2,
    half = (galleryEnd + 1.18) / 2

  function layFloor() {
    // The rows stop where the first part of the step begins. The curved
    // edge finishes them. Keep the rear wall on its original datum.
    const steps = plan.frontage && footprint(plan, plan.region).steps
    const end = steps && Math.min(...steps.map(([, z]) => z)) - 0.02
    const cut = steps ? plan.depth / 2 - end : 0
    const depth = plan.depth - cut, Z = depth / 2
    const block = (mat,tint,x,y,z,...args) => kit.block(mat,tint,x,y,z-cut/2,...args)
    const place = (geo,mat,tint,x,y,z) => kit.place(geo,mat,tint,x,y,z-cut/2)
    // Cutaway slab. Thin, recessed joints and a shadow line along the edge.
    block(stone, finishSet.shade, 0, -0.212, 0, width - 0.12, 0.062, depth - 0.12)
    block(ash, finishSet.trim, 0, -0.176, 0, width - 0.054, 0.02, depth - 0.054)
    block(stone, cedar ? 0xf2ddca : finishSet.post, 0, -0.097, 0, width, 0.14, depth)
    block(stone, patio ? 0xc89476 : 0xbea383, 0, -0.015, 0, width, 0.023, depth)
    const planks = !patio
    const columns = Math.round(width / (coastal ? 2.2 : cedar ? 2.6 : 0.65)),
      rows = Math.round(depth / (coastal ? 0.245 : cedar ? 0.34 : 0.65))
    const a = width / columns,
      b = depth / rows
    const shades = loft ? finishSet.loft : finishSet.floor
    const joint = patio ? 0.009 : 0.005
    for (let j = 0; j < rows; j++) {
      const shift = planks ? (j % 3) / 3 : 0
      for (let i = 0; i < columns + shift; i++) {
        const lo = Math.max(0, i - shift),
          hi = Math.min(columns, i + 1 - shift)
        block(
          planks ? ash : stone,
          shades[(i * 3 + j * 2 + Math.floor((i * j) / 3)) % shades.length],
          -X + ((lo + hi) * a) / 2,
          0,
          -Z + (j + 0.5) * b,
          a * (hi - lo) - joint,
          0,
          b - joint,
        )
      }
    }

    if (steps)
      layStudioEdge(plan, plan.region, kit, { from: end, row: b, column: a, tones: shades, joint })

    // Maple and navy stringing meet a little brass compass rose at the
    // open corner. Keep this in the floor so it never catches a shoe.
    if (coastal) {
      const pin = finishSet.trim
      for (const inset of [0.104, 0.191]) {
        const end = inset === 0.104 ? 0.031 : 0.016
        if (!steps) block(ash, pin, -inset / 2, 0.002, Z - inset, width - inset, 0, end)
        block(ash, pin, X - inset, 0.002, -inset / 2, end, 0, depth - inset)
      }
      const x = X - 0.573,
        z = Z - 0.573
      place(new THREE.RingGeometry(0.229, 0.242, 48).rotateX(-Math.PI / 2), clay, pin, x, 0.002, z)
      place(new THREE.RingGeometry(0.202, 0.214, 48).rotateX(-Math.PI / 2), clay, brass, x, 0.002, z)
      for (let i = 0; i < 8; i++) {
        const length = i % 2 ? 0.177 : 0.317
        for (const sign of [-1, 1]) {
          const triangle = new THREE.Shape()
          triangle.moveTo(0, 0)
          triangle.lineTo(0, length)
          triangle.lineTo(sign * 0.022, 0.057)
          triangle.closePath()
          const part = new THREE.ShapeGeometry(triangle).rotateZ((i * Math.PI) / 4).rotateX(-Math.PI / 2)
          place(part, clay, sign < 0 ? pin : brass, x, 0.003, z)
        }
      }
    }

    // The open edges show cross sections of the deck and the sill beneath.
    // Decorative clay inlays follow that border, flush with the walking plane.
    if (!plan.headquarters && ['kyoto', 'venice'].includes(plan.region))
      border({ ...kit, block }, X, Z, plan.region === 'kyoto', !steps)
    else if (patio) {
      for (const front of steps ? [false] : [true, false]) {
        const span = front ? width - 0.35 : depth - 0.52
        const count = Math.round(span / 0.238)
        const tile = span / count
        for (let i = 0; i < count; i++) {
          const p = (i + 0.5 - count / 2) * tile
          const x = front ? p : X - 0.17
          const z = front ? Z - 0.17 : p - 0.089
          block(clay, 0xffeecb, x, 0.001, z, tile - 0.006, 0, tile - 0.006)
          block(
            clay,
            i % 2 ? finishSet.trim : 0xc76842,
            x,
            0.0025,
            z,
            tile * 0.51,
            0,
            tile * 0.51,
            Math.PI / 4,
          )
          block(clay, 0xffe3a7, x, 0.0035, z, tile * 0.223, 0, tile * 0.223, Math.PI / 4)
        }
      }
    }
  }

  function potGlazes() {
    // Keep each planter registered to the foliage and the soft contact
    // shadow. The local glazes change with the room, never with the season.
    for (const [x, z, size, y] of cornerPots(width, depth, plan.frontage)) {
      const r = 0.285 * size,
        h = 0.45 * size
      const body = cedar ? 0x9ca995 : coastal ? 0x628ca6 : 0xd98160
      const band = cedar ? 0xe1c8a3 : coastal ? cream : 0x478b91
      const ring = (tone, profile) =>
        turned(
          clay,
          tone,
          x,
          y,
          z,
          profile.map(([a, b]) => [a * r, b * h]),
          24,
        )
      ring(body, [
        [0, 0],
        [0.65, 0],
        [0.73, 0.08],
        [0.91, 0.56],
        [0.94, 0.87],
        [1, 0.89],
        [1, 0.98],
        [0.96, 1],
        [0.85, 1],
        [0.85, 0.9],
        [0, 0.9],
      ])
      ring(band, [
        [0.918, 0.58],
        [0.945, 0.748],
      ])
      ring(cream, [
        [0.949, 0.793],
        [0.953, 0.835],
      ])
      if (patio)
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6
          const lozenge = new THREE.PlaneGeometry(h * 0.086, h * 0.086).rotateZ(Math.PI / 4).rotateY(a)
          place(lozenge, clay, cream, x + Math.sin(a) * r * 0.949, y + h * 0.668, z + Math.cos(a) * r * 0.949)
        }
      place(new THREE.CylinderGeometry(0.855 * r, 0.85 * r, 0.012, 22), clay, 0x68513f, x, y + h * 0.945, z)
    }
  }

  // Bake the common exterior profiles into the existing ceramic draw.
  // Left-wall bays face +X, with their local horizontal axis reversed.
  const stamps = new Map()
  function detail(back) {
    return (kind, tint, u, y, inset, w, h, d, pitch = 0, turn = 0, roll = 0) => {
      if (!stamps.has(kind)) stamps.set(kind, detailGeometry(kind))
      const piece = stamps.get(kind).clone().scale(w, h, d)
      if (pitch) piece.rotateX(pitch)
      if (turn) piece.rotateY(turn)
      if (roll) piece.rotateZ(back ? roll : -roll)
      if (!back) piece.rotateY(Math.PI / 2)
      const tone = kind === 'leaf' ? [tint, 0xc17a4c, 0x64847b, 0xdfedf0] : tint
      place(
        piece,
        kind === 'lamp' ? (kit.paper ?? clay) : clay,
        tone,
        -X + (back ? u : inset),
        y,
        -Z + (back ? inset : u),
      )
    }
  }

  // Both facades share a kit. Distances along the wall start at the far corner.
  function facade(back) {
    const span = back ? width : depth - (plan.frontage?.wallCut ?? 0)
    const box = (mat, color, u, y, inset, length, height, thickness, turn = 0) =>
      back
        ? block(mat, color, -X + u, y, -Z + inset, length, height, thickness, turn)
        : block(mat, color, -X + inset, y, -Z + u, thickness, height, length, -turn)
    const start = back ? 0.1 : 2.22
    const end = span - 0.1
    const center = span / 2
    const openings = back
      ? [
          [start, center - 1.18],
          [center + galleryEnd, end],
        ]
      : [[start, end]]
    const terrace = plan.headquarters && plan.floor === 3 && back
    if (terrace) openings.pop()
    const extension = back ? 0 : 0.26
    const lengthToCover = terrace ? center + galleryEnd : span
    const mid = (lengthToCover + extension) / 2
    const part = detail(back)
    const { post, trim, highlight, wall, rail } = finishSet
    const casing = cedar ? ash : stone
    const beam = lengthToCover - extension
    box(casing, cedar ? post : wall, mid, 3.095, 0.13, beam, 0.21, 0.26)
    box(casing, highlight, mid, 3.04, 0.259, beam, 0.095, 0.022)
    box(casing, cedar ? oak : post, mid, 2.966, 0.136, beam, 0.05, 0.194)
    box(metal, rail, center, 0.05, 0.067, span, 0.1, 0.119)
    box(casing, post, center, 0.086, 0.148, span, 0.118, 0.045)
    box(casing, cedar ? blonde : trim, center, 0.15, 0.105, span, 0.016, 0.18)
    // Carry the rear cap all the way over the return at the outside corner.
    function cap(mat, tint, y, inset, extra, height, thickness) {
      const start = back ? inset - thickness / 2 : inset + thickness / 2
      const stop = lengthToCover + extra / 2
      box(mat, tint, (start + stop) / 2, y, inset, stop - start, height, thickness)
    }
    if (cedar) {
      // Deep rain eaves, exposed rafter tails and a folded metal drip edge.
      cap(ash, oak, 3.17, -0.086, 0.07, 0.078, 0.76)
      cap(metal, trim, 3.229, -0.093, 0.119, 0.063, 0.81)
      const tails = Math.round(beam / 0.69)
      for (let i = 0; i < tails; i++) {
        const u = extension + ((i + 0.5) * beam) / tails
        box(ash, highlight, u, 3.061, -0.034, 0.092, 0.147, 0.791)
        box(metal, trim, u, 3.264, -0.093, 0.017, 0.024, 0.793)
      }
    } else if (coastal) {
      cap(ash, post, 3.124, 0.111, 0.058, 0.124, 0.396)
      cap(ash, trim, 3.204, 0.111, 0.092, 0.052, 0.472)
      if (back && plan.region === 'cape') {
        const x = X + gallery,
          w = 2 * half + 0.25
        for (let j = -10; j <= 10; j++) {
          const h =
            0.13 + 0.31 * (1 + Math.cos((j * Math.PI) / 10)) + 0.073 * Math.cos((j * 3 * Math.PI) / 10)
          box(stone, post, x + (j * w) / 21, 3.225 + h / 2, 0.093, w / 21 + 0.002, h, 0.243)
        }
        part('pane', trim, x, 3.594, 0.227, 0.277, 0.277, 0.032)
        part('rim', highlight, x, 3.594, 0.251, 0.293, 0.293, 0.036)
      } else if (back) pediment(part, X + gallery, 3.235, 0.23, 2 * half + 0.25, 0.765, 0.355)
    } else {
      cap(stone, highlight, 3.142, 0.074, 0.051, 0.116, 0.466)
      const start = back ? -0.227 : 0.329
      barrelTiles(part, (start + span + 0.06) / 2, 3.262, 0.057, span - start + 0.06, 0.586, 0.142)
    }

    for (const [lo, hi] of openings) {
      const length = hi - lo
      const middle = (hi + lo) / 2
      const bays = Math.round(length / 2.0)
      const panes = bays * 2
      const bay = length / bays
      const sash = cedar ? rail : coastal ? highlight : bronze
      box(glass, 0xc2e7e4, middle, 1.55, 0.065, length, 2.78, 0.006)
      const bars = patio ? [0.177] : coastal ? [0.177, 1.06, 2.4, 2.91] : [0.177, 2.4, 2.91]
      for (const h of bars) box(metal, sash, middle, h, 0.075, length, coastal ? 0.048 : 0.036, 0.077)
      if (coastal) {
        box(ash, post, middle, 0.178, 0.164, length, 0.067, 0.212)
        box(ash, trim, middle, 1.083, 0.113, length, 0.02, 0.078)
      }
      for (let i = 0; i <= panes; i++) {
        const u = lo + (length * i) / panes
        if (i % 2) {
          if (!plan.headquarters && plan.region === 'kyoto') {
            // Ranma lattice across the transom, clear of the sight line.
            transom(part, u, 2.646, 0.135, bay, 0.468, post)
            for (let j = 0; j < 3; j++) box(ash, rail, u, 0.245 + j * 0.128, 0.12, bay, 0.042, 0.061)
          }
          if (!plan.headquarters && plan.region === 'venice') {
            part('rim', brass, u, 2.432, 0.248, bay * 0.178, bay * 0.178, 0.055)
            part('pane', 0x589794, u, 2.432, 0.224, bay * 0.162, bay * 0.162, 0.024)
            for (const s of [-1, 1])
              part('arch', trim, u + s * bay * 0.237, 2.133, 0.229, bay * 0.49, 0.601, 0.066)
          }
          if (!plan.headquarters && plan.region === 'cape') {
            fanlight(part, u, 2.43, 0.14, bay, 0.445, trim)
            box(ash, trim, u, 1.018, 0.143, bay, 0.105, 0.164)
            for (const s of [-1, 1]) {
              const x = u + s * bay * 0.433
              box(ash, trim, x, 1.752, 0.135, bay * 0.117, 1.404, 0.053)
              for (let j = 0; j < 11; j++)
                box(ash, 0x608e77, x, 1.159 + j * 0.119, 0.17, bay * 0.105, 0.059, 0.034)
            }
          }
          if (plan.headquarters) {
            const h = 0.77
            part('arch', trim, u, 2.56, 0.198, bay, h, 0.107)
            part('arch', brass, u, 2.55, 0.256, bay - 0.07, h - 0.04, 0.026)
            for (const k of [-1, 1]) {
              box(metal, brass, u + k * bay * 0.25, 2.508, 0.134, 0.032, 0.74, 0.036)
              box(ash, trim, u + k * bay * 0.25, 1.16, 0.124, 0.032, 1.97, 0.038)
            }
            box(metal, trim, u, 2.14, 0.161, bay, 0.061, 0.068)
            part('rim', brass, u, 2.51, 0.184, 0.47, 0.47, 0.057)
            part('pane', trim, u, 2.51, 0.187, 0.29, 0.29, 0.034)
            part('pane', brass, u, 2.51, 0.214, 0.135, 0.135, 0.043)
            for (let k = 0; k < 5; k++) {
              const a = k * Math.PI * 0.4
              part(
                'leaf',
                highlight,
                u + Math.sin(a) * 0.107,
                2.51 + Math.cos(a) * 0.107,
                0.214,
                0.042,
                0.053,
                0.012,
                0,
                0,
                -a,
              )
            }
            continue
          }
          if (cedar && plan.region !== 'kyoto') brackets(part, u, 2.943, 0.162, bay, post)
          if (coastal && plan.region !== 'cape') {
            for (const side of [-1, 1])
              box(ash, highlight, u + (side * bay) / 4, 2.65, 0.09, 0.032, 0.48, 0.042)
          }
          if (patio) arcade(part, u, archLight.spring, 0.119, bay, archLight.height, 0.255, plan.region)
          else box(metal, sash, u, 1.54, 0.071, coastal ? 0.047 : 0.034, 2.76, 0.065)
          continue
        }
        const atEnd = i === panes || i === 0
        const size = patio ? 0.225 : atEnd ? 0.178 : 0.127
        const depth = patio ? 0.251 : 0.216
        box(casing, post, u, 1.49, 0.115, size, 2.98, depth)
        box(metal, cedar ? rail : trim, u, 0.063, 0.115, size + 0.008, 0.126, depth + 0.009)
        if (plan.headquarters) {
          for (const y of [0.25, 2.15, 2.91]) {
            box(ash, trim, u, y, 0.133, size + 0.055, 0.115, 0.283)
            box(metal, brass, u, y + 0.048, 0.136, size + 0.065, 0.021, 0.299)
          }
        } else if (patio) {
          box(stone, highlight, u, 2.079, 0.118, size + 0.059, 0.098, 0.302)
          box(clay, trim, u, 0.237, 0.116, size + 0.024, 0.183, 0.274)
          for (const h of [0.151, 0.328]) box(clay, 0xe5b161, u, h, 0.116, size + 0.028, 0.023, 0.279)
          box(stone, highlight, u, 0.379, 0.116, size + 0.035, 0.071, 0.29)
        } else {
          box(casing, highlight, u, 3.035, 0.268, size + 0.016, 0.23, 0.044)
        }
      }
    }

    if (plan.headquarters) {
      // A planted parapet wraps the conservatory, with a higher stargazing
      // lantern above the observatory windows.
      const peak = plan.floor === 3 ? 0.35 : 0.56
      const count = Math.ceil(beam / 2.35)
      for (let j = 0; j < count; j++) {
        const u = extension + (beam * (j + 0.5)) / count
        const w = beam / count
        part('arch', trim, u, 3.24 + peak / 2, 0.052, w, peak, 0.082)
        for (const side of [-1, 1]) {
          const x = u + (side * w) / 2
          part('crown', brass, x, 3.31, 0.052, 0.061, 0.107, 0.061)
          for (let i = 0; i < 10; i++) {
            const v = x - (side * w * (i + 0.5)) / 20
            const y = 3.315 + Math.sin(i * 9 + j) * 0.035
            part('leaf', i % 3 ? 0x789b60 : 0x9fb777, v, y, 0.17, 0.114, 0.071, 0.113, 0, i * 3, 0.4)
            if ((i + j) % 3 === 0)
              part('crown', i % 2 ? 0xf8ad89 : 0xffdb9b, v, y + 0.069, 0.205, 0.06, 0.054, 0.059)
          }
        }
        const nodes = plan.floor === 3 ? 7 : 3
        for (let i = 1; i <= nodes; i++) {
          const a = (Math.PI * i) / (nodes + 1)
          const h = Math.sin(a) * peak
          box(metal, brass, u + (Math.cos(a) * w) / 2, 3.24 + h / 2, 0.052, 0.022, h, 0.032)
        }
      }
    } else if (cedar) {
      // Sun screens at the two exposed corners. Leave central glazing clear.
      const fins = back ? 7 : 8
      const pitch = 0.155
      for (let i = 0; i < fins; i++)
        box(ash, i % 2 ? oak : blonde, end - 0.19 - i * pitch, 1.55, 0.261, 0.043, 2.78, 0.16, 0.22)
      for (const height of [0.27, 1.24, 2.8])
        box(ash, post, end - 0.12 - (fins * pitch) / 2, height, 0.166, fins * pitch, 0.04, 0.048)
    } else if (coastal) {
      // Folding shutters kept at the outer piers, clear of the coffee bar.
      const u = end - 0.37
      box(ash, trim, u, 1.53, 0.185, 0.554, 2.836, 0.073)
      for (let i = 0; i < 27; i++)
        box(
          ash,
          plan.region === 'cape' ? 0x5f8e7e : 0x7295ae,
          u,
          0.241 + i * 0.099,
          0.233,
          0.416,
          0.071,
          0.037,
        )
      for (const y of [0.189, 1.532, 2.88]) box(ash, trim, u, y, 0.249, 0.543, 0.083, 0.032)
    }
    return box
  }
  layFloor()
  potGlazes()
  if (plan.frontage) {
    buildPromenade(plan, plan.region, kit)
    const { x } = plan.frontage.lounge
    windowBoxes(
      [-1.05, 0.68].map((u) => ({ x: x + u, z: Z + plan.frontage.reach, normal: [0, 1] })),
      -riser + 0.545,
      palette,
      kit,
    )
  }
  gardenBays({...plan, depth:depth-(plan.frontage?.wallCut??0)}, detail(false))
  return { X, Z, galleryEnd, gallery, half, back: facade(true), left: facade(false) }
}
