// A miniature of the four rooms. The roof is a walkable fourth floor, and
// the three successive setbacks keep each address legible on a phone.
const cream = 0xffefce, ivory = 0xfff8e4, peach = 0xe8b399, clay = 0xbf7056
const jade = 0x387470, night = 0x244859, aqua = 0x74aca5, gold = 0xe4ad5b
const cedar = 0x985735, oak = 0xd18a55, honey = 0xffd797
const lilac = 0xb399d7, rose = 0xf6a090, sage = 0x9abd7b, fern = 0x497958
const pi = Math.PI
const planning = 3.43, library = 6.32, terrace = 9.1

function entrance({ box, part, lamp }, arch) {
  // A deep arcade, twin lanterns and a vine following the spring of the arch.
  box(peach, 0, 1.81, 0, 11.55, 3.04, 6.76)
  box(cream, 0, 1.82, 3.34, 3.36, 3.01, 0.58)
  arch(0, 0.33, 3.64, 2.07, 1.63, honey)
  for (const s of [-1, 1]) {
    for (const x of [2.75, 4.68]) arch(s * x, 0.57, 3.39, 1.55, 1.72, x > 3 ? aqua : honey)
    for (const z of [-2.15, 0, 2.15]) arch(s * 5.78, 0.62, z, 1.6, 1.59, aqua, s * pi / 2)
    box(jade, s * 0.72, 1.16, 4.11, 0.98, 1.65, 0.12, 0, s * 0.87)
    box(gold, s * 0.54, 1.2, 4.45, 0.079, 0.35, 0.08)
    box(cedar, s * 1.47, 1.66, 3.76, 0.07, 0.67, 0.25)
    lamp(s * 1.47, 1.66, 3.89, 0.19, 0.41, 0.19)
    box(gold, s * 1.47, 1.88, 3.89, 0.29, 0.08, 0.29)
  }
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * pi, x = Math.cos(a) * 1.21, y = 1.97 + Math.sin(a) * 1.17
    part('leaf', i % 2 ? fern : sage, x, y, 3.91, 0.17, 0.22, 0.19, 0, 0, a)
    if (i % 2) part('crown', i % 3 ? lilac : rose, x, y - 0.1, 4.03, 0.11, 0.18, 0.1)
  }
}

function loft({ box, part, trough }) {
  // Copper-framed drafting windows and the clock over Maya's doors.
  const y = planning + 1.34
  box(jade, 0, y, -0.12, 10.77, 2.74, 6.25)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = s * (1.95 + i * 0.96), z = 2.15 - 1.37 * i
      box(i === 2 ? honey : aqua, x, y, 3.03, 0.87, 2.31, 0.12)
      box(i === 2 ? honey : aqua, s * 5.42, y, z, 0.13, 2.31, 1.26)
      box(oak, x + s * 0.48, y, 3.13, 0.087, 2.54, 0.14)
      box(oak, s * 5.47, y, z + 0.69, 0.14, 2.54, 0.105)
    }
    box(cream, s * 3.44, y + 0.54, 3.19, 4.04, 0.08, 0.13)
    box(cream, s * 5.53, y + 0.54, -0.05, 0.13, 0.08, 6.2)
    trough(s * 3.49, planning + 0.02, 3.39, 3.62)
  }
  box(clay, 0, y, 3.09, 2.93, 2.64, 0.66)
  part('pane', night, 0, y, 3.46, 2.35, 2.35, 0.17)
  part('pane', ivory, 0, y, 3.55, 2, 2, 0.054)
  part('rim', gold, 0, y, 3.58, 2.18, 2.18, 0.99)
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6
    box(jade, 0.8 * Math.sin(a), y + 0.8 * Math.cos(a), 3.6, 0.068, 0.158, 0.044, 0, 0, -a)
  }
  for (const [a, len] of [[pi / 3, 0.49], [-pi / 3, 0.7]])
    box(night, -len * Math.sin(a) / 2, y + len * Math.cos(a) / 2, 3.64, 0.095, len, 0.09, 0, 0, a)
  part('pane', gold, 0, y, 3.72, 0.19, 0.19, 0.074)
}

