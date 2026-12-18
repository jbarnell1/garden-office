// Sparse, softly filtered textures on the audio thread. Different loop
// lengths let the terrace and the kitchen drift in and out of earshot.
export function roomTone(ctx, outside) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, rate * (outside ? 37 : 29), rate)
  const data = buffer.getChannelData(0)
  function touch(start, duration, hz, bend, level, grain) {
    let phase = 0,
      noise = 0
    for (let i = 0; i < duration * rate; i++) {
      const a = i / (duration * rate)
      noise = 0.82 * noise + 0.18 * (Math.random() * 2 - 1)
      phase += ((2 * Math.PI) / rate) * (hz + bend * Math.sin(a * 3.8) + noise * hz * 0.08)
      const wave = Math.sin(phase) + 0.24 * Math.sin(2.04 * phase)
      data[Math.floor(rate * start) + i] += level * Math.sin(Math.PI * a) ** 2 * (wave + grain * noise)
    }
  }
  if (outside) {
    for (const t of [5.1, 22.7, 23.46]) {
      touch(t, 0.182, 1580, 420, 0.009, 1.2)
      touch(t + 0.206, 0.115, 1830, -262, 0.006, 1.3)
    }
  } else {
    for (const t of [4.8, 18.36]) {
      touch(t, 0.29, 132, 43, 0.022, 4.7)
      touch(t + 0.27, 0.13, 117, 9, 0.018, 4)
    }
    // Water drips into a ceramic pot and a soft rush of steam escapes.
    touch(10.31, 1.82, 86, 21, 0.008, 9)
    for (const t of [10.12, 10.33, 10.46, 10.62, 10.91, 11.28, 12.1]) touch(t, 0.066, 420, 237, 0.021, 1.4)
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.start()
  return source
}
