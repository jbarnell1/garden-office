import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

// Only call with fixed read-only commands. Do not inherit a different Git
// directory, extra configuration or tracing. Never fetch missing objects.
export function gitReader(cwd, timeout = 6000, encoding = 'utf8') {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_ALLOW_PROTOCOL: '',
    GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
  })
  return (args) =>
    run('git', ['--no-pager', '--no-replace-objects', ...args], {
      cwd,
      windowsHide: true,
      encoding,
      env,
      timeout,
      maxBuffer: 4 * 1024 * 1024,
    })
}