function readingRoom({ box, part, trough }, arch) {
  const y = library + 1.32
  box(cream, 0, y, -0.22, 9.85, 2.54, 5.68)
  for (const s of [-1, 1]) {
    for (const z of [-1.94, -0.24, 1.46]) arch(4.93 * s, library + 0.31, z, 1.22, 1.18, honey, s * pi / 2)
    arch(s * 3.51, library + 0.34, 2.63, 2.14, 0.97, 0x609892)
    trough(s * 3.5, library + 0.05, 3.01, 2.64)
  }
  // Three facets of a bow window, with bound volumes behind the glazing.
  box(cedar, 0, y, 2.78, 3.79, 2.49, 0.49)
  const covers = [clay, jade, oak, gold, aqua, rose]
  for (const s of [-1, 0, 1]) {
    const a = s * pi / 6, x = s * 1.46, z = 3.42 - Math.abs(s) * 0.39
    const panel = (color, offset, h, inset, width, height, depth) =>
      box(color, x + Math.cos(a) * offset + inset * Math.sin(a), y + h,
        z - Math.sin(a) * offset + inset * Math.cos(a), width, height, depth, 0, a)
    panel(cedar, 0, 0, -0.22, 1.58, 2.47, 0.49)
    panel(honey, 0, 0, 0.023, 1.41, 2.21, 0.07)
    panel(cedar, 0, 0.61, 0.1, 1.46, 0.073, 0.084)
    panel(cedar, 0, 0.87, 0.1, 0.069, 0.41, 0.084)
    for (let j = 0; j < 2; j++) {
      const h = -1.08 + j * 0.58
      panel(oak, 0, h, 0.111, 1.46, 0.079, 0.171)
      for (let i = 0; i < 7; i++) {
        const k = i + 3 * j + 2 * s + 2, height = 0.32 + (k % 3) * 0.067
        panel(covers[k % covers.length], (i - 3) * 0.19, h + 0.04 + height / 2, 0.104, 0.164, height, 0.09)
      }
    }
  }
}

function observatory({ box, part, trough }) {
  // A ribbed verdigris dome over the glass drum with a raised refractor.
  const x = 0.95, z = -0.21, y = terrace + 1.62
  const disk = (color, h, d, height) => part('pane', color, x, h, z, d, d, height, pi / 2)
  disk(cream, terrace + 0.12, 4.68, 0.24)
  disk(0x568d89, terrace + 0.87, 4.1, 1.41)
  for (let i = 0; i < 12; i++) {
    const a = i * pi / 6
    const u = x + Math.sin(a) * 2.06, v = z + Math.cos(a) * 2.06
    box(ivory, u, terrace + 0.9, v, 0.126, 1.44, 0.145, 0, a)
    box(gold, u, y - 0.16, v, 0.215, 0.22, 0.21, 0, a)
  }
  disk(gold, terrace + 0.32, 4.39, 0.117)
  disk(jade, y - 0.11, 4.45, 0.2)
  disk(gold, y + 0.036, 4.54, 0.105)
  part('crown', jade, x, y, z, 2.16, 1.74, 2.16)
  for (let i = 0; i < 6; i++)
    part('arch', gold, x, y + 0.91, z, 4.53, 1.81, 0.07, 0, i * pi / 6)
  disk(gold, y + 1.75, 0.68, 0.16)
  part('stem', gold, x, y + 2.12, z, 0.1, 0.76, 0.1)
  part('crown', gold, x, y + 2.5, z, 0.103, 0.103, 0.103)
  box(0xc55945, x + 0.35, y + 2.25, z, 0.67, 0.39, 0.071)
  // Aim across the silhouette so the telescope reads from both campus angles.
  const a = 0.64
  const barrel = (color, distance, width, length) =>
    part('pane', color, x + distance * Math.cos(a), y + distance * Math.sin(a), z + 0.72,
      width, width, length, -pi / 2, pi / 2 - a)
  barrel(night, 1.79, 0.89, 0.37)
  barrel(gold, 2.53, 0.49, 1.67)
  barrel(ivory, 2.66, 0.51, 1.02)
  barrel(night, 3.46, 0.69, 0.47)
  barrel(gold, 3.68, 0.73, 0.11)
  barrel(aqua, 3.74, 0.58, 0.04)
  // Parapet and a planted pergola standing clear of the dome shutter.
  for (const s of [-1, 1]) {
    trough(s * 3.49, terrace, 3, 2.78)
    for (const u of [-2.11, 0, 2.11]) box(jade, u, terrace + 0.38, s * 3.03, 0.096, 0.81, 0.09)
    for (const h of [0.29, 0.74]) box(gold, 0, terrace + h, s * 3.03, s === 1 ? 4.24 : 10, 0.071, 0.076)
    for (const v of [-3.03, -1, 1, 3.03]) box(jade, s * 4.98, terrace + 0.38, v, 0.098, 0.81, 0.098)
    box(gold, s * 4.98, terrace + 0.74, 0, 0.078, 0.08, 6.08)
  }
  for (const u of [-4.65, -2.11]) {
    for (const v of [-1.05, 1.62]) box(cream, u, terrace + 0.95, v, 0.15, 1.96, 0.15)
    box(cedar, u, terrace + 1.98, 0.29, 0.12, 0.17, 3.09)
  }
  for (let j = 0; j < 8; j++) {
    const v = -1.17 + j * 0.42
    box(oak, -3.38, terrace + 2.11, v, 3.06, 0.119, 0.121)
    part('crown', j % 2 ? fern : sage, -4.37 + Math.sin(j) * 0.31, terrace + 2.2, v, 0.52, 0.24, 0.51)
    part('leaf', j % 3 ? rose : lilac, -4.25 + Math.sin(j) * 0.31, terrace + 2.4, v, 0.18, 0.14, 0.15)
    part('leaf', lilac, -4.77, terrace + 1.94, v, 0.21, 0.37, 0.18)
  }
  box(cedar, -3.36, terrace + 0.28, -0.38, 1.79, 0.43, 0.67)
  box(rose, -3.36, terrace + 0.54, -0.38, 1.85, 0.17, 0.72)
  box(peach, -3.36, terrace + 0.77, -0.72, 1.89, 0.65, 0.18, -0.15)
  for (const [u, v] of [[-2.02, -2.23], [4.13, 2.16]]) {
    part('stem', clay, u, terrace + 0.35, v, 0.81, 0.56, 0.81, pi)
    part('crown', fern, u, terrace + 0.88, v, 0.55, 0.54, 0.55)
    part('crown', sage, u - 0.14, terrace + 1.21, v, 0.41, 0.36, 0.41)
  }
}

