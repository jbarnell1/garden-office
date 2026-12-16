const { spawn } = require('node:child_process')
const { lstat, open, realpath } = require('node:fs/promises')
const { basename, delimiter, dirname, isAbsolute, join, relative, sep } = require('node:path')

// No PATH lookup or workspace-controlled launch command. The user picks
// one app outside every workspace folder, then confirms both paths.
function local(path) {
  return (
    typeof path === 'string' &&
    isAbsolute(path) &&
    !/^[\\/]{2}/.test(path) &&
    !/[\u0000-\u001f\u007f\u2028-\u202e\u2066-\u2069]/.test(path) &&
    (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(path))
  )
}

function fromUri(uri) {
  if (uri?.scheme !== 'file' || uri.authority || uri.query || uri.fragment || !local(uri.fsPath))
    throw new Error('Local file required')
  return uri.fsPath
}

function contains(folder, path) {
  const part = relative(folder, path)
  return part !== '..' && !part.startsWith('..' + sep) && !isAbsolute(part)
}

async function identify(path, directory = false) {
  const stat = await lstat(path, { bigint: true })
  if (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1n)
    throw new Error('Unexpected file type')
  const fields = [stat.dev, stat.ino, stat.birthtimeNs]
  if (!directory) fields.push(stat.size, stat.mtimeNs, stat.ctimeNs)
  return fields.join(':')
}

async function root(path) {
  const folder = await realpath(path)
  if (!local(folder)) throw new Error('Invalid project')
  return { path, folder, identity: await identify(folder, true) }
}

async function read(path, max, requireAll) {
  const file = await open(path, 'r')
  try {
    const stats = await file.stat()
    if (!stats.isFile() || (requireAll && stats.size > max)) throw new Error('Invalid app file')
    const bytes = Buffer.alloc(max)
    const { bytesRead } = await file.read(bytes, 0, max, 0)
    return bytes.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

const macApp = 'Garden Office.app'
const windowsApp = 'Garden Office.exe'
const macHeaders = new Set(['feedface', 'cefaedfe', 'feedfacf', 'cffaedfe', 'cafebabe', 'cafebabf'])

// Check the expected local package shape. Only a person can decide whether
// they trust its source. Neither a file name nor a magic number proves that.
async function installation(path, roots, platform) {
  const mac = platform === 'darwin'
  if (!mac && platform !== 'win32') throw new Error('Unsupported platform')
  const name = mac ? macApp : windowsApp
  if (!local(path) || basename(path) !== name) throw new Error('Select Garden Office')
  const selected = mac ? path : dirname(path)
  const base = await realpath(selected)
  if (
    !local(base) ||
    roots.some(
      ({ folder, path }) => contains(path, selected) || contains(folder, base) || contains(base, folder),
    )
  )
    throw new Error('Choose an installation outside the workspace')
  const binary = mac ? join(base, 'Contents', 'MacOS', 'Garden Office') : join(base, name)
  const app = join(base, mac ? 'Contents/Resources' : 'resources', 'app')
  // The desktop package is unpacked. An additional archive could shadow
  // the manifest we are about to verify.
  const archive = await lstat(app + '.asar').catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (archive) throw new Error('Unexpected application archive')
  const manifest = join(app, 'package.json')
  const files = [binary, manifest, join(app, 'desktop', 'main.mjs')]
  const identity = await Promise.all(
    files.map(async (file) => {
      if (relative(await realpath(file), file)) throw new Error('Unexpected app link')
      return identify(file)
    }),
  )
  const bytes = await read(binary, 4, false)
  if (mac ? !macHeaders.has(bytes.toString('hex')) : bytes.toString('hex', 0, 2) !== '4d5a')
    throw new Error('Expected a native application')
  const info = JSON.parse((await read(manifest, 65536, true)).toString('utf8'))
  if (
    info.name !== 'garden-office' ||
    info.productName !== 'Garden Office' ||
    info.type !== 'module' ||
    info.main !== 'desktop/main.mjs'
  )
    throw new Error('Unknown app')
  return { path, binary, identity }
}

// Do not pass the editor's Electron/Node startup overrides, terminal
// bindings, account tokens or other unrelated extension-host settings.
function launchEnvironment(roots) {
  const allowed = new Set([
    'USER',
    'HOME',
    'LOGNAME',
    'TMP',
    'TEMP',
    'TMPDIR',
    'LANG',
    'LC_ALL',
    'LC_CTYPE',
    'TZ',
    'SYSTEMROOT',
    'WINDIR',
    'APPDATA',
    'LOCALAPPDATA',
    'SYSTEMDRIVE',
    'PROGRAMFILES',
    'PROGRAMFILES(X86)',
    'PROGRAMDATA',
    'USERPROFILE',
    'USERNAME',
    'HOMEDRIVE',
    'HOMEPATH',
    'PATHEXT',
    'GARDEN_OFFICE_HOME',
    'XDG_CONFIG_HOME',
    'XDG_CACHE_HOME',
    'XDG_DATA_HOME',
    'CODEX_HOME',
    'CLAUDE_CONFIG_DIR',
    'GH_CONFIG_DIR',
  ])
  const env = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (allowed.has(key.toUpperCase())) env[key] = value
    if (key.toUpperCase() === 'PATH')
      env[key] = value
        .split(delimiter)
        .filter(
          (entry) => local(entry) && !roots.some((r) => contains(r.folder, entry) || contains(r.path, entry)),
        )
        .join(delimiter)
  }
  return env
}

function launch(binary, project, roots, run = spawn) {
  return new Promise((resolve, reject) => {
    const child = run(binary, ['--project', project], {
      cwd: dirname(binary),
      detached: true,
      shell: false,
      stdio: 'ignore',
      env: launchEnvironment(roots),
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

module.exports = { fromUri, root, installation, launch, macApp, windowsApp }
