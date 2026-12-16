import { hookFiles } from '../public/host-files.js'
import { realpath } from 'node:fs/promises'
import { digest } from './events.mjs'
import { workflowMemory } from '../lib/workflow.mjs'
import { checkIn } from '../lib/checkin.mjs'
import { parseArgs } from 'node:util'
import { clearUpdates } from './status.mjs'
import { hookConfig, clearEvents } from './index.mjs'
import { manage } from './install.mjs'
import { maxFolders } from './project.mjs'

const usage = [
  'node observer/setup.mjs --project <directory> (--host claude [--interrupt] | --host codex|copilot | --clear)',
  'node observer/setup.mjs --host claude|codex --project <directory> (--install [--pin] | --uninstall)',
  'node observer/setup.mjs --host claude|codex --user (--install --allow <absolute folder> [--allow ...] | --uninstall)',
  'Install/uninstall preview a private diff. Add --apply <review token> only after reading it. See docs/HOOKS.md.',
].join('\n')
try {
  const { values, tokens } = parseArgs({
    tokens: true,
    options: {
      project: { type: 'string' },
      host: { type: 'string' },
      interrupt: { type: 'boolean' },
      clear: { type: 'boolean' },
      install: { type: 'boolean' },
      uninstall: { type: 'boolean' },
      pin: { type: 'boolean' },
      user: { type: 'boolean' },
      allow: { type: 'string', multiple: true },
      apply: { type: 'string' },
      help: { type: 'boolean' },
    },
  })
  const { user, project, allow = [], host, install, uninstall, interrupt, pin, clear, apply } = values
  if (
    tokens.filter((token) => token.name !== 'allow').length !==
      Object.keys(values).filter((key) => key !== 'allow').length ||
    (interrupt && host !== 'claude')
  )
    throw Error(usage)
  if (values.help) console.log(usage)
  else if (install || uninstall || user || pin || values.allow || apply !== undefined) {
    if (
      Boolean(install) === Boolean(uninstall) ||
      clear ||
      !['claude', 'codex'].includes(host) ||
      (uninstall && (pin || interrupt || allow.length)) ||
      (user
        ? project !== undefined || (install && (!allow.length || allow.length > maxFolders))
        : !project || allow.length) ||
      (apply !== undefined && !/^[a-f0-9]{64}$/.test(apply))
    )
      throw Error(usage)
    console.log(await manage(values))
  } else if (!project || Boolean(clear) === Boolean(host)) throw Error(usage)
  else if (clear) {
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
  console.error(
    error.code?.startsWith('ERR_PARSE_ARGS')
      ? usage
      : error.code || error instanceof RangeError
        ? 'Unable to access safe local paths. Review folder ownership, links and JSON settings. See docs/HOOKS.md.'
        : error.message,
  )
  process.exitCode = 1
}
