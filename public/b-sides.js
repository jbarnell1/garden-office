// B sides keep the same instruments as their sleeves. Bass notes are
// independent of the upper four voices to let the inner parts move slowly.
import {travel} from './travel-records.js'
const bSides = {
  cascadia: {
    title: 'After the Rain',
    bpm: 69,
    beats: 4,
    chords: [
      [41, 53, 57, 60, 64],
      [40, 55, 57, 60, 64],
      [38, 53, 57, 60, 64],
      [36, 52, 55, 59, 62],
      [34, 53, 57, 60, 62],
      [33, 52, 55, 60, 64],
      [38, 53, 57, 60, 65],
      [43, 53, 57, 59, 62],
      [36, 52, 55, 59, 62],
      [35, 50, 55, 59, 64],
      [33, 52, 55, 60, 64],
      [31, 53, 57, 60, 62],
      [34, 53, 57, 62, 65],
      [38, 53, 57, 60, 64],
      [43, 53, 57, 60, 62],
      [36, 52, 55, 57, 62],
    ],
  },
  socal: {
    title: 'Apricot Shade',
    bpm: 82,
    beats: 4,
    chords: [
      [38, 54, 57, 61, 64],
      [42, 52, 57, 61, 64],
      [43, 54, 57, 59, 62],
      [45, 52, 55, 59, 62],
      [35, 54, 57, 62, 66],
      [33, 52, 57, 61, 64],
      [31, 54, 57, 59, 62],
      [33, 52, 55, 59, 61],
      [40, 52, 55, 59, 62],
      [43, 54, 57, 59, 62],
      [38, 54, 57, 61, 64],
      [37, 52, 57, 61, 64],
      [35, 54, 57, 62, 64],
      [40, 55, 59, 62, 66],
      [33, 55, 59, 62, 64],
      [33, 52, 55, 59, 61],
    ],
  },
  atlantic: {
    title: 'Porch Light',
    bpm: 75,
    beats: 3,
    chords: [
      [39, 55, 58, 62, 65],
      [38, 53, 58, 62, 65],
      [36, 51, 55, 58, 62],
      [34, 53, 56, 60, 63],
      [32, 51, 55, 58, 60],
      [34, 53, 56, 60, 62],
      [39, 51, 55, 58, 62],
      [43, 53, 58, 62, 65],
      [41, 51, 56, 60, 63],
      [39, 55, 58, 60, 63],
      [32, 51, 55, 58, 60],
      [43, 53, 58, 62, 65],
      [36, 51, 55, 58, 62],
      [41, 51, 56, 60, 63],
      [34, 53, 56, 60, 63],
      [34, 53, 56, 60, 62],
    ],
  },
}
export const reverseTitle = (id) => travel[id]?.flip ?? bSides[id].title
export function reverseBar(region, index, bar, phase) {
  const { bpm, beats, chords } = bSides[region]
  const beat = 60 / bpm,
    notes = []
  const [root, ...keys] = chords[index]
  const note = (voice, time, pitch, hold, level) =>
    notes.push({ voice, start: time * beat, pitch, hold: hold * beat, level })
  const chord = (voice, start, hold, level, tones = keys) =>
    tones.forEach((pitch, i) =>
      note(voice, start + i * (voice === 'nylon' ? 0.052 : 0.033), pitch, hold, level * (i === 3 ? 0.72 : 1)),
    )
  const wave = [0.88, 0.96, 1, 0.92][Math.floor(bar / 4) % 4]
  const turn = (bar + phase) % 4
  chord('haze', 0, beats * 1.09, 0.014 * wave, keys.slice(0, 3))
  note('bass', 0.01, root, region === 'socal' ? 1.66 : beats * 0.82, 0.04)
  note('drum', 0, 57, 0.47, 0.028)
  if (region === 'cascadia') {
    // Late electric keys and a low answering line under the rain.
    chord('reed', 0.14, 2.32, 0.024 * wave)
    note('felt', 1.64, keys[turn === 2 ? 3 : 2], 1.45, 0.021)
    if (turn !== 0) chord('reed', 2.65, 1.49, 0.016, keys.slice(0, 2))
    if (turn === 3) note('felt', 3.34, keys[1], 1.11, 0.015)
    note('brush', 1.06, 55, 0.44, 0.021)
    note('brush', 3.03, 55, 0.46, 0.017)
    note('drum', turn === 2 ? 2.58 : 2.04, 56, 0.43, 0.018)
    for (const t of [0.62, 1.63, 2.6, 3.6]) note('shaker', t, 53, 0.23, 0.009)
  } else if (region === 'socal') {
    // Fingerpicked nylon. The upstroke follows the second shaker, never a bell.
    note('nylon', 0.06, keys[0], 1.53, 0.037)
    chord('nylon', 0.57, 1.21, 0.026 * wave, keys.slice(1))
    note('nylon', 1.58, keys[turn % 2], 0.95, 0.022)
    note('bass', 2, root > 40 ? root - 5 : root + 7, 1.32, 0.029)
    chord('nylon', 2.09, 1.28, 0.022, keys.slice(0, 3))
    if (turn !== 1) chord('nylon', 3.11, 0.86, 0.019, keys.slice(1, 3))
    note('drum', 2, 59, 0.45, 0.024)
    for (const t of [0.04, 0.55, 1.04, 1.55, 2.04, 2.55, 3.04, 3.55])
      note('shaker', t, t % 1 < 0.1 ? 52 : 59, 0.24, t % 1 < 0.1 ? 0.01 : 0.017 * wave)
    if (turn === 2) note('shaker', 2.8, 47, 0.41, 0.012)
  } else {
    // Soft piano in three, left hand crossing the low sustained voices.
    note('felt', 0.06, keys[0], 1.87, 0.038)
    chord('felt', 0.99, 1.64, 0.023 * wave, keys.slice(1))
    note('felt', 1.58, root + 12, 1.14, 0.022)
    note('felt', 2.12, keys[[2, 1, 2, 3][turn]], 1.42, 0.028)
    if (turn === 1) note('felt', 2.57, keys[1], 1.25, 0.016)
    note('brush', 1.01, 53, 0.41, 0.019)
    note('shaker', 2.04, 49, 0.46, 0.016)
    if (turn !== 0) note('shaker', 0.55, 54, 0.3, 0.008)
  }
  return { duration: beat * beats, notes }
}
