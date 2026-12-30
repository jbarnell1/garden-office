import { execFileSync } from 'node:child_process'
import { access, copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { desktopId, desktopVerifier, electronVersion, manifest, stageDesktop } from './desktop-payload.mjs'

const desktop = fileURLToPath(new URL('../desktop/', import.meta.url))

export async function packageDesktop({ icon, platform = process.platform, arch = process.arch }) {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 12) || !process.env.npm_execpath)
    throw Error('Build from the npm script using Node.js 22.12 or newer.')
  if (
    platform !== process.platform ||
    !['darwin', 'win32'].includes(platform) ||
    arch !== process.arch ||
    !['arm64', 'x64'].includes(arch)
  )
    throw Error('Use a native arm64 or x64 Node installation on the target platform.')
  await access(icon)
  const temp = await realpath(await mkdtemp(join(tmpdir(), 'garden payload ')))
  try {
    const staging = join(temp, 'app')
    const runtime = join(temp, 'runtime')
    await mkdir(runtime)
    for (const name of ['package.json','package-lock.json'])
      await copyFile(join(desktop,name),join(runtime,name))
    execFileSync(process.execPath,[process.env.npm_execpath,'ci','--ignore-scripts','--no-audit','--no-fund','--prefer-offline'],
      {cwd:runtime,windowsHide:true,stdio:'inherit'})
    const vendor = join(runtime,'node_modules')
    const verify = await desktopVerifier(vendor)
    await stageDesktop(staging,vendor)
    await verify(staging)
    // npm ci replaces its node_modules. Use a clean temporary tools folder
    // so a build never touches dependencies used by a running desktop app.
    const tools = join(temp, 'tools')
    await mkdir(tools)
    for (const name of ['package.json', 'package-lock.json', 'run.mjs'])
      await copyFile(join(desktop, 'packaging', name), join(tools, name))
    execFileSync(
      process.execPath,
      [
        process.env.npm_execpath,
        'ci',
        '--ignore-scripts',
        '--include=dev',
        '--no-audit',
        '--no-fund',
        '--prefer-offline',
      ],
      {
        cwd: tools,
        windowsHide: true,
        stdio: 'inherit',
      },
    )
    const output = join(desktop, 'dist')
    await mkdir(output, { recursive: true })
    // A new directory per build avoids replacing an installed copy or
    // clobbering a previous build someone may still want to inspect.
    const release = await mkdtemp(join(output, platform + '-' + arch + '-'))
    const options = {
      dir: staging,
      out: release,
      name: manifest.productName,
      appBundleId: desktopId,
      appVersion: manifest.version,
      electronVersion,
      platform,
      arch,
      icon,
      asar: false,
      prune: false,
      derefSymlinks: false,
      overwrite: false,
      ...(platform === 'darwin' && { appCategoryType: 'public.app-category.developer-tools' }),
      ...(platform === 'win32' && { win32metadata: { CompanyName: 'Garden Office contributors' } }),
    }
    // Native module files stay locked until the importing process exits on
    // Windows. Finish Packager in a child before removing its toolchain.
    await writeFile(join(tools, 'options.json'), JSON.stringify(options), { flag: 'wx' })
    execFileSync(process.execPath, ['run.mjs'], { cwd: tools, windowsHide: true, stdio: 'inherit' })
    const paths = JSON.parse(await readFile(join(tools, 'paths.json'), 'utf8'))
    if (paths.length !== 1) throw Error('Expected a single native application')
    const [directory] = paths
    const mac = platform === 'darwin'
    const app = join(directory, manifest.productName + (mac ? '.app' : '.exe'))
    const resources = mac ? join(app, 'Contents', 'Resources') : join(directory, 'resources')
    await access(app)
    await verify(join(resources, 'app'))
    return { directory, app, resources, release }
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 })
  }
}
