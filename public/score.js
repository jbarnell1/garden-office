import { travel, travelBar } from './travel-records.js'
import { reverseBar } from './b-sides.js'
// Original instrumental arrangements. Each voicing is a bass note and
// four upper voices in MIDI pitch. The common pulse lasts through changes
// of harmony. The upper voices trade places over a longer, quieter phrase.
export const records = {
  cascadia: { title: 'Cedar Shade', bpm: 72, beats: 4 },
  socal: { title: 'Courtyard Air', bpm: 86, beats: 4 },
  atlantic: { title: 'Glass Floats', bpm: 78, beats: 3 },
  ...travel,
}

// E flat · electric piano with a little space after the beat.
const cedar = [
  [39, 55, 58, 62, 65],
  [39, 55, 58, 60, 65],
  [36, 55, 58, 62, 63],
  [38, 53, 58, 60, 65],
  [32, 55, 58, 60, 63],
  [32, 51, 55, 60, 65],
  [43, 53, 58, 62, 65],
  [36, 51, 55, 58, 62],
  [41, 51, 55, 56, 60],
  [41, 51, 55, 60, 63],
  [39, 50, 55, 58, 65],
  [36, 51, 55, 58, 62],
  [32, 51, 55, 58, 60],
  [43, 50, 53, 58, 62],
  [41, 51, 55, 56, 60],
  [34, 50, 55, 60, 65],
]
// C · muted nylon upstrokes in the shade of the terrace.
const courtyard = [
  [36, 52, 55, 57, 62],
  [40, 52, 55, 59, 62],
  [41, 52, 55, 57, 60],
  [41, 50, 53, 57, 60],
  [40, 50, 55, 59, 62],
  [33, 52, 55, 59, 60],
  [38, 53, 57, 60, 64],
  [43, 53, 57, 59, 64],
  [36, 52, 55, 59, 62],
  [35, 50, 55, 57, 62],
  [33, 52, 55, 59, 60],
  [33, 52, 55, 60, 64],
  [41, 52, 57, 60, 64],
  [40, 50, 55, 59, 62],
  [38, 53, 57, 60, 64],
  [43, 53, 57, 59, 62],
]
// D · a rocking three, with an open fifth under the piano.
const floats = [
  [38, 50, 57, 62, 66],
  [45, 52, 57, 62, 64],
  [35, 54, 57, 62, 66],
  [35, 52, 57, 61, 64],
  [43, 50, 57, 59, 66],
  [43, 50, 55, 59, 64],
  [42, 50, 57, 61, 64],
  [45, 52, 57, 62, 64],
  [40, 52, 55, 59, 62],
  [40, 50, 55, 59, 66],
  [38, 50, 54, 57, 64],
  [35, 50, 54, 57, 62],
  [43, 50, 55, 59, 62],
  [42, 50, 54, 57, 64],
  [40, 50, 55, 59, 66],
  [45, 52, 57, 61, 64],
]

// Three harmonic paths through the voicings. Each set of four numbers
// spans a phrase. They meet at the same turnaround to keep the seam quiet.
// The four accompaniment patterns cycle independently over twelve verses.
const paths = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [0, 1, 4, 5, 2, 3, 6, 7, 12, 13, 10, 11, 8, 9, 14, 15],
  [0, 1, 6, 7, 8, 9, 4, 5, 10, 11, 2, 3, 12, 13, 14, 15],
]
export const songBars = paths.length * 4 * 16

