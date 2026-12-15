// A separate temporary home keeps the walkthrough out of real projects and feeds.
import { mkdtemp, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook, clearEvents } from '../observer/index.mjs'
import { publishUpdate, clearUpdates } from '../observer/status.mjs'

const home = await mkdtemp(join(tmpdir(), 'garden-walkthrough-'))
process.env.GARDEN_OFFICE_HOME = home
delete process.env.GARDEN_RETURN
const root = join(home, 'Canopy')
await mkdir(root)
const key = (await hookConfig(root, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
const emit = (host, seat, hook_event_name, tool_name, agent_id) => {
  process.env.GARDEN_SEAT = String(seat)
  return recordHook(key, host, {
    cwd: root,
    session_id: 'demo-' + seat,
    model: host === 'codex' ? 'gpt-5' : 'claude-sonnet-4',
    hook_event_name,
    tool_name,
    agent_id,
  })
}
const lead = (...args) => emit('claude', 1, ...args)
const coder = (...args) => emit('codex', 6, ...args)
const note = (kind, seat, to, text) => publishUpdate(root, { kind, seat, to, text }, { enabled: true })
const scenes = [
  [
    'Start a review',
    'The lead is planning a garden calendar. A developer is working upstairs.',
    async () => {
      await clearEvents(root)
      await clearUpdates(root)
      await lead('SessionStart')
      await lead('PostToolUse', 'TodoWrite')
      await coder('SessionStart')
      await coder('PreToolUse', 'apply_patch')
    },
  ],
  [
    'Finish the review',
    'A reviewer joins the lead. Give them a moment to meet or continue right away.',
    async () => {
      await lead('SubagentStart', undefined, 'review')
      await lead('PreToolUse', 'Read', 'review')
    },
  ],
  [
    'Send a handoff',
    'A second check finished in a flash. Both subagents are in While you were away.',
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
    'An approval is waiting upstairs. Visit the amber window or open Needs you.',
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
    'The lead left. Their handoffs remain on the timeline. Replay clears this demo’s signals and notes.',
    async () => {
      await lead('SessionEnd')
      await coder('Stop')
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
const app = await startServer({ projectPath: root, rehearsal: { advance, status } })
console.log(
  '\n  Garden Office · Simulation only\n\n  ' +
    app.url +
    '\n\n  Private walkthrough. Press Ctrl+C to stop.\n',
)
