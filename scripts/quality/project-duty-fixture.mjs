import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { digest } from '../../observer/events.mjs'
import { projectDuty } from '../../lib/project-duty.mjs'

export async function projectDutyFixture(t, close) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-duty-'))
  t.after(async () => {
    try {
      await close?.()
    } finally {
      await rm(base, { recursive: true, force: true, maxRetries: 3 })
    }
  })
  const root = join(base, 'repo')
  const home = join(base, 'home')
  const project = digest(root)
  const file = join(home, 'residents', project, 'project-duty.json')
  const clock = { at: 172800000 }
  const open = () => projectDuty(root, project, { home, now: () => clock.at }).request
  const request = open()
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'commit.gpgSign=false',
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=fixture@example.invalid',
        ...args,
      ],
      {
        env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
        cwd: root,
        windowsHide: true,
        encoding: 'utf8',
      },
    ).trim()
  const commit = async (...names) => {
    for (const name of names) await writeFile(join(root, name), 'private content')
    git('add', '--', ...names)
    git('commit', '-qm', 'private message')
    return git('rev-parse', 'HEAD')
  }
  await mkdir(root)
  git('init', '-q', '-b', 'original')
  const initial = await commit('seed.md')
  const start = (focus = 'docs', hours = 1) => request({ action: 'start', focus, hours })
  const act = (action, duty) => request(duty ? { action, version: duty.version } : { action })
  return { root, home, file, clock, git, open, request, start, act, commit, initial }
}
