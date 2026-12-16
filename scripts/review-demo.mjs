import { lstat, mkdtemp, readFile, realpath } from 'node:fs/promises'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gitReader } from '../lib/git.mjs'
import { outsideCheckout, reviewedStories, reviewSite, requireApproval } from '../lib/review-demo.mjs'
import { assembleSite, writeSite } from './site.mjs'

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)))
const git = gitReader(root)
const read = async (...args) => (await git(args)).stdout.trim()

async function run([action, file, approved, ...extra]) {
  if (
    extra.length ||
    !(
      (action === 'template' && (!file || file === 'shelf') && !approved) ||
      (action === 'inspect' && file && !approved) ||
      (action === 'build' && file && approved)
    )
  )
    throw new Error('Use template [shelf], inspect <file> or build <file> <reviewed SHA-256>.')
  const [revision, date] = (await read('log', '-1', '--format=%H %cs')).split(' ')
  if (action === 'template') {
    const fields = {
      revision,
      try: 'landscape',
      question: 'How will the same office feel on opposite coasts?',
      approach: 'Keep the same desks and let each region shape the building and the light.',
      result: 'Switch from Cascadia to New England and look at the window frames.',
    }
    const model =
      file === 'shelf'
        ? {
            version: 2,
            stories: [
              { id: 'coasts', title: 'Regional windows', ...fields },
              {
                id: 'view',
                title: 'A closer view',
                follows: 'coasts',
                revision,
                try: 'window',
                question: 'Where can I see the view?',
                approach: 'Visit the seat beside the glass.',
                result: 'Watch the light from the window seat.',
              },
            ],
          }
        : { version: 1, ...fields }
    console.log(JSON.stringify(model, null, 2))
    return
  }

  const stat = await lstat(file)
  if (!stat.isFile() || stat.size > 65536) throw new Error('Use a small regular JSON file.')
  const location = await realpath(file)
  const parent = dirname(location)
  if (!outsideCheckout(root, parent)) throw new Error('Keep the story and preview outside this checkout.')
  const story = await reviewedStories(await readFile(location, 'utf8'), { revision, date }, async (id) => {
    try {
      await read('merge-base', '--is-ancestor', id, revision)
      const [commit, day] = (await read('log', '-1', '--format=%H %cs', id, '--')).split(' ')
      return { revision: commit, date: day }
    } catch {
      throw new Error('Use commits in the history of this reviewed checkout. Check shallow clones.')
    }
  })
  const tracked = new Set((await read('ls-tree', '-rz', '--name-only', revision, '--', 'public')).split('\0'))
  if (!tracked.has('public/episode.js')) throw new Error('This revision does not support a replay.')
  const check = async () => {
    if (
      (await read('rev-parse', 'HEAD')) !== revision ||
      (await read(
        'diff',
        '--no-ext-diff',
        '--no-textconv',
        '--name-only',
        revision,
        '--',
        'public',
        'scripts',
        'docs',
        'lib',
        'LICENSE',
      ))
    )
      throw new Error('Build from a clean reviewed revision.')
  }
  await check()
  const candidate = reviewSite(await assembleSite(tracked), story)
  await check()
  if (action === 'inspect') {
    console.log(JSON.stringify({ story, files: candidate.output.size, sha256: candidate.digest }, null, 2))
    return
  }
  const files = requireApproval(candidate, approved)
  const dir = await mkdtemp(join(parent, 'office-replay-'))
  await writeSite(pathToFileURL(dir + sep), files)
  console.log(`Local rehearsal ready in ${dir}\nServe only this directory and open #inside.`)
}

run(process.argv.slice(2)).catch((error) => {
  console.error(
    error.code ? 'Check the local Git checkout and the input and output locations.' : error.message,
  )
  process.exitCode = 1
})
