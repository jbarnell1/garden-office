// Kept under this separate lockfile so browser/server users and desktop
// development launches never need the packaging toolchain.
import { readFile, writeFile } from 'node:fs/promises'
import { packager } from '@electron/packager'

const readJSON = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'))
const options = await readJSON('./options.json')
const checksums = await readJSON('./node_modules/electron/checksums.json')
const { electronVersion, platform, arch } = options
if (!checksums[`electron-v${electronVersion}-${platform}-${arch}.zip`])
  throw Error('The desktop and packaging lockfiles must pin the same Electron version.')
const paths = await packager({ ...options, download: { checksums } })
await writeFile(new URL('./paths.json', import.meta.url), JSON.stringify(paths), { flag: 'wx' })
