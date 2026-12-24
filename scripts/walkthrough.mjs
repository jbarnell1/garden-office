// The local hook rehearsal and the hosted demo follow the same steps.
export async function walkthrough({ lead, coder, note, reset }) {
  const scenes = [
    [
      'Start a review',
      'The lead is planning a garden calendar. A developer is working upstairs.',
      async () => {
        await reset()
        await lead('SessionStart')
        await lead('PostToolUse', 'TodoWrite')
        await coder('SessionStart')
        await coder('PreToolUse', 'apply_patch')
      },
    ],
    [
      'Finish the review',
      'A reviewer joins the lead. Open the lead’s profile and expand the helper list to visit the reviewer.',
      async () => {
        await lead('SubagentStart', undefined, 'review')
        await lead('PreToolUse', 'Read', 'review')
      },
    ],
    [
      'Send a handoff',
      'A second check finished in a flash. Open the lead’s recent helpers to see both histories.',
      async () => {
        await lead('SubagentStop', undefined, 'review')
        await lead('SubagentStart', undefined, 'tests')
        await lead('PostToolUse', 'RunTests', 'tests')
        await lead('SubagentStop', undefined, 'tests')
      },
    ],
    [
      'Request approval',
      'A desk note went upstairs. Choose Follow to ride the lift with the lead.',
      async () => {
        await lead('PostToolUse', 'Read')
        await coder('PostToolUse', 'apply_patch')
        await note('brief', 1, 6, 'The date picker is ready for keyboard checks.')
      },
    ],
    [
      'Resume in simulation',
      'An approval is waiting upstairs. Visit the amber window or select the approval cue.',
      () => coder('PermissionRequest'),
    ],
    [
      'End the session',
      'The developer resumed work and sent a delivery note. Try a standup.',
      async () => {
        await coder('PostToolUse', 'run_tests')
        await note('deliver', 6, 1, 'Keyboard checks complete. The date picker is ready for another look.')
        await lead('PostToolUse', 'Read')
      },
    ],
    [
      'Replay simulation',
      'The lead left. Upstairs the developer reported passing checks and stopped, so their lamp is on and a flower has opened. Visit them, or replay to clear this demo’s signals and notes.',
      async () => {
        await lead('SessionEnd')
        await coder('Stop')
        await note('checks', 6, undefined, 'Keyboard and date checks passed.', 'pass')
      },
    ],
  ]
  let index = -1
  async function advance() {
    const next = (index + 1) % scenes.length
    await scenes[next][2]()
    index = next
  }
  const status = () => ({ index, total: scenes.length, action: scenes[index][0], text: scenes[index][1] })
  await advance()

  return { advance, status }
}
