import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findCodex } from '../lib/conversation-codex.mjs'
import { codexRpc, initialize } from '../lib/conversation-codex-rpc.mjs'

// OAuth, the loopback callback and credentials belong to Codex. This desktop
// client can open only a Codex-provided authorization request in the browser.
export function allowedAuthUrl(raw) {
  if (
    typeof raw !== 'string' ||
    raw.length > 2081 ||
    !/^https:\/\/(auth\.openai\.com|chatgpt\.com)\/oauth\/authorize\?/.test(raw) ||
    /[\s\p{Cc}\p{Bidi_Control}"\\#]/u.test(raw)
  )
    return false
  const { searchParams } = new URL(raw)
  const one = (key) => {
    const values = searchParams.getAll(key)
    return values.length === 1 ? values[0] : undefined
  }
  const callback = one('redirect_uri')
  return !!(
    one('state') &&
    one('client_id') &&
    one('response_type') === 'code' &&
    one('code_challenge_method') === 'S256' &&
    one('code_challenge') &&
    /^http:\/\/(127\.0\.0\.1|localhost):[1-9]\d{0,4}\/auth\/callback$/.test(callback) &&
    URL.canParse(callback)
  )
}

export async function browserLogin({ file, cwd, open, signal, launch = spawn }) {
  signal.throwIfAborted()
  const child = launch(file, ['app-server', '--stdio'], {
    cwd,
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  let id,
    settle,
    completed = false
  const result = new Promise((resolve) => {
    settle = resolve
  })
  const rpc = codexRpc(
    child,
    (frame) => {
      if (frame.id != null)
        return rpc.write({ id: frame.id, error: { code: -32601, message: 'Unsupported request.' } })
      if (!id || frame.method !== 'account/login/completed' || frame.params?.loginId !== id) return
      completed = true
      settle(frame.params.success === true && !frame.params.error)
    },
    () => settle(false),
  )
  function cancel() {
    if (id && !completed && !rpc.ended)
      rpc.write({ id: 'cancel', method: 'account/login/cancel', params: { loginId: id } })
    return rpc.stop()
  }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await initialize(rpc)
    const login = await rpc.call('account/login/start', { type: 'chatgpt' })
    if (
      login.type !== 'chatgpt' ||
      typeof login.loginId !== 'string' ||
      !login.loginId ||
      login.loginId.length > 256
    )
      return false
    id = login.loginId
    if (signal.aborted || rpc.ended || !allowedAuthUrl(login.authUrl)) return false
    await Promise.race([open(login.authUrl), result])
    return (await result) && !signal.aborted
  } finally {
    signal.removeEventListener('abort', cancel)
    await cancel()
  }
}

export async function signIn({ source, dialog, open, signal, find = findCodex, login = browserLogin }) {
  if (!source?.folder || signal.aborted) return false
  const info = async (message) => {
    if (!signal.aborted && !source.win.isDestroyed())
      await dialog.showMessageBox(source.win, { type: 'info', message, buttons: ['OK'] })
    return false
  }
  if (source.activeConversations())
    return info('Finish and close your office conversations before changing the Codex account.')
  const paths = () => [
    source.folder.root,
    ...(source.loadedCheckouts() ?? []).map((row) => row.path).filter(Boolean),
  ]
  const cli = await find(paths(), undefined, source.codexBinary)
  if (signal.aborted) return false
  if (!cli)
    return info('Could not find a native Codex CLI. Check your installation and reopen Garden Office.')
  const choice = await dialog.showMessageBox(source.win, {
    type: 'question',
    message: 'Sign in to Codex with ChatGPT?',
    detail:
      'Codex will open your browser and save the account for this installation. This can change the account used by other Codex sessions. Continue only if you trust this program.\n\n' +
      cli.file +
      '\n\nCancel any time from the File menu.',
    buttons: ['Cancel', 'Continue in browser'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  })
  if (choice.response !== 1 || signal.aborted) return false
  const current = await find(paths(), undefined, cli.file)
  if (signal.aborted) return false
  if (current?.file !== cli.file || current.stamp !== cli.stamp || source.activeConversations())
    return info('The Codex installation or office changed. Check it before trying again.')
  // No project config, hooks or conversation are required for account login.
  const cwd = await mkdtemp(join(tmpdir(), 'garden-sign-in-'))
  const timeout = AbortSignal.timeout(5 * 60 * 1000)
  try {
    const ok = await login({ file: cli.file, cwd, open, signal: AbortSignal.any([signal, timeout]) }).catch(
      () => false,
    )
    if (signal.aborted) return false
    if (timeout.aborted) return info('Codex sign-in timed out. Try again when you’re ready.')
    if (!ok) return info('Codex could not confirm sign-in. Check your browser and Codex installation.')
    return true
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 })
  }
}
