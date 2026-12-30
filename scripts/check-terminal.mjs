// A real local PTY with an empty working folder and a non-interactive
// throwaway shell. No user shell startup files, repositories or providers.
import assert from 'node:assert/strict'
import { mkdtemp, rm, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { terminalBroker } from '../desktop/terminals.mjs'
import { identifyFolder } from '../desktop/projects.mjs'
import { nativePty } from '../desktop/terminal-native.mjs'

const pty = nativePty()
assert.ok(pty, 'No PTY driver. Install desktop dependencies first.')
const folder = await identifyFolder(await mkdtemp(join(await realpath(tmpdir()), 'garden-shell-check-')))
const windows = process.platform === 'win32'
const profile = () =>
  windows
    ? { executable: join(process.env.SystemRoot, 'System32', 'cmd.exe'), args: ['/d', '/q'] }
    : { executable: '/bin/sh', args: [] }
const broker = terminalBroker({ profile, dialog: { showMessageBoxSync: () => 1 } })
let text = '',
  resolve
const done = new Promise((res) => {
  resolve = res
})
const win = {
  isDestroyed: () => false,
  isFocused: () => true,
  webContents: {
    getURL: () => '',
    send: (_, page, msg) => {
      if (msg.data) {
        text += msg.data
        void call('ack', { id: msg.id, count: msg.data.length })
      }
      if (msg.exitCode !== undefined) resolve(msg.exitCode)
    },
  },
}
const call = (act, req) => broker.handle({ folder, win, studio: 1, allows: () => true }, act, req, () => true)
const timer = setTimeout(() => resolve(-1), 20000)
try {
  const { pane, error } = await call('create', { folder: '', cols: 90, rows: 20 })
  assert.ok(pane, error)
  const { id } = pane
  assert.equal(await call('attach', { id }), true)
  await call('resize', { id, rows: 24, cols: 100 })
  assert.ok(
    await call('input', {
      id,
      data: windows
        ? 'echo garden-%COMPUTERNAME:~0,0%ready\rexit 0\r'
        : "printf 'garden-%s\\n' ready\rexit 0\r",
    }),
  )
  assert.equal(await done, 0)
  assert.match(text, /garden-ready/)
  console.log('Local PTY passed creation, attach, resize, input, output, acknowledgement and exit.')
} finally {
  clearTimeout(timer)
  broker.dispose(win)
  await rm(folder.root, { recursive: true, force: true, maxRetries: 3 })
}