// On the island, echo the cutaway's glass lift and four brass galleries.
// Move the two crabapples off the track to keep the vertical route visible.
function glassLift({ box, lamp, part }) {
  const x = 7.92, z = 0.41
  box(night,x,0.18,z,1.49,0.39,1.55)
  for (const side of [-1,1]) {
    for (const edge of [-1,1]) box(jade,x+side*.63,5.72,z+edge*.68,.104,11.13,.104)
    box(gold,x+side*.67,5.72,z+.71,.035,11.13,.052)
  }
  for (const [y,start] of [[.33,5.75],[planning,5.82],[library,5.46],[terrace,5.08]]) {
    const end=x+.69, length=end-start
    box(cream,start+length/2,y,z,length,.154,1.41)
    for(const side of [-1,1]) {
      const v=z+side*.66
      box(jade,start+length/2,y-.092,v,length,.117,.123)
      box(gold,start+length/2,y+.86,v,length,.07,.058)
      for(let j=1;j<5;j++)box(jade,start+(x-.63-start)*j/5,y+.43,v,.05,.86,.045)
    }
  }
  box(aqua,x,terrace+1.05,z,1.18,1.93,1.24)
  for (const y of [terrace+.2,terrace+1.86,terrace+2.14])box(gold,x,y,z,1.38,.085,1.42)
  box(jade,x,terrace+2.25,z,1.57,.147,1.61)
  part('crown',jade,x,terrace+2.33,z,.77,.45,.78)
  lamp(x,terrace+2.83,z,.14,.19,.14)
}

