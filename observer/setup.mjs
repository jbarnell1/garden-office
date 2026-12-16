import { hookFiles } from '../public/host-files.js'
import { realpath } from 'node:fs/promises'
import { digest } from './events.mjs'
import { workflowMemory } from '../lib/workflow.mjs'
import { checkIn } from '../lib/checkin.mjs'
import { parseArgs } from 'node:util'
import { clearUpdates } from './status.mjs'
import { hookConfig, clearEvents } from './index.mjs'

const usage =
  'node observer/setup.mjs --project <directory> (--host claude [--interrupt] | --host codex|copilot | --clear)'
try {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      host: { type: 'string' },
      interrupt: { type: 'boolean' },
      clear: { type: 'boolean' },
    },
  })
  if (
    !values.project ||
    Boolean(values.clear) === Boolean(values.host) ||
    (values.interrupt && values.host !== 'claude')
  )
    throw new Error(usage)
  if (values.clear) {
    const id = digest(await realpath(values.project))
    await Promise.all([
      clearEvents(values.project),
      clearUpdates(values.project),
      workflowMemory(id).clear(),
      checkIn(id).clear(),
    ])
    console.error(
      'Local activity and updates cleared for this project. Configured hooks can record new events.',
    )
  } else {
    const config = await hookConfig(values.project, values.host, { interrupt: values.interrupt })
    const target = hookFiles[values.host]
    if (values.interrupt) {
      console.error(
        'Optional preview for Claude Code 2.1.335+. Interrupt ignores async. Eligible parent hooks save a private turn fingerprint.',
      )
      console.error(
        'Replace only the existing Garden Office entries in ' + target + '. Do not append duplicates.',
      )
    } else console.error('Preview only. In your selected project, merge these entries into ' + target + '.')
    console.error('Keep existing hooks and settings. Review in the host and keep machine paths private.')
    console.error('See docs/CONNECT.md for setup, version requirements and removal.')
    console.log(JSON.stringify(config, null, 2))
  }
} catch (error) {
  console.error(error.code ? usage : error.message)
  process.exitCode = 1
}
