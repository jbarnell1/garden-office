import { walkthrough } from './walkthrough.mjs'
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
const note = (kind, seat, to, text, result) =>
  publishUpdate(root, { kind, seat, to, text, result }, { enabled: true })
const rehearsal = await walkthrough({
  lead,
  coder,
  note,
  reset: async () => {
    await clearEvents(root)
    await clearUpdates(root)
  },
})
const app = await startServer({ projectPath: root, rehearsal })
console.log(
  '\n  Garden Office · Simulation only\n\n  ' +
    app.url +
    '\n\n  Private walkthrough. Press Ctrl+C to stop.\n',
)
