import { nativeCli, displayable, stamp } from '../lib/native-cli.mjs'
import { inspectCodex } from '../lib/codex-client.mjs'
import { identifyFolder, sameFolder } from './projects.mjs'

const win = process.platform === 'win32'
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
