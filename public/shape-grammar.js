// A small split grammar. A rule turns one rectangle into named rectangles.
// Names without a rule are finished pieces. Each region keeps its joinery as
// rules, so a longer or curved rail gets more bays and never a stretched one.

// Sizes above 1 are never used here: a number is a share of what remains,
// and `{ m }` is a fixed length in metres.
export function split(scope, axis, parts) {
  const at = axis === 'u' ? 'u' : 'v',
    size = axis === 'u' ? 'w' : 'h'
  const fixed = parts.reduce((sum, [length]) => sum + (length.m ?? 0), 0)
  const shares = parts.reduce((sum, [length]) => sum + (length.m === undefined ? length : 0), 0)
  const left = Math.max(0, scope[size] - fixed)
  let from = scope[at]
  return parts.map(([length, name]) => {
    const span = length.m ?? (left * length) / shares
    const piece = { ...scope, name, [at]: from, [size]: span }
    from += span
    return piece
  })
}

export function repeat(scope, axis, length, name) {
  const size = axis === 'u' ? 'w' : 'h'
  const count = Math.max(1, Math.round(scope[size] / length))
  return split(scope, axis, Array.from({ length: count }, () => [1, name])).map((piece, index) => ({ ...piece, index, count }))
}

export function derive(rules, axiom, limit = 6) {
  const done = []
  let open = [axiom]
  for (let depth = 0; open.length; depth++) {
    if (depth > limit) throw Error('This grammar does not finish.')
    const next = []
    for (const scope of open) {
      const rule = Object.hasOwn(rules, scope.name) ? rules[scope.name] : undefined
      if (rule) next.push(...rule(scope))
      else done.push(scope)
    }
    open = next
  }
  return done
}

// Panels between two rail posts. Pieces: `bar` fills its rectangle, `brace`
// joins opposite corners and `ring` sits in the middle. `gap` is open air.
const bars = (pitch, wide) => (s) =>
  repeat(s, 'u', pitch, 'slot').flatMap((slot) => split(slot, 'u', [[1, 'gap'], [{ m: wide }, 'bar'], [1, 'gap']]))
const cable = (s) => split(s, 'v', [[1, 'gap'], [{ m: 0.014 }, 'bar'], [1, 'gap'], [{ m: 0.014 }, 'bar'], [1, 'gap'], [{ m: 0.014 }, 'bar'], [0.8, 'gap']])
const every = (n, special, usual) => (s) => [{ ...s, name: s.bay % n === n - 1 ? special : usual }]
const framed = (name, wide = 0.02) => (s) =>
  split(s, 'u', [[{ m: 0.1 }, 'gap'], [{ m: wide }, 'bar'], [1, name], [{ m: wide }, 'bar'], [{ m: 0.1 }, 'gap']])
const cross = (s) => [{ ...s, name: 'brace' }, { ...s, name: 'brace', flip: true }]

export const railings = {
  cascadia: { bay: every(3, 'feature', 'cables'), cables: cable, feature: framed('peaks'),
    // A ridge line of three cedar gables.
    peaks: (s) => repeat(s, 'u', s.w / 3, 'gable'),
    gable: (s) => split(s, 'u', [[1, 'rise'], [1, 'fall']]),
    rise: (s) => [{ ...s, name: 'brace' }], fall: (s) => [{ ...s, name: 'brace', flip: true }] },
  kyoto: { bay: every(2, 'feature', 'open'), open: (s) => split(s, 'v', [[1, 'gap'], [{ m: 0.02 }, 'bar'], [1.2, 'gap']]),
    // Kumiko: a tall middle light between two narrow ladders.
    feature: (s) => split(s, 'u', [[{ m: 0.04 }, 'gap'], [1, 'ladder'], [1.5, 'light'], [1, 'ladder'], [{ m: 0.04 }, 'gap']]),
    ladder: (s) => [...split(s, 'u', [[{ m: 0.016 }, 'bar'], [1, 'gap'], [{ m: 0.016 }, 'bar']]), ...split(s, 'v', [[1, 'gap'], [{ m: 0.014 }, 'bar'], [1, 'gap'], [{ m: 0.014 }, 'bar'], [1, 'gap']])],
    light: (s) => split(s, 'v', [[2, 'gap'], [{ m: 0.016 }, 'bar'], [1, 'gap']]) },
  socal: { bay: (s) => split(s, 'v', [[1, 'iron'], [{ m: 0.014 }, 'bar'], [{ m: 0.1 }, 'frieze']]), iron: bars(0.13, 0.016),
    frieze: (s) => repeat(s, 'u', 0.13, 'ring') },
  venice: { bay: (s) => split(s, 'v', [[1, 'stems'], [{ m: 0.016 }, 'bar'], [{ m: 0.13 }, 'crown']]), stems: bars(0.23, 0.022),
    crown: (s) => repeat(s, 'u', 0.23, 'ring') },
  atlantic: { bay: every(3, 'feature', 'pickets'), pickets: bars(0.15, 0.026), feature: framed('panel', 0.026),
    // Chippendale: crossed braces around an open diamond.
    panel: (s) => [...cross(s), ...split(s, 'v', [[1, 'gap'], [{ m: 0.02 }, 'bar'], [1, 'gap']])] },
  cape: { bay: every(4, 'feature', 'pickets'), pickets: bars(0.16, 0.028), feature: framed('halves', 0.026),
    halves: (s) => repeat(s, 'u', s.w / 2, 'panel'), panel: cross },
}

export const railing = (region, scope) => derive(railings[region] ?? railings.cascadia, { ...scope, name: 'bay' })
