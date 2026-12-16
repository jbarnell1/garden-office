import { createHash } from 'node:crypto'
import { isAbsolute, relative } from 'node:path'

const keys = ['version', 'revision', 'question', 'approach', 'result', 'try']
const choices = ['worktrees', 'landscape', 'shortcuts']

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
  if (!choices.includes(value.try)) throw new Error('Choose worktrees, landscape or shortcuts.')
  const captions = {}
  for (const key of ['question', 'approach', 'result']) {
    const line = value[key]
    if (
      typeof line !== 'string' ||
      !line.trim() ||
      line.trim() !== line ||
      line.length > 110 ||
      !/^[\p{L}\p{N}\p{M} .,?!’'"“”()–—-]+$/u.test(line) ||
      /[\p{L}\p{N}]\.[\p{L}]{2}/u.test(line)
    )
      throw new Error(`Use one short line of plain text for ${key} (up to 110 characters).`)
    captions[key] = line
  }
  return { revision, date, ...captions, try: value.try }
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