function orchard({ box, part, lamp }) {
  // A grove of flowering crabapples. Low plantings leave the entry and pier open.
  const blossom = [fern, sage, sage, rose, rose, 0xffc4ac, 0xffbeab, 0xffdfc7]
  for (const [x, z, h] of [[-7.2, -2.3, 5.97], [6.93, -2.63, 5.25], [-7.54, 1.63, 3.93], [6.94, 2.94, 3.16]]) {
    box(cedar, x, h * 0.32, z, 0.21, 0.64 * h, 0.21)
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, radius = h * (0.115 + (i % 3) * 0.023)
      const u = x + Math.sin(a) * radius, v = z + Math.cos(a) * radius
      const y = h * (0.61 + i * 0.035)
      if (i < 4) box(cedar, (x + u) / 2, h * 0.54, (z + v) / 2, 0.14, h * 0.34, 0.14, 0, a - pi / 2, -0.5)
      part('crown', blossom[i],
        u, y, v, h * 0.193, h * 0.159, h * 0.178, i, a)
    }
  }
  for (let i = 0; i < 54; i++) {
    const a = i * pi / 27, x = Math.sin(a) * (8.4 + 0.43 * Math.cos(i)), z = Math.cos(a) * 6.78
    if (z > 4 && Math.abs(x) < 1.8) continue
    const r = 0.37 + (i % 4) * 0.1
    part('crown', i % 2 ? fern : sage, x, r * 0.31, z, r, r * 0.98, r, i)
    if (i % 3 !== 0)
      for (let k = 0; k < 4; k++)
        part('leaf', i % 2 ? lilac : cream, x + 0.31 * Math.sin(3 * k), r, z + 0.31 * Math.cos(3 * k),
          0.18, 0.17, 0.18, k)
  }
  for (const s of [-1, 1]) {
    for (const x of [2, 3, 4, 5]) {
      part('crown', x % 2 ? sage : fern, x * s, 0.31, 3.99, 0.72, 0.52, 0.6, x)
      for (const offset of [-0.22, 0.19])
        part('leaf', x % 2 ? ivory : rose, x * s + offset, 0.68, 4.29, 0.18, 0.17, 0.18)
    }
    for (const [x, z] of [[1.53, 6.04], [6.18, 3.14]]) {
      box(cream, s * x, 0.21, z, 0.29, 0.51, 0.29)
      box(jade, s * x, 0.86, z, 0.13, 0.94, 0.13)
      box(gold, s * x, 1.32, z, 0.36, 0.14, 0.36)
      lamp(s * x, 1.57, z, 0.32, 0.41, 0.32)
      part('stem', jade, s * x, 1.82, z, 0.57, 0.19, 0.57)
    }
  }
  for (let j = 0; j < 7; j++)
    box(j % 2 ? 0xe4c2a0 : 0xedcda7, 0, 0.29 - 0.047 * j, 3.91 + 0.44 * j, 2.66, 0.119, 0.43)
}

export function headquarters(kit) {
  const { box, part } = kit
  function arch(x, y, z, w, h, tone, a = 0) {
    const stamp = (kind, color, level, offset, width, height, depth) =>
      part(kind, color, x + Math.sin(a) * offset, y + level, z + Math.cos(a) * offset, width, height, depth, 0, a)
    stamp('box', ivory, h / 2, 0.021, w + 0.22, h, 0.11)
    stamp('pane', ivory, h, 0.021, w + 0.22, w + 0.22, 0.11)
    stamp('box', tone, h / 2, 0.084, w, h, 0.096)
    stamp('pane', tone, h, 0.077, w, w, 0.082)
    // Fanlights mirror the three-spoke brass and teal windows on the ascent.
    stamp('box', gold, h, 0.16, w, 0.069, 0.091)
    for (const tilt of [-pi / 4, pi / 4]) {
      const offset = -Math.sin(tilt) * w / 4
      box(jade, x + Math.sin(a) * 0.157 + Math.cos(a) * offset, y + h + Math.cos(tilt) * w / 4,
        z + Math.cos(a) * 0.157 - Math.sin(a) * offset, 0.053, w / 2, 0.065, 0, a, tilt)
    }
    stamp('box', jade, (h + w / 2) / 2, 0.16, 0.077, h + w / 2, 0.076)
  }
  box(0xd1a388, 0, 0.169, 0, 12.05, 0.328, 7.24)
  for (const [y, w, d] of [[planning, 12.24, 7.43], [library, 11.48, 7.26], [terrace, 10.6, 7.06]]) {
    box(jade, 0, y - 0.171, 0, w - 0.16, 0.16, d - 0.16)
    box(gold, 0, y - 0.083, 0, w, 0.08, d)
    box(cream, 0, y + 0.017, 0, w + 0.08, 0.127, d + 0.09)
  }
  entrance(kit, arch)
  loft(kit)
  readingRoom(kit, arch)
  observatory(kit)
  glassLift(kit)
  orchard(kit)
}
