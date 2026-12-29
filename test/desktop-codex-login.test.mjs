import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { stat } from 'node:fs/promises'
import { PassThrough } from 'node:stream'
import { allowedAuthUrl, browserLogin, signIn } from '../desktop/codex-login.mjs'
import { leavingChoice } from '../desktop/policy.mjs'

const callback = 'http://127.0.0.1:1455/auth/callback'
const url =
  'https://auth.openai.com/oauth/authorize?' +
  new URLSearchParams({
    response_type: 'code',
    client_id: 'fixture',
    state: 'example',
    code_challenge_method: 'S256',
    code_challenge: 'example',
    redirect_uri: callback,
  })
test('Codex browser handoff permits an HTTPS authorization URL with one exact local code callback', () => {
  assert.ok(allowedAuthUrl(url))
  assert.ok(allowedAuthUrl(url.replace('127.0.0.1', 'localhost')))
  for (const invalid of [
    null,
    '',
    url.replace('https:', 'http:'),
    url.replace('.com/', '.com.evil/'),
    url.replace('.com/', '.com@evil/'),
    url.replace('/authorize', '/redirect'),
    url.replace('127.0.0.1', 'localhost.evil'),
    url.replace('1455', '99999'),
    url.replace('127.0.0.1', 'localhost%40evil'),
    url.replace('callback', 'auth'),
    url.replace('S256', 'plain'),
    url.replace('state=example', 'state='),
    url + '&redirect_uri=' + encodeURIComponent(callback),
    url + '#fragment',
    url + '\n',
    url + '&x=' + 'a'.repeat(2081),
  ])
    assert.equal(allowedAuthUrl(invalid), false)
})

// A pair of local streams. No executable, network, browser or account.
function server(authUrl = url) {
  const job = new AbortController()
  const writes = []
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough() })
  const send = (frame) => child.stdout.write(JSON.stringify(frame) + '\n')
  const complete = (loginId, success) =>
    send({ method: 'account/login/completed', params: { loginId, success } })
  child.stdin.on('data', (chunk) => {
    const frame = JSON.parse(chunk)
    writes.push(frame)
    const { id, method } = frame
    if (method === 'initialize') queueMicrotask(() => send({ id, result: {} }))
    if (method === 'account/login/start')
      queueMicrotask(() => send({ id, result: { type: 'chatgpt', loginId: 'fixture', authUrl } }))
  })
  child.stdin.on('finish', () => child.emit('close', 0))
  function launch(file, args, options) {
    assert.equal(file, 'native')
    assert.deepEqual(args, ['app-server', '--stdio'])
    assert.deepEqual(options, {
      cwd: 'empty',
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    return child
  }
  const begin = (open) => browserLogin({ file: 'native', cwd: 'empty', open, signal: job.signal, launch })
  return { job, begin, writes, complete, send }
}

test('Login requests only managed ChatGPT, ignores unrelated replies and never handles tokens', async () => {
  const s = server()
  const success = await s.begin(async (raw) => {
    assert.equal(raw, url)
    s.send({ id: 9, method: 'account/chatgptAuthTokens/refresh', params: {} })
    s.complete('wrong', false)
    s.complete('fixture', true)
  })
  assert.equal(success, true)
  assert.deepEqual(
    s.writes.map((x) => x.method),
    ['initialize', 'initialized', 'account/login/start', undefined],
  )
  assert.deepEqual(s.writes[2].params, { type: 'chatgpt' })
  assert.equal(s.writes[3].error.code, -32601)
  assert.equal(JSON.stringify(s.writes).includes(url), false)
})

test('Browser failure, unexpected destinations and switching away cancel the outstanding login', async () => {
  for (const mode of ['failure', 'foreign', 'abort']) {
    const s = server(mode === 'foreign' ? 'https://example.invalid' : url)
    let opened = false
    const task = s.begin(async () => {
      opened = true
      if (mode === 'failure') throw Error('Browser unavailable.')
      s.complete('unrelated', true)
      s.job.abort()
    })
    if (mode === 'failure') await assert.rejects(task, /Browser unavailable/)
    else assert.equal(await task, false)
    assert.equal(opened, mode !== 'foreign')
    assert.deepEqual(s.writes.at(-1), {
      id: 'cancel',
      method: 'account/login/cancel',
      params: { loginId: 'fixture' },
    })
  }
})

test('Sign-in requires current native consent, same executable, no chats and an empty working directory', async () => {
  const job = new AbortController()
  const source = {
    folder: { root: 'project' },
    loadedCheckouts: () => [{ path: 'linked' }, {}],
    win: { isDestroyed: () => false },
    activeConversations: () => 0,
  }
  let answer = 0,
    changed = false,
    cwd
  const prompts = []
  const options = {
    source,
    signal: job.signal,
    find: async (paths, search, binary) => {
      assert.deepEqual(paths, ['project', 'linked'])
      assert.equal(search, undefined)
      return { file: 'native', stamp: binary && changed ? 'changed' : 'original' }
    },
    dialog: {
      showMessageBox: async (win, data) => {
        assert.equal(win, source.win)
        prompts.push(data)
        return { response: answer }
      },
    },
    login: async (config) => {
      assert.equal(config.file, 'native')
      cwd = config.cwd
      assert.equal((await stat(cwd)).isDirectory(), true)
      return true
    },
  }
  assert.equal(await signIn(options), false)
  assert.equal(prompts[0].defaultId, 0)
  assert.equal(prompts[0].cancelId, 0)
  assert.match(prompts[0].detail, /native/)
  answer = 1
  changed = true
  assert.equal(await signIn(options), false)
  changed = false
  source.activeConversations = () => 1
  assert.equal(await signIn(options), false)
  assert.equal(cwd, undefined)
  source.activeConversations = () => 0
  assert.equal(await signIn(options), true)
  await assert.rejects(stat(cwd), { code: 'ENOENT' })
  job.abort()
  assert.equal(await signIn(options), false)
})

test('closing asks only when something would really be lost', () => {
  const left = { working: 0, waiting: 0, unsaved: 0 }
  let answer = 0
  const source = { activeConversations: () => 2, leaving: () => left, win: {} }
  const prompts = []
  const dialog = {
    showMessageBoxSync(win, options) {
      assert.equal(win, source.win)
      assert.equal(options.defaultId, 0)
      assert.equal(options.cancelId, 0)
      prompts.push(options)
      return answer
    },
  }
  assert.equal(leavingChoice([undefined], dialog), 'close')
  assert.equal(leavingChoice([source], dialog), 'close')
  assert.equal(prompts.length, 0, 'open, resting and saved conversations need no question')
  left.unsaved = 1
  assert.equal(leavingChoice([source], dialog), 'stay')
  assert.match(prompts[0].detail, /can’t be saved/)
  assert.deepEqual(prompts[0].buttons, ['Keep open', 'Close now'])
  left.unsaved = 0
  left.waiting = 1
  assert.equal(leavingChoice([source], dialog, true), 'stay')
  assert.deepEqual(prompts[1].buttons, ['Keep open', 'Close and switch'])
  answer = 1
  assert.equal(leavingChoice([source], dialog), 'close')
})
