import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkedDirectory, boundedFile, localPath, same } from './hook-file.mjs'

// Deliberately small, explicit runtime closure. No host launcher, UI, network,
// dependencies, user settings or dynamic discovery from the project directory.
const modules = [
  'observer/capture.mjs',
  'observer/record.mjs',
  'observer/events.mjs',
  'observer/project.mjs',
  'observer/return-target.mjs',
  'observer/copilot.mjs',
  'public/host-files.js',
  'public/contracts-identity.js',
]
const folders = ['observer', 'public']
const entry = modules[0]
// Make the selected state root independent of the host process environment.
const bootstrap = Buffer.from(
  "import { fileURLToPath } from 'node:url'\nprocess.env.GARDEN_OFFICE_HOME = fileURLToPath(new URL('../../../',import.meta.url))\n",
)
const home = () => localPath(process.env.GARDEN_OFFICE_HOME || join(homedir(), '.garden-office'))
const folder = (hash) => join(home(), 'hooks', hash)
const pathFor = (hash) => join(folder(hash), entry)

export function pinId(path) {
  const hash = dirname(dirname(path)).split(/[\\/]/).at(-1)
  if (/^[a-f0-9]{64}$/.test(hash) && same(pathFor(hash), path)) return hash
}

export async function snapshot() {
  const files = new Map([['package.json', Buffer.from('{"private":true,"type":"module"}\n')]])
  for (const name of modules) {
    const data = await boundedFile(fileURLToPath(new URL('../' + name, import.meta.url)))
    files.set(name, name === entry ? Buffer.concat([bootstrap, data]) : data)
  }
  const digest = createHash('sha256')
  for (const [name, data] of files) digest.update(JSON.stringify([name, data.length])).update(data)
  const hash = digest.digest('hex')
  return { hash, path: pathFor(hash), files }
}

// Read only the fixed installed files for this Garden home. Never import or
// execute anything from a host configuration while checking the installation.
export async function pinState(hash, expected) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw RangeError()
  try {
    const dir = folder(hash)
    for (const parent of [home(), dirname(dir), dir]) await checkedDirectory(parent, false, true)
    for (const name of folders) await checkedDirectory(join(dir, name), false, true)
    for (const [name, bytes] of expected.files) {
      const data = await boundedFile(join(dir, name), true)
      if (!data.equals(bytes)) return 'drift'
    }
    return hash === expected.hash ? 'current' : 'drift'
  } catch (error) {
    return error.code === 'ENOENT' ? 'missing' : 'unsafe'
  }
}

export async function installPin(expected) {
  const dir = folder(expected.hash)
  if ((await pinState(expected.hash, expected)) === 'current') return
  await checkedDirectory(home(), true, true)
  await checkedDirectory(dirname(dir), true, true)
  try {
    await checkedDirectory(dir, false, true)
    throw Error('A copy already exists with missing or changed files. Inspect it before reinstalling.')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const stage = join(dirname(dir), '.stage-' + randomUUID())
  await mkdir(stage, { mode: 0o700 })
  try {
    for (const name of folders) await mkdir(join(stage, name), { mode: 0o700 })
    for (const [name, data] of expected.files)
      await writeFile(join(stage, name), data, { flag: 'wx', mode: 0o600 })
    await rename(stage, dir)
  } catch (error) {
    await rm(stage, { recursive: true, force: true }).catch(() => {})
    throw error
  }
  if ((await pinState(expected.hash, expected)) !== 'current') throw RangeError()
}
