// A pair of arrangements per sleeve. Both sides share the studio's phrase
// clock, but the reverse uses a different bass line and answering voice.
export const travel = {
  kyoto: { title: 'Maple Shadows', bpm: 68, beats: 4, flip: 'Paper Lanterns', slow: 63 },
  venice: { title: 'Across the Lagoon', bpm: 81, beats: 3, flip: 'Last Vaporetto', slow: 76 },
  cape: { title: 'Cape Light', bpm: 88, beats: 4, flip: 'False Bay', slow: 82 },
}
const changes = {
  // D, E, G, A and C. Plucked pairs leave a long space for the decay.
  kyoto: [
    [38, 50, 57, 60, 64],
    [36, 52, 55, 60, 62],
    [33, 52, 55, 57, 62],
    [31, 50, 55, 57, 64],
    [38, 52, 57, 62, 64],
    [36, 50, 55, 60, 64],
    [40, 52, 55, 60, 62],
    [33, 50, 55, 57, 60],
  ],
  venice: [
    [41, 53, 57, 60, 64],
    [40, 52, 55, 60, 64],
    [38, 53, 57, 60, 65],
    [36, 52, 58, 60, 64],
    [34, 53, 57, 60, 62],
    [33, 52, 57, 60, 65],
    [31, 50, 55, 58, 62],
    [36, 52, 55, 58, 62],
  ],
  cape: [
    [43, 50, 55, 59, 64],
    [35, 50, 55, 57, 62],
    [36, 52, 55, 59, 64],
    [40, 52, 55, 60, 64],
    [33, 52, 55, 60, 64],
    [38, 50, 54, 57, 60],
    [40, 52, 55, 59, 62],
    [38, 50, 55, 57, 60],
  ],
}
export function travelBar(region, index, bar, phase, back) {
  const { beats, slow, bpm } = travel[region]
  const beat = 60 / (back ? slow : bpm)
  const group = changes[region]
  const step = (index + (index > 7 ? 3 : 0) + (back ? 4 : 0)) % 8
  const [, lo, middle, third, top] = group[step]
  const root = back ? lo - 12 : group[step][0]
  const notes = []
  const turn = (bar + phase) % 4
  const add = (voice, t, pitch, length, level) =>
    notes.push({ voice, start: t * beat, pitch, hold: length * beat, level })
  for (const pitch of [lo, middle, third]) add('haze', 0, pitch, beats + 0.25, 0.014)
  add('bass', 0, root, beats * 0.61, 0.041)
  add('drum', 0, 54, 0.4, 0.02)
  if (region === 'kyoto') {
    const voice = back ? 'felt' : 'nylon'
    add(voice, 0.08, lo, 2.42, 0.037)
    if (turn !== 3) add(voice, 0.25, third, 2.19, 0.023)
    add(voice, 1.54, [middle, third, lo, middle][turn], 1.7, 0.028)
    if (turn % 2 === 0) add('felt', 2.68, back ? middle : top, 1.56, 0.016)
    add('brush', 1.11, 55, 0.67, 0.015)
    add('shaker', 3.08, 54, 0.39, 0.014)
  } else if (region === 'venice') {
    // A two-bar rocking figure, with an occasional half-beat pickup.
    add('nylon', 0.06, lo, 1.71, 0.03)
    add(back ? 'felt' : 'reed', 0.52, third, 1.9, 0.022)
    for (const pitch of [middle, back ? lo : top]) add('felt', 1.03, pitch, 1.68, 0.021)
    add('nylon', 2.05, [third, middle, lo, middle][turn], 1.02, 0.026)
    if (turn === 1) add('nylon', 2.57, third, 0.95, 0.016)
    add('brush', 1, 52, 0.58, 0.018)
    add('shaker', 2.05, 58, 0.36, 0.014)
  } else {
    // Offbeat guitar answers a warm electric piano and a loping bass.
    add('bass', 2.57, root > 38 ? root - 5 : root + 7, 1.32, 0.03)
    for (const t of [0.55, 1.56, turn === 2 ? 2.81 : 3.09]) {
      add(back ? 'reed' : 'nylon', t, lo, 0.94, 0.023)
      add(back ? 'nylon' : 'reed', t + 0.043, t > 2 ? third : middle, 1.2, 0.021)
    }
    add('felt', turn === 1 ? 1.04 : 2.05, back ? third : top, 1.43, 0.018)
    add('drum', 2.07, 57, 0.39, 0.022)
    add('brush', 3.04, 55, 0.59, 0.016)
    for (const t of [0.54, 1.04, 1.58, 2.56, 3.6]) add('shaker', t, 55, 0.28, 0.014)
  }
  return { notes, duration: beats * beat }
}
