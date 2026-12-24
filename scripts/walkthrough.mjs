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
      'The lead started four helpers. They share the lead’s desk, so the name tag shows +4. Hover over or tap the lead to see what they’re doing.',
      async () => {
        for (const helper of ['review', 'dates', 'copy']) {
          await lead('SubagentStart', undefined, helper)
          await lead('PreToolUse', 'Read', helper)
        }
        await lead('SubagentStart', undefined, 'tests')
        await lead('PostToolUse', 'RunTests', 'tests')
      },
    ],
    [
      'Send a handoff',
      'The helpers finished and the count is gone. Open the lead’s profile to see what they left behind.',
      async () => {
        for (const helper of ['review', 'dates', 'copy', 'tests'])
          await lead('SubagentStop', undefined, helper)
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
