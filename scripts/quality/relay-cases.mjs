import { events, evaluateTrace } from './pass-scenarios.mjs'

// The sole unattended assignment is public and finite. No arbitrary task,
// provider output, checkout content or conversation text enters a later prompt.
export const focus = [
  'Source turn changes, completes or is interrupted',
  'A file staged after preview, even across project switches',
  'Competing requests and loss of acknowledgement',
  'Replacement of the executable while an approval is open',
  'A declined or expired grant followed by attempts to reuse it',
  'The target fails to start and the user tries again',
  'A source that is closed or suspended while another client still has a preview',
  'Interactions between the other cases that might evade the tests',
]
export const seeds = [
  ['pass', 'replay'],
  ['send', 'finish', 'pass'],
  ['ambiguous', 'race', 'pass'],
  ['fail', 'pass', 'replay'],
]
export function parseCases(reply) {
  if (typeof reply !== 'string' || reply.length > 4096) throw RangeError()
  const traces = JSON.parse(reply.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1'))
  if (!Array.isArray(traces) || traces.length < 1 || traces.length > 8) throw RangeError()
  for (const trace of traces) {
    if (
      !Array.isArray(trace) ||
      trace.length < 4 ||
      trace.length > 10 ||
      !trace.every((step) => events.includes(step)) ||
      !trace.some((step) => ['pass', 'race', 'replay'].includes(step))
    )
      throw RangeError()
  }
  return traces
}
export function brief(index, history) {
  const recent = history
    .slice(-8)
    .map(({ trace, opens, sends, successes }) => [trace, opens, sends, successes])
  return [
    'You are Iris continuing the Garden Office handoff tests prepared by Codex. No tools.',
    'Goal: protect a real user moving one desk from Codex to Claude against duplicate sends and stale trust.',
    'Already verified ' +
      history.length +
      ' cases using simulated native sessions against the actual dispatcher.',
    'The original Codex turn finished. One Claude preview exists for that exact turn, provider binary, folder and checkpoint.',
    'Each independent case starts from there. Only one grant ever exists in a case.',
    'Events: send starts a fresh source turn, finish completes it, interrupt stops an active source turn, stage attaches a file, replace changes binary identity, suspend changes project, close ends source, decline consumes the grant without consent.',
    'fail arms a startup failure. ambiguous arms lost acknowledgement AFTER delivery. pass and replay each try the original grant. race tries it twice at once.',
    'Any change, decline or prior attempt should invalidate the grant. A startup failure should preserve the source. Never retry a possible delivery.',
    'Recent observations as [steps, target opens, target sends, confirmed transfers]: ' +
      JSON.stringify(recent),
    'Next focus: ' +
      focus[index] +
      '. Design six new adversarial cases that target different failure paths. Include useful controls.',
    'Reply ONLY with a JSON array of six arrays. Each must have 4 to 10 lowercase event strings from ' +
      JSON.stringify(events) +
      '. Include pass, replay or race in each. No commentary or Markdown.',
  ].join('\n')
}
export async function measure(traces, history = [], evaluate = evaluateTrace) {
  const seen = new Set(history.map((row) => row.trace.join(',')))
  const rows = []
  for (const trace of traces) {
    const key = trace.join(',')
    if (seen.has(key)) continue
    seen.add(key)
    const row = { trace, ...(await evaluate(trace)) }
    rows.push(row)
    if (!row.passed) break
  }
  return rows
}
