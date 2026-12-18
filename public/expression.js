import { Float32BufferAttribute } from './three.js'
import { pulse } from './gesture-beats.js'

const { abs, sin, cos, min, max } = Math

// The sclera, iris, glint, upper lash and brow stay in one draw call.
// The iris travels along the cheek surface. On a blink the lash stays
// rounded and visible while the eye closes underneath it.
export function expression(eyes, ranges, surface) {
  const g = eyes.geometry
  const p = g.attributes.position
  const delta = () => new Float32BufferAttribute(new Float32Array(p.count * 3), 3)
  const close = delta(),
    across = delta(),
    down = delta(),
    lift = delta()
  for (const { side, start, iris, lash, brow, end } of ranges) {
    for (let i = start; i < end; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const arc = max(0, 1 - ((x - side * 0.052) / 0.031) ** 2)
      if (i >= brow) {
        const dy = (side === 1 ? 0.009 : 0.006) * (1 - (0.36 * abs(x)) / 0.087)
        lift.setXYZ(i, 0, dy, surface(x, y + dy) - surface(x, y))
        continue
      }
      const line = -0.009 - 0.006 * arc
      if (i >= lash) {
        // Shift the whole cross section of the lash together.
        const dy = -0.023 * arc
        close.setXYZ(i, 0, dy, surface(x, y + dy) - surface(x, y))
      } else {
        close.setXYZ(i, 0, line - y, surface(x, line) - z - 0.001)
        if (i >= iris) {
          across.setXYZ(i, 0.0055, 0, surface(x + 0.0055, y) - surface(x, y))
          down.setXYZ(i, 0, -0.004, surface(x, y - 0.004) - surface(x, y))
        }
      }
    }
  }
  g.morphTargetsRelative = true
  g.morphAttributes.position = [close, across, down, lift]
  eyes.updateMorphTargets()
  const values = eyes.morphTargetInfluences
  return function gaze(
    t,
    {
      look,
      attention,
      listen,
      talk,
      thinking,
      rest,
      read,
      typing,
      still,
      visitor,
      contact,
      pause = 0,
      softBlink = 0,
    },
  ) {
    // A quick close followed by a slower release, sometimes a double blink.
    const phase = still ? 0 : t % 17.3
    const blink = max(
      pulse(phase, 2.09, 2.18, 2.22, 2.38),
      pulse(phase, 6.14, 6.22, 6.27, 6.46),
      pulse(phase, 10.66, 10.74, 10.78, 10.92),
      pulse(phase, 10.99, 11.05, 11.07, 11.22),
      pulse(phase, 14.02, 14.12, 14.16, 14.34),
    )
    const closed = max(blink, rest * 0.96, still ? 0 : softBlink)
    const scan = read * sin(2.24 * t) + 0.43 * typing * sin(3.2 * t) + 0.37 * thinking * cos(t * 3.8)
    const glance = max(-1, min(1, look * 1.6 + scan + (visitor?.eyes ?? 0) * 0.48))
    values[0] = closed
    const free = 1 - (contact?.eyes ?? pause)
    values[1] = (glance * free + (contact?.across ?? -0.56 * pause)) * (1 - closed)
    const down = read + typing * 0.35 - thinking * 0.42 - attention * 0.57 - (visitor?.eyes ?? 0) * 0.65
    values[2] = max(-1, min(1, down * free + (contact?.down ?? 0.72 * pause))) * (1 - closed)
    values[3] = min(
      1,
      (visitor?.weight ?? 0) * 0.68 +
        attention +
        0.54 * listen +
        talk * (0.54 + 0.37 * sin(3.18 * t)) +
        0.29 * thinking +
        0.55 * pause,
    )
  }
}

// Open between the lips. The mouth corners barely move while the lower lip
// follows the jaw, settling back to the original smile between phrases.
export function speech(mouth, upper, inside) {
  const g = mouth.geometry
  const pos = g.attributes.position
  const open = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3)
  const smile = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const shape = max(0, 1 - (x / 0.043) ** 2)
    const lip = i < inside ? Number(i >= upper) : Number(i - inside >= (pos.count - inside) / 2)
    smile.setXYZ(i, 0.112 * x, 0.009 * (1 - shape), -0.002 * (1 - shape))
    open.setXYZ(i, -0.13 * x, (0.016 * lip - 0.011) * shape, -0.001 * (1 - lip) * shape)
  }
  g.morphTargetsRelative = true
  g.morphAttributes.position = [open, smile]
  mouth.updateMorphTargets()
  return (t, talk, warmth = 0) => {
    mouth.morphTargetInfluences[1] = warmth
    const phrase = 0.71 + 0.29 * cos(3.18 * t - 0.88)
    const sound = 0.51 + 0.36 * sin(15 * t + 0.83 * cos(3 * t)) + 0.18 * sin(22 * t)
    mouth.morphTargetInfluences[0] = talk * phrase * min(1, max(0, sound))
  }
}
