import { parseArgs } from 'node:util'
import { diagnose, describe } from '../lib/doctor.mjs'
import { hookFiles } from '../public/host-files.js'

const usage = [
  'node observer/doctor.mjs --project <directory> [--host claude|codex|copilot] [--linked] [--check-files] [--json]',
  'Read recent local hook signals. No host launches, writes or live registration checks.',
  '--linked       Include worktrees already connected in Garden Office.',
  '--check-files  Read local project hook files to compare them with the current preview.',
  '--json         Print a path-free report. See docs/DOCTOR.md.',
].join('\n')

async function main() {
  let values
  try {
    const parsed = parseArgs({
      tokens: true,
      options: {
        project: { type: 'string' },
        host: { type: 'string' },
        linked: { type: 'boolean' },
        'check-files': { type: 'boolean' },
        json: { type: 'boolean' },
        help: { type: 'boolean' },
      },
    })
    values = parsed.values
    if (values.help) return console.log(usage)
    if (
      !values.project ||
      (values.host !== undefined && !Object.hasOwn(hookFiles, values.host)) ||
      parsed.tokens.length !== Object.keys(values).length
    )
      throw RangeError()
  } catch {
    console.error(usage)
    process.exitCode = 2
    return
  }
  try {
    const report = await diagnose({
      project: values.project,
      host: values.host,
      linked: values.linked,
      checkFiles: values['check-files'],
    })
    console.log(values.json ? JSON.stringify(report) : describe(report))
  } catch {
    console.error(
      'Cannot check this project. Choose an existing local folder and an absolute GARDEN_OFFICE_HOME if set.',
    )
    process.exitCode = 1
  }
}
await main()
