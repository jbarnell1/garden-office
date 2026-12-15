// Explicit compatibility check. Never run this as a hook or as part of npm test.
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { hookConfig, readEvents } from './index.mjs'

const host = process.argv[2]
if (!['claude', 'codex'].includes(host) || process.argv.length !== 3) {
  console.error('Usage: node observer/check-host.mjs claude|codex')
  process.exit(1)
}

const home = await mkdtemp(join(tmpdir(), 'garden-host-'))
const project = join(home, 'project')
// No inherited tokens, user settings, proxy credentials or host session hints.
const env = {
  HOME: home,
  USERPROFILE: home,
  APPDATA: join(home, 'roaming'),
  LOCALAPPDATA: join(home, 'local'),
  TMP: home,
  TEMP: home,
  TMPDIR: home,
  CLAUDE_CONFIG_DIR: join(home, '.claude'),
  CODEX_HOME: join(home, '.codex'),
  GARDEN_OFFICE_HOME: join(home, '.garden-office'),
  GARDEN_SEAT: '7',
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  DISABLE_TELEMETRY: '1',
  DISABLE_AUTOUPDATER: '1',
  HTTPS_PROXY: 'http://127.0.0.1:1',
  HTTP_PROXY: 'http://127.0.0.1:1',
}
for (const key of ['SYSTEMROOT', 'WINDIR', 'PATH', 'PATHEXT', 'COMSPEC', 'SystemDrive', 'ProgramFiles']) {
  if (process.env[key]) env[key] = process.env[key]
}
process.env.GARDEN_OFFICE_HOME = env.GARDEN_OFFICE_HOME

function launch(args, rpc = false) {
  return spawn(host, args, {
    env,
    cwd: project,
    timeout: 15000,
    windowsHide: true,
    stdio: rpc ? ['pipe', 'pipe', 'ignore'] : 'ignore',
  })
}

async function waitForExit(child) {
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', resolve)
  })
  if (code !== 0) throw new Error('Host check failed. Verify CLI version and local policy.')
}

async function claude(config) {
  const dir = join(project, '.claude')
  await mkdir(dir)
  await writeFile(join(dir, 'settings.local.json'), JSON.stringify(config))
  await waitForExit(launch(['--init-only', '--setting-sources', 'local', '--strict-mcp-config']))
  let started
  for (let i = 0; i < 20; i++) {
    const events = await readEvents(project)
    started = events.find((e) => e.host === host && e.type === 'start' && e.seat === 7)
    if (started && events.some((e) => e.session === started.session && !e.agent && e.type === 'end')) {
      console.log('Claude Code delivered SessionStart and SessionEnd to the temporary observer on seat 7.')
      return
    }
    await delay(100)
  }
  if (started) {
    console.log(
      'Claude Code delivered SessionStart to the temporary observer on seat 7. SessionEnd was not observed.',
    )
    return
  }
  throw new Error('No start event received. Check local hook support and background process policy.')
}

async function codex(config) {
  // Use an isolated user file. Untrusted project files are skipped. Never grant trust.
  await writeFile(join(env.CODEX_HOME, 'hooks.json'), JSON.stringify(config))
  const child = launch(['app-server', '--stdio'], true)
  const lines = createInterface({ input: child.stdout })
  const send = (msg) => child.stdin.write(JSON.stringify(msg) + '\n')
  child.stdin.on('error', () => child.kill())
  let listing
  lines.on('line', (line) => {
    try {
      const reply = JSON.parse(line)
      if (reply.error) child.stdin.end()
      else if (reply.id === 1) {
        send({ method: 'initialized' })
        send({ id: 2, method: 'hooks/list', params: { cwds: [project] } })
      } else if (reply.id === 2) {
        listing = reply.result?.data?.[0]
        child.stdin.end()
      }
    } catch {
      child.kill()
    }
  })
  send({
    id: 1,
    method: 'initialize',
    params: {
      clientInfo: { name: 'garden_probe', title: 'Garden', version: '0.1.0' },
      capabilities: { experimentalApi: true },
    },
  })
  await waitForExit(child)
  const expected = Object.entries(config.hooks)
  const found = expected.every(([name, groups]) =>
    listing?.hooks?.some(
      (hook) =>
        hook.eventName === name[0].toLowerCase() + name.slice(1) &&
        hook.command === groups[0].hooks[0].command &&
        hook.async &&
        hook.timeoutSec === 3 &&
        hook.trustStatus === 'untrusted',
    ),
  )
  if (!found || listing.errors.length || listing.warnings.length) {
    throw new Error('Could not verify the generated hook list. Check Codex version and local policy.')
  }
  console.log('Codex discovered all ' + expected.length + ' async hooks. Review is required. No hook ran.')
}

try {
  for (const dir of [project, env.CLAUDE_CONFIG_DIR, env.CODEX_HOME, env.APPDATA, env.LOCALAPPDATA]) {
    await mkdir(dir, { mode: 0o700 })
  }
  const config = await hookConfig(project, host)
  if (host === 'claude') await claude(config)
  else await codex(config)
} catch (error) {
  console.error(error.code === 'ENOENT' ? 'Use a native CLI executable on PATH.' : error.message)
  process.exitCode = 1
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 3 })
}