export function scoreBar(region, bar, reverse = false) {
  const { beats, bpm } = records[region]
  const beat = 60 / bpm
  const verse = Math.floor(bar / 16)
  const i = paths[verse % paths.length][bar % 16]
  const phase = verse % 4
  if (Object.hasOwn(travel, region)) return travelBar(region, i, bar, phase, reverse)
  if (reverse) return reverseBar(region, i, bar, phase)
  const notes = []
  const [root, ...upper] = { cascadia: cedar, socal: courtyard, atlantic: floats }[region][i]
  const add = (voice, start, pitch, hold, level) =>
    notes.push({ voice, start: start * beat, pitch, hold: hold * beat, level })
  function chord(voice, start, hold, level, tones = upper) {
    tones.forEach((pitch, n) =>
      add(voice, start + (voice === 'nylon' ? 0.044 : 0.024) * n, pitch, hold, level * (n === 3 ? 0.76 : 1)),
    )
  }
  const turn = (bar + phase) % 4
  const lift = 0.96 + 0.04 * Math.sin((2 * Math.PI * (bar % 16)) / 16)
  const fifth = root === 35 ? 38 : root > 40 ? root - 5 : root + 7
  if (region === 'cascadia') {
    chord('haze', 0, 4.3, 0.019, upper.slice(0, 3))
    add('bass', 0, root, 2.66, 0.045)
    if (turn !== 2) add('bass', 2.61, root + 12, 1.04, 0.014)
    chord('reed', 0.03, 2.55, 0.024 * lift)
    chord('reed', 2.61, 1.35, 0.013, upper.slice(turn % 2, 3))
    // Behind-the-beat brushes, with a lighter answering stroke.
    add('drum', 0, 59, 0.56, 0.032)
    add('drum', turn === 2 ? 2.56 : 2, 59, 0.5, 0.022)
    add('brush', 1.024, 59, 0.42, 0.024)
    add('brush', 3.029, 60, 0.42, 0.019)
    for (const t of [0.55, 1.56, 2.55, 3.56]) add('shaker', t, 57, 0.22, 0.009 * lift)
    if (turn === 1 || turn === 3) add('felt', 1.62, upper[phase === 2 ? 1 : 2] + 12, 1.87, 0.011)
    if (turn === 3) add('felt', 3.1, upper[1] + 12, 1.59, 0.008)
  } else if (region === 'socal') {
    chord('haze', 0, 4.4, 0.017, upper.slice(1))
    add('bass', 0, root, 1.73, 0.043)
    add('bass', 2, fifth, 1.52, 0.036)
    chord('nylon', 0.04, 1.36, 0.023 * lift)
    chord('nylon', 1.52, 1.1, 0.017, upper.slice(0, 3))
    chord('nylon', turn === 3 ? 2.56 : 3.03, 0.95, 0.014, upper.slice(1))
    // A light syncopation between the muted guitar upstrokes.
    add('drum', 0, 62, 0.48, 0.028)
    add('drum', 2, 62, 0.46, 0.023)
    // Slower passes of the same unpitched seeds accent the backbeat.
    add('shaker', 1.014, 49, 0.42, 0.017)
    add('shaker', turn % 2 ? 3.012 : 2.545, 50, 0.42, 0.014)
    for (const t of [0, 0.52, 1.52, 2, 2.52, 3.52])
      add('shaker', t, Number.isInteger(t) ? 58 : 61, 0.24, Number.isInteger(t) ? 0.01 : 0.016 * lift)
    if (turn !== 0) add('reed', 0.52, upper[phase % 2 ? 1 : 2] + 12, 1.68, 0.013)
    if (turn === 2) add('reed', 2.5, upper[3], 1.4, 0.017)
  } else {
    add('bass', 0, root, 2.82, 0.042)
    // One low beat and two soft replies to carry the rocking three.
    add('drum', 0, 60, 0.53, 0.025)
    add('brush', 1.017, 56, 0.4, 0.017)
    add('shaker', 2.016, 47, 0.42, 0.014)
    if (turn % 2) add('shaker', 2.54, 56, 0.21, 0.008)
    chord('haze', 0, 3.66, 0.019 * lift, upper.slice(1))
    const line = [
      [0, 2, 1, 3],
      [0, 1, 3, 2],
      [0, 1, 2, 1],
      [0, 2, 1, 2],
    ][turn]
    for (let n = 0; n < 4; n++)
      add('felt', [0.04, 0.53, 1.02, 2.01][n], upper[line[n]], 1.96, n === 0 ? 0.035 : 0.028)
    add('felt', 1.53, root + 12, 1.2, 0.018)
    if (turn === 2 || turn === 1) add('reed', 2.5, upper[1] + 12, 1.8, 0.011)
  }
  return { duration: beat * beats, notes }
}
