import { isOpaque } from './contracts-identity.js'
// Shared by the preview and server. Only render literal, unambiguous local refs.
function safeRef(ref) {
  return (
    typeof ref === 'string' &&
    /^[A-Za-z0-9_][A-Za-z0-9_./-]{0,159}$/.test(ref) &&
    !ref.includes('..') &&
    !ref.endsWith('.') &&
    ref.toUpperCase() !== 'HEAD' &&
    ref.split('/').every((part) => part && !part.startsWith('.') && !part.endsWith('.lock'))
  )
}

export function branchBases(data) {
  if (
    data?.status !== 'ok' ||
    typeof data.digest !== 'string' ||
    !isOpaque(data.digest) ||
    !Array.isArray(data.bases)
  )
    return []
  const seen = new Set()
  for (const row of data.bases) {
    if (
      !safeRef(row?.ref) ||
      typeof row.head !== 'string' ||
      !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(row.head) ||
      /^0+$/.test(row.head) ||
      row.head.length !== data.bases[0].head.length ||
      seen.has(row.ref.toLowerCase())
    )
      return []
    seen.add(row.ref.toLowerCase())
  }
  return data.bases
}

export function branchStep(data, base, branch) {
  if (typeof branch !== 'string' || branch.length > 47 || !/^garden\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branch))
    return
  const suffix = branch.slice('garden/'.length)
  if (/^(?:aux|con|prn|nul|com[1-9]|lpt[1-9])$/.test(suffix)) return
  const bases = branchBases(data)
  const selected = bases.find((row) => row.ref === base)
  if (
    !selected ||
    bases.some(({ ref }) => {
      const existing = ref.toLowerCase()
      return existing === 'garden' || existing === branch || existing.startsWith(branch + '/')
    })
  )
    return

  const text = [
    'Prepare one local Git worktree only. Follow your normal permissions and required approvals.',
    'Recheck that local branch "refs/heads/' +
      base +
      '" still points to ' +
      selected.head +
      '. Use that exact commit for the new branch "' +
      branch +
      '".',
    'Use folder "garden-' +
      suffix +
      '" in the worktree location required by policy, otherwise beside the current checkout if permitted.',
    'Stop if the branch or destination already exists, anything changed, policy conflicts or you are unsure.',
    'Never force, replace or delete anything. Leave the current checkout untouched. Do not start work, commit, push or publish.',
    'Report the full path, branch and commit, then stop.',
  ].join('\n')
  return { expected: data.digest, base, branch, text }
}
