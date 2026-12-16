// Opt-in smoke with the installed native app-server. Only the child gets a
// blank profile and a synthetic Responses endpoint. Never forward requests.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { findCodex, openCodex } from '../lib/conversation-codex.mjs'
import { isolatedProfile } from './desktop-profile.mjs'

const cli = await findCodex([process.cwd()], undefined, process.argv[2])
if (!cli) throw Error('Specify a trusted native Codex CLI outside this checkout.')
const base = await realpath(await mkdtemp(join(tmpdir(), 'garden-codex-')))
const cwd = join(base, 'Office sample')
const events = []
let session,
  received = 0,
  blocked = 0,
  resumed = false,
  ask = false,
  answered = false,
  unavailable = false
const probe = 'echo GARDEN_CODEX_SAMPLE'
const patch = '*** Begin Patch\n*** Add File: approved.txt\n+SPRING\n*** End Patch'
const sampleFile = join(cwd, 'approved.txt')
let editDenialReply = false
let allowed = false,
  denialReply = false
// A fixed mock response, never a general approval handler. Refuse to proceed
// if the installed host presents another shell, directory or permission.
function verifyProbe(prompt, env) {
  assert.equal(prompt.title, 'Allow this command?')
  const shells =
    process.platform === 'win32'
      ? [
          JSON.stringify(join(env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')) +
            ' -NoProfile -Command',
        ]
      : ['/bin/sh -c', '/bin/zsh -c', '/bin/bash -c', '/usr/bin/bash -c']
  const [folder, command, ...other] = prompt.detail.split('\n')
  assert.equal(folder, 'Folder: ' + cwd)
  const canonical = (text) => (process.platform === 'win32' ? text.toLowerCase() : text)
  assert.ok(
    shells.some((shell) => canonical(command) === canonical('Command: ' + shell + " '" + probe + "'")),
    'Unexpected shell wrapper for the sample echo.',
  )
  assert.ok(other.every((line) => line === 'Environment: "local"' || line.startsWith('Reason: ')))
}
const pixel = {
  mimeType: 'image/png',
  data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
}
let image = false
const host = () => '127.0.0.1:' + server.address().port
const server = createServer(async (req, res) => {
  if (req.headers.host !== host() || !req.url.startsWith('/')) {
    blocked++
    return res.writeHead(403).end()
  }
  if (req.method !== 'POST' || req.url !== '/v1/responses') return res.writeHead(404).end()
  try {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks))
    if (!received)
      ask = body.tools?.some(
        (x) => x.name === 'message_user' && x.tools?.some((y) => y.name === 'request_user_input'),
      )
    const messages = body.input
      .filter((i) => i.role === 'user')
      .flatMap((i) => i.content)
      .map((i) => i.text)
    const action = messages.findLast((t) => t?.startsWith('Sample: '))?.slice(8)
    if (action === 'hello')
      image = body.input.some(
        (item) =>
          item.role === 'user' &&
          item.content.some(
            (x) => x.type === 'input_image' && x.image_url?.startsWith('data:image/png;base64,'),
          ),
      )
    if (
      !['hello', 'question', 'deny', 'allow', 'deny-edit', 'allow-edit', 'wait', 'again', 'resume'].includes(
        action,
      )
    )
      return res.writeHead(400).end()
    if (action === 'resume') resumed = messages.includes('Sample: hello')
    const id = 'resp_' + ++received
    const item = { id: 'msg_' + received, type: 'message', role: 'assistant', content: [] }
    const text = 'Received ' + action
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
    const send = (type, data) =>
      res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n')
    send('response.created', { response: { id, status: 'in_progress' } })
    if (action === 'deny-edit' || action === 'allow-edit') {
      const reply = body.input.find((i) => i.type === 'function_call_output' && i.call_id === action)
      if (!reply) {
        // This local model exposes no separate patch tool. Codex intercepts
        // this literal patch and asks for file approval. Never approve a
        // fallback shell command if a different CLI handles it differently.
        const call = {
          type: 'function_call',
          name: 'exec_command',
          id: 'fc_' + action,
          call_id: action,
          arguments: JSON.stringify({ cmd: "apply_patch <<'PATCH'\n" + patch + '\nPATCH', login: false }),
        }
        send('response.output_item.added', { output_index: 0, item: call })
        send('response.output_item.done', { output_index: 0, item: call })
        send('response.completed', { response: { id, status: 'completed', output: [call] } })
        return res.end()
      }
      if (action === 'deny-edit') {
        editDenialReply = true
        assert.ok(/denied|rejected|declined|cancel/i.test(JSON.stringify(reply.output)))
      }
    }
    if (action === 'deny' || action === 'allow') {
      const reply = body.input.find((i) => i.type === 'function_call_output' && i.call_id === action)
      if (!reply) {
        const call = {
          type: 'function_call',
          name: 'exec_command',
          call_id: action,
          id: 'fc_' + action,
          arguments: JSON.stringify({ cmd: probe, login: false }),
        }
        send('response.output_item.added', { output_index: 0, item: call })
        send('response.output_item.done', { output_index: 0, item: call })
        send('response.completed', { response: { id, status: 'completed', output: [call] } })
        return res.end()
      }
      if (action === 'deny') {
        denialReply = true
        assert.ok(/denied|rejected|declined|cancel/i.test(JSON.stringify(reply.output)))
      } else
        allowed =
          typeof reply.output === 'string' &&
          reply.output.includes('Process exited with code 0') &&
          /Output:\r?\nGARDEN_CODEX_SAMPLE\s*$/.test(reply.output)
    }
    if (action === 'question') {
      const reply = body.input.find((i) => i.type === 'function_call_output' && i.call_id === 'garden')
      if (!reply) {
        const call = {
          type: 'function_call',
          name: 'request_user_input',
          namespace: 'message_user',
          call_id: 'garden',
          id: 'fc_garden',
          arguments: JSON.stringify({
            questions: [
              {
                id: 'finish',
                header: 'Finish',
                question: 'Choose a finish.',
                options: [
                  { label: 'Cedar', description: 'Warm wood' },
                  { label: 'Birch', description: 'Light wood' },
                ],
              },
            ],
          }),
        }
        send('response.output_item.added', { output_index: 0, item: call })
        send('response.output_item.done', { output_index: 0, item: call })
        send('response.completed', { response: { id, status: 'completed', output: [call] } })
        return res.end()
      }
      answered = JSON.stringify(reply.output).includes('Cedar')
      unavailable = reply.output === 'request_user_input is unavailable in Default mode'
    }
    send('response.output_item.added', { output_index: 0, item })
    send('response.output_text.delta', { output_index: 0, content_index: 0, item_id: item.id, delta: text })
    if (action === 'wait') return
    item.content.push({ type: 'output_text', text, annotations: [] })
    send('response.output_item.done', { output_index: 0, item })
    send('response.completed', {
      response: {
        id,
        status: 'completed',
        output: [item],
        usage: { input_tokens: 35, output_tokens: 5, total_tokens: 40 },
      },
    })
    res.end()
  } catch {
    res.destroy()
  }
})
server.on('connect', (_, socket) => {
  blocked++
  socket.destroy()
})
try {
  await mkdir(cwd)
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
  const env = await isolatedProfile(base)
  const origin = 'http://' + host()
  env.HTTP_PROXY = env.HTTPS_PROXY = env.ALL_PROXY = origin
  env.NO_PROXY = '127.0.0.1'
  await mkdir(join(env.CODEX_HOME, 'rules'))
  await writeFile(
    join(env.CODEX_HOME, 'rules', 'default.rules'),
    'prefix_rule(pattern=["echo","GARDEN_CODEX_SAMPLE"],decision="prompt")\n',
    { flag: 'wx', mode: 0o600 },
  )
  await writeFile(
    join(env.CODEX_HOME, 'config.toml'),
    [
      'model_provider = "garden_test"',
      'model = "gpt-5.4"',
      'sandbox_mode = "read-only"',
      'approval_policy = "on-request"',
      'cli_auth_credentials_store = "file"',
      'web_search = "disabled"',
      'chatgpt_base_url = "' + origin + '"',
      'features.plugins = false',
      'features.apps = false',
      'analytics.enabled = false',
      'check_for_update_on_startup = false',
      '[model_providers.garden_test]',
      'name = "Garden loopback fixture"',
      'base_url = "' + origin + '/v1"',
      'wire_api = "responses"',
      'requires_openai_auth = false',
      'request_max_retries = 0',
      'stream_max_retries = 0',
    ].join('\n'),
    { flag: 'wx', mode: 0o600 },
  )
  const signal = AbortSignal.timeout(60000)
  const start = (resumeId) =>
    openCodex(
      { binary: cli.file, stamp: cli.stamp, cwd, signal, resumeId, emit: (event) => events.push(event) },
      (file, args, options) => spawn(file, args, { ...options, env }),
    )
  const wait = async (type) => {
    for (let i = 0; i < 400; i++) {
      const found = events.find((e) => e.type === type)
      if (found) return found
      if (events.some((e) => ['error', 'exit', 'done'].includes(e.type))) break
      await delay(30)
    }
    throw Error(
      'Expected ' +
        type +
        ' after ' +
        events.map((e) => e.type).join(', ') +
        ' (' +
        received +
        ' local requests).',
    )
  }
  const turn = async (action) => {
    events.length = 0
    await session.send('Sample: ' + action, action === 'hello' ? [pixel] : [])
    if (action === 'deny-edit' || action === 'allow-edit') {
      const prompt = await wait('approval')
      assert.equal(prompt.title, 'Allow these file changes?')
      assert.ok(
        prompt.detail === 'add ' + JSON.stringify(sampleFile) + '\nSPRING\n',
        'Expected only the exact sample file addition.',
      )
      assert.deepEqual(await readdir(cwd), [])
      await session.respond(prompt.key, { decision: action === 'deny-edit' ? 'deny' : 'allow' })
    }
    if (action === 'deny' || action === 'allow') {
      const prompt = await wait('approval')
      verifyProbe(prompt, env)
      await session.respond(prompt.key, { decision: action })
    }
    if (action === 'question') {
      const question = await wait('question').catch((error) => {
        if (!unavailable) throw error
      })
      if (question) {
        assert.deepEqual(question.choices, ['Cedar', 'Birch'])
        await session.respond(question.key, { answer: 'Cedar' })
      }
    }
    if (action === 'wait') {
      await wait('text')
      await session.interrupt()
    }
    await wait('done')
    if (action === 'deny' && !denialReply) return
    if (action === 'deny-edit' && !editDenialReply) return
    assert.equal(
      events
        .filter((e) => e.type === 'text')
        .map((e) => e.text)
        .join(''),
      'Received ' + action,
    )
  }
  session = await start()
  const thread = (await wait('ready')).hostId
  await turn('hello')
  assert.ok(image)
  console.log('Verified native startup, a sample image and streaming with the local provider.')
  await turn('deny-edit')
  assert.deepEqual(await readdir(cwd), [])
  await turn('allow-edit')
  assert.deepEqual(await readdir(cwd), ['approved.txt'])
  assert.ok((await lstat(sampleFile)).isFile())
  assert.equal(await readFile(sampleFile, 'utf8'), 'SPRING\n')
  console.log('Verified the declined patch left no file and the approved patch created only approved.txt.')
  await turn('deny')
  await turn('allow')
  assert.ok(allowed)
  console.log('Verified denial and one-time permission for the fixed sample echo.')
  if (ask) {
    await turn('question')
    if (unavailable)
      console.log('This Codex version limits questions in Default mode. See the protocol tests.')
    else {
      assert.ok(answered)
      console.log('Verified a question and its answer through the installed Codex.')
    }
  }
  await turn('wait')
  await turn('again')
  console.log('Verified interruption and a new turn in the same thread.')
  await session.close()
  events.length = 0
  session = await start(thread)
  assert.equal((await wait('ready')).hostId, thread)
  const history = events.find((e) => e.type === 'history')?.messages
  if (history) assert.ok(history.some((m) => m.type === 'text' && m.text === 'Received again'))
  await turn('resume')
  const usage = events.find((e) => e.type === 'usage')
  if (usage) assert.equal(usage.tokens, 40)
  if (history && usage)
    console.log('Verified recent message summaries and context usage from the last response.')
  assert.ok(resumed)
  assert.equal(received, (ask ? 6 : 4) + 6 + Number(denialReply) + Number(editDenialReply))
  if (blocked) console.log('Refused ' + blocked + ' unrelated outbound connection attempts from the CLI.')
  console.log('Verified native thread resume with synthetic history and no forwarded requests.')
} finally {
  await session?.close()
  server.closeAllConnections()
  await new Promise((ok) => server.close(ok))
  await rm(base, { recursive: true, force: true, maxRetries: 4 })
}
