// The CLI and both editions of the office use the same small vocabulary.
// Text is optional context. Never parse it to establish a result or a stage.
const stages = {
  checks: { pass: 'Reported checks passed', fail: 'Reported checks failed' },
  ready: 'Reported ready for review',
  rework: 'Reported rework requested',
  blocked: 'Reported blocked',
}

export const stageKinds = Object.keys(stages)

export function stageLabel({ kind, result }) {
  if (kind === 'checks') {
    if (typeof result === 'string' && Object.hasOwn(stages.checks, result)) return stages.checks[result]
    return
  }
  if (result === undefined && stageKinds.includes(kind)) return stages[kind]
}
