import { constants } from 'node:fs'
import { access, open, realpath, stat } from 'node:fs/promises'
import { basename, isAbsolute } from 'node:path'
const win = process.platform === 'win32'
const name = win ? 'codex.exe' : 'codex'
export const displayable = (path) =>
  isAbsolute(path) && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(path)

export async function stamp(binary) {
  const file = await stat(binary, { bigint: true })
  if (!file.isFile()) throw Error('Expected a file')
  return [file.dev, file.ino, file.size, file.mtimeNs, file.ctimeNs].join('/')
}

// Catch accidental selection of a wrapper or the desktop app. This checks
// file type, not provenance. The person choosing the CLI must trust its path.
export async function nativeCli(path, expected = name) {
  if (!displayable(path)) throw Error('Invalid selection')
  const binary = await realpath(path)
  const leaf = basename(binary)
  if (!displayable(binary) || leaf !== expected) throw Error('Select the native executable')
  const version = await stamp(binary)
  await access(binary, constants.X_OK)
  const file = await open(binary, 'r')
  try {
    const header = Buffer.alloc(4)
    const { bytesRead } = await file.read(header, 0, 4, 0)
    const magic = header.readUInt32BE()
    const native = win
      ? header.readUInt16BE() === 0x4d5a
      : process.platform === 'darwin'
        ? [0xcffaedfe, 0xfeedfacf, 0xcafebabe, 0xcafebabf].includes(magic)
        : magic === 0x7f454c46
    if (bytesRead !== 4 || !native) throw Error('Expected a native binary')
  } finally {
    await file.close()
  }
  return { binary, version }
}
