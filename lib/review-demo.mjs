import { createHash } from 'node:crypto'
import { isAbsolute, relative } from 'node:path'

const keys = ['version', 'revision', 'question', 'approach', 'result', 'try']
const choices = ['worktrees', 'landscape', 'shortcuts', 'none', 'portrait', 'records', 'window']

// Parse one reviewed document. No links, room names, people or executable
// actions can be supplied. Human review is still required for the prose.
export function reviewedEpisode(input, { revision, date }) {
  let value
  try {
    value = JSON.parse(input.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('Expected a UTF-8 replay document.')
  }
  if (
    !value ||
    typeof value !== 'object' ||
    Object.keys(value).length !== keys.length ||
    !keys.every((key) => Object.hasOwn(value, key)) ||
    value.version !== 1
  )
    throw new Error('Expected the six fields from the version 1 template.')
  if (!/^[a-f0-9]{40}$/.test(revision) || value.revision !== revision)
    throw new Error('Review the story against this exact checkout revision.')
  if (!choices.includes(value.try)) throw new Error('Choose a replay action from the documented list.')
  const captions = {}
  for (const key of ['question', 'approach', 'result']) captions[key] = plain(value[key], key, 110)
  return { revision, date, ...captions, try: value.try }
}

function plain(line, key, max) {
  if (
    typeof line !== 'string' ||
    !line ||
    line.trim() !== line ||
    line.length > max ||
    !/^[\p{L}\p{N}\p{M} .,?!’'"“”()–—-]+$/u.test(line) ||
    /[\p{L}\p{N}]\.[\p{L}]{2}/u.test(line)
  )
    throw new Error(`Use one short line of plain text for ${key} (up to ${max} characters).`)
  return line
}

// A shelf keeps historical captions paired with the commit that was
// reviewed. Later follow-ups point back without rewriting earlier digests.
export async function reviewedStories(input, head, stamp) {
  let value
  try {
    value = JSON.parse(input.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('Expected a UTF-8 replay document.')
  }
  if (value?.version !== 2) return reviewedEpisode(input, head)
  const list = value.stories
  if (Object.keys(value).length !== 2 || !Array.isArray(list) || !list.length || list.length > 32)
    throw new Error('Provide a version 2 shelf with 1 to 32 stories.')
  const seen = new Set()
  const followed = new Set()
  const stories = []
  for (const item of list) {
    if (!item || typeof item !== 'object' || Object.hasOwn(item, 'version'))
      throw new Error('Expected a story.')
    const { id, title, follows, ...rest } = item
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(id) || seen.has(id))
      throw new Error(
        'Use a unique story id of 1 to 32 lowercase letters, digits or dashes, starting with a letter.',
      )
    if (follows !== undefined && (!seen.has(follows) || followed.has(follows)))
      throw new Error('Follow an earlier story that has no follow-up yet.')
    if (typeof rest.revision !== 'string' || !/^[a-f0-9]{40}$/.test(rest.revision))
      throw new Error('Expected a full commit ID.')
    const source = rest.revision === head.revision ? head : await stamp(rest.revision)
    const row = {
      id,
      title: plain(title, 'title', 56),
      ...reviewedEpisode(JSON.stringify({ version: 1, ...rest }), source),
      ...(follows && { follows }),
    }
    const sha256 = createHash('sha256').update(JSON.stringify(row)).digest('hex')
    stories.push({ ...row, sha256 })
    seen.add(id)
    if (follows) followed.add(follows)
  }
  const [first, ...more] = stories
  return { ...first, buildRevision: head.revision, more }
}

export function outsideCheckout(root, folder) {
  const rel = relative(root, folder)
  return isAbsolute(rel) || rel.split(/[\\/]/)[0] === '..'
}

// Include path boundaries and byte hashes. Never hash a re-read of a
// directory that could have changed between approval and output.
export function reviewSite(files, story) {
  const output = new Map(files)
  output.set('episode.js', Buffer.from(`export const episode = ${JSON.stringify(story)}\n`))
  const index = [...output.keys()]
    .sort()
    .map((path) => [path, createHash('sha256').update(output.get(path)).digest('hex')])
  const digest = createHash('sha256').update(JSON.stringify(index)).digest('hex')
  return { output, digest }
}

export function requireApproval(candidate, approved) {
  if (!/^[a-f0-9]{64}$/.test(approved || '') || approved !== candidate.digest)
    throw new Error('The reviewed SHA-256 is missing or changed. Review the complete build again.')
  return candidate.output
}
