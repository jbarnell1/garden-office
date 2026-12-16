import { realpath } from 'node:fs/promises'
import { basename, delimiter, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { nativeCli } from '../desktop/reader.mjs'
import { digest } from '../observer/events.mjs'

const win = process.platform === 'win32'
const executable = win ? 'codex.exe' : 'codex'
export const absolute = (path) =>
  typeof path === 'string' &&
  isAbsolute(path) &&
  (!win || /^[a-z]:[\\/]/i.test(path)) &&
  !/[\p{Cc}\p{Bidi_Control}]/u.test(path)
const outside = (roots, path) =>
  absolute(path) &&
  roots.every((root) => {
    const part = relative(root, path)
    return isAbsolute(part) || part === '..' || part.startsWith('..' + sep)
  })

// The npm package delegates to a native target in its platform dependency.
// Resolve that file directly, without evaluating package code or .cmd shims.
async function npmTargets(path, roots) {
  const platform = { win32: 'pc-windows-msvc', darwin: 'apple-darwin', linux: 'unknown-linux-musl' }[
    process.platform
  ]
  const cpu = { arm64: 'aarch64', x64: 'x86_64' }[process.arch]
  if (!cpu || !platform) return []
  const launcher = win ? join(dirname(path), 'node_modules/@openai/codex/bin/codex.js') : path
  const script = await realpath(launcher).catch(() => null)
  if (!outside(roots, script) || !script.endsWith(sep + join('@openai/codex/bin/codex.js'))) return []
  const pkg = dirname(dirname(script))
  const target = 'codex-' + process.platform + '-' + process.arch
  return [join(pkg, 'node_modules/@openai', target), join(dirname(pkg), target), pkg].flatMap((root) =>
    ['bin', 'codex'].map((folder) => join(root, 'vendor', cpu + '-' + platform, folder, executable)),
  )
}

// A PATH entry is a candidate for user confirmation, never an authorization.
// Resolve the target and check both paths before changing the child's cwd.
export const findCodex = (paths, search, selected) => findNative('codex', paths, search, selected)
export const findCopilot = (paths, search, selected) => findNative('copilot', paths, search, selected)

async function copilotTargets(path, roots) {
  const pkg = win
    ? join(dirname(path), 'node_modules/@github/copilot')
    : dirname(await realpath(path).catch(() => ''))
  if (!outside(roots, pkg) || !pkg.endsWith(sep + join('@github/copilot'))) return []
  const target = 'copilot-' + process.platform + '-' + process.arch
  return [join(pkg, 'node_modules/@github', target), join(dirname(pkg), target), pkg].map((dir) =>
    join(dir, win ? 'copilot.exe' : 'copilot'),
  )
}

async function findNative(provider, paths, search, selected) {
  const codex = provider === 'codex'
  const executable = provider + (win ? '.exe' : '')
  if (!paths?.length || !paths.every(absolute)) return
  const roots = await Promise.all(paths.map((path) => realpath(path).catch(() => null)))
  if (!roots.every(absolute)) return
  const candidates =
    selected !== undefined
      ? [selected]
      : (search ?? process.env.PATH ?? '')
          .split(delimiter)
          .filter(absolute)
          .map((dir) => join(dir, executable))
  if (codex && selected === undefined && search === undefined && process.platform === 'darwin')
    candidates.push('/Applications/Codex.app/Contents/Resources/codex')
  const forbidden = [...paths, ...roots]
  async function inspect(path) {
    if (!outside(forbidden, path)) return
    const file = await realpath(path).catch(() => null)
    if (!outside(roots, file)) return
    const name = basename(file)
    if (
      name !== executable &&
      !(codex && process.platform === 'darwin' && /^codex-(aarch64|x86_64)-apple-darwin$/.test(name))
    )
      return
    const candidate = await nativeCli(file, name).catch(() => null)
    if (candidate?.binary === file) return { file, stamp: digest(file, candidate.version) }
  }
  for (const path of candidates) {
    const result = await inspect(path)
    if (result) return result
  }
  if (selected !== undefined) return
  for (const path of candidates) {
    if (!outside(forbidden, path)) continue
    for (const target of await (codex ? npmTargets : copilotTargets)(path, forbidden)) {
      const result = await inspect(target)
      if (result) return result
    }
  }
}
