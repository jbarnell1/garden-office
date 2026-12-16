import { constants } from 'node:fs'
import { access, open, realpath, stat } from 'node:fs/promises'
import { basename, isAbsolute } from 'node:path'
import { inspectCodex } from '../lib/codex-client.mjs'
import { identifyFolder, sameFolder } from './projects.mjs'

const win = process.platform === 'win32'
const name = win ? 'codex.exe' : 'codex'
const displayable = (path) =>
  isAbsolute(path) && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(path)

async function stamp(binary) {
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

async function verifyProject(folder) {
  if (!sameFolder(folder, await identifyFolder(folder.root))) throw Error('Project changed')
}

async function verifyFile({ binary, version }) {
  if ((await stamp(binary)) !== version) throw Error('CLI changed')
}

function guardedInspection(folder, selected, inspect) {
  return async (binary, roots, limits, signal) => {
    if (binary !== selected.binary) throw Error('Unexpected CLI')
    await verifyProject(folder)
    await verifyFile(selected)
    signal?.throwIfAborted()
    return inspect(binary, roots, limits, signal)
  }
}

export function readerMenu({ dialog, initial, inspect = inspectCodex }) {
  // Remember only the confirmed CLI for the run, never a grant or limits.
  let previous
  async function choose(winHandle) {
    const result = await dialog.showOpenDialog(winHandle, {
      title: 'Choose the trusted Codex command-line program',
      properties: ['openFile'],
      ...(win && { filters: [{ name: 'Codex CLI', extensions: ['exe'] }] }),
    })
    if (result.canceled || result.filePaths.length !== 1) return
    return nativeCli(result.filePaths[0])
  }
  return async function configure({ win: parent, folder, resolveChat }, current, reopen) {
    if (!folder || !current() || !displayable(folder.root)) return false
    const connected = !!resolveChat
    let selected
    if (!connected) {
      // A launch flag can suggest a CLI, never authorize the next office.
      if (!previous && initial) {
        previous = await nativeCli(initial).catch(() => undefined)
        initial = undefined
      }
      if (previous)
        await verifyFile(previous).catch(() => {
          previous = undefined
        })
      if (!current()) return false
      selected = previous ?? (await choose(parent))
      if (!selected) return false
    }
    while (current()) {
      const result = await dialog.showMessageBox(parent, {
        type: 'question',
        message: connected ? 'Disconnect the Codex reader?' : 'Connect Codex for this visit?',
        detail: connected
          ? 'The office will reopen without chat or account readings. Codex and your activity hooks will keep running.'
          : `The office will reopen and run this program to read recent chat metadata and hook registrations for this project and connected worktrees. Only continue if you trust this installation.\n\nProject\n${folder.root}\n\nCodex CLI\n${selected.binary}`,
        buttons: connected ? ['Cancel', 'Disconnect'] : ['Cancel', 'Connect', 'Choose another…'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        ...(!connected && {
          checkboxLabel: 'Include shared limits (contacts OpenAI via Codex)',
          checkboxChecked: false,
        }),
      })
      if (!current()) return false
      if (!connected && result.response === 2) {
        selected = await choose(parent)
        if (!selected) return false
        continue
      }
      if (result.response !== 1) return false
      await verifyProject(folder)
      if (connected) {
        if (!current()) return false
        if ((await reopen({})) === false) return false
        return true
      }
      await verifyFile(selected)
      if (!current()) return false
      const opened = await reopen({
        codex: {
          binary: selected.binary,
          limits: result.checkboxChecked === true,
          inspect: guardedInspection(folder, selected, inspect),
        },
      })
      if (opened === false) return false
      previous = selected
      return true
    }
    return false
  }
}
