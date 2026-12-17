import { projectWorker } from './contracts-presence.js'

export function quietHours({ quietStart, quietEnd }, date = new Date()) {
  const time = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
  return Boolean(
    quietStart &&
      quietEnd &&
      (quietStart < quietEnd ? time >= quietStart && time < quietEnd : time >= quietStart || time < quietEnd),
  )
}

// Only live state transitions can make a sound. A new connection, a replay,
// a repeated hook, and the first poll after a quiet interval stay silent.
export function chimeFor(before, after, options, date = new Date()) {
  if (quietHours(options, date)) return
  const { requests, stops } = options
  const prior = new Map(before.map((p) => [p.id, p]))
  let stopped = false
  for (const p of after) {
    if (!projectWorker(p)) continue
    const previous = prior.get(p.id)
    if (!previous || previous.type === p.type || p.at < previous.at || date.getTime() - p.at > 15000) continue
    if (requests && p.type === 'waiting') return 'request'
    if (
      stops &&
      !p.parent &&
      p.type === 'idle' &&
      !p.history?.at(-1)?.interrupted &&
      !['stale', 'end'].includes(previous.type)
    )
      stopped = true
  }
  if (stopped) return 'stop'
}

export function createChimes() {
  let audio,
    last = -Infinity
  function unlock() {
    try {
      if (!audio) audio = new AudioContext()
      if (audio.state === 'suspended') audio.resume().catch(() => {})
    } catch {
      /* Unsupported or disabled audio never interrupts the feed. */
    }
  }
  function play(kind) {
    if (!kind || !audio || audio.state !== 'running' || audio.currentTime - last < 3) return
    last = audio.currentTime
    const notes = kind === 'request' ? [523.25, 659.25] : [392]
    notes.forEach((frequency, i) => {
      const start = last + i * 0.13
      const tone = audio.createOscillator(),
        gain = audio.createGain()
      tone.frequency.value = frequency
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(0.036, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.74)
      tone.connect(gain).connect(audio.destination)
      tone.start(start)
      tone.stop(start + 0.75)
      tone.onended = () => {
        tone.disconnect()
        gain.disconnect()
      }
    })
  }
  return { unlock, play }
}
