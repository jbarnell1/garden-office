import { isAbsolute, resolve } from 'node:path'

// Only flags on the launch command opt a project into the Codex reader.
// Later folder picker selections have no inherited reader or account access.
export function projectOptions(args) {
  function value(key) {
    const i = args.indexOf(key)
    if (i < 0) return
    const v = args[i + 1]
    if (!v?.trim() || v.startsWith('--') || args.lastIndexOf(key) !== i)
      throw new RangeError('Expected one path after ' + key)
    return v
  }
  const folder = value('--project')
  const projectPath = folder && resolve(folder)
  const binary = value('--codex')
  const limits = args.includes('--codex-limits')
  if (!binary && !limits) return { projectPath }
  if (!projectPath || !binary || !isAbsolute(binary))
    throw new RangeError('Specify --project <folder> and --codex <absolute executable path>.')
  return { projectPath, codex: { binary, limits } }
}
