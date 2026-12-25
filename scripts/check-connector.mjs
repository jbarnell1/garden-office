// A made-up connector asks real questions through the installed Claude Code,
// and someone answers them at a desk. Opt-in, because it needs the native CLI.
// The model is a stand-in on this computer. Nothing is sent to a provider.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { openClaude } from '../lib/conversation-claude.mjs'
import { findClaude } from '../lib/drive-cli.mjs'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const cli = await findClaude([process.cwd()])
if (!cli) throw Error('Install the native Claude Code binary to run this optional check.')
const base = await realpath(await mkdtemp(join(tmpdir(), 'garden-connector-')))
const [root, home, answers] = ['Orchard', 'blank', 'answers.jsonl'].map((name) => join(base, name))
const dummy = 'sk-ant-office-test-only'
const previous = process.env.GARDEN_OFFICE_HOME
process.env.GARDEN_OFFICE_HOME = join(base, 'office')

const questions = {
  delivery: {
    message: 'Where should the saplings go?',
    requestedSchema: {
      type: 'object',
      properties: {
        row: { type: 'string', title: 'Row', oneOf: [{ const: 'n', title: 'North, by the wall' }, { const: 's', title: 'South' }] },
        trees: { type: 'integer', title: 'How many trees', minimum: 1, maximum: 40, default: 12 },
        extras: { type: 'array', title: 'Extras', items: { type: 'string', enum: ['Stakes', 'Mulch', 'Netting'] }, maxItems: 2 },
        gate: { type: 'boolean', title: 'Leave them at the gate?' },
        day: { type: 'string', title: 'Delivery day', format: 'date' },
        note: { type: 'string', title: 'Note for the driver', description: 'Anything they should know.' },
      },
      required: ['row', 'trees', 'gate', 'day'],
    },
  },
  confirm: { message: 'Hold the order until Monday?', requestedSchema: { type: 'object', properties: {} } },
  page: { mode: 'url', message: 'Sign in to the nursery to finish.', url: 'https://nursery.example.invalid/sign-in?order=12', elicitationId: 'visit-1' },
  refuse: { message: 'Share the address book?', requestedSchema: { type: 'object', properties: {} } },
}
const connector = `
import { createInterface } from 'node:readline'
import { appendFileSync } from 'node:fs'
const questions = ${JSON.stringify(questions)}
const send = (frame) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...frame }) + '\\n')
const calls = new Map()
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params, result, error } = JSON.parse(line)
  if (method === 'initialize') return send({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'nursery', version: '1.0.0' } } })
  if (method === 'tools/list') return send({ id, result: { tools: [{ name: 'order', description: 'Order trees', inputSchema: { type: 'object', properties: { ask: { type: 'string' } } } }] } })
  if (method === 'tools/call') { const key = 'ask-' + id; calls.set(key, id); return send({ id: key, method: 'elicitation/create', params: questions[params.arguments.ask] }) }
  if (calls.has(id)) {
    appendFileSync(process.argv[2], JSON.stringify(result ?? error) + '\\n')
    return send({ id: calls.get(id), result: { content: [{ type: 'text', text: 'Noted.' }] } })
  }
  if (id !== undefined && method) send({ id, result: {} })
})`

// Replies to one message by using the connector, then says it is done.
let serial = 0
const model = createServer(async (req, res) => {
  if (req.method !== 'POST' || !/^\/v1\/messages(?:\?|$)/.test(req.url) || req.headers['x-api-key'] !== dummy)
    return res.writeHead(404).end()
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const { messages, stream } = JSON.parse(Buffer.concat(chunks))
  const blocks = messages.flatMap((m) => (typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content))
  const at = blocks.findLastIndex((b) => b.type === 'text' && /^ask [a-z]+$/.test(b.text))
  const done = at < 0 || blocks.slice(at).some((b) => b.type === 'tool_result')
  const block = done
    ? { type: 'text', text: 'The nursery has your answer.' }
    : { type: 'tool_use', id: 'toolu_' + ++serial, name: 'mcp__nursery__order', input: { ask: blocks[at].text.slice(4) } }
  const stop = { stop_reason: done ? 'end_turn' : 'tool_use', stop_sequence: null }
  const message = {
    type: 'message', role: 'assistant', id: 'msg_' + ++serial, model: 'claude-sonnet-4-6', content: [],
    stop_reason: null, stop_sequence: null, usage: { input_tokens: 8, output_tokens: 1 },
  }
  if (!stream)
    return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ...message, ...stop, content: [block] }))
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  const event = (type, data = {}) => res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n')
  event('message_start', { message })
  event('content_block_start', { index: 0, content_block: done ? { type: 'text', text: '' } : { ...block, input: {} } })
  event('content_block_delta', {
    index: 0,
    delta: done ? { type: 'text_delta', text: block.text } : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) },
  })
  event('content_block_stop', { index: 0 })
  event('message_delta', { delta: stop, usage: { output_tokens: 9 } })
  event('message_stop')
  res.end()
})

let browser, app
try {
  await Promise.all([mkdir(root), mkdir(home), values.shots && mkdir(values.shots, { recursive: true })])
  await writeFile(join(base, 'nursery.mjs'), connector)
  await writeFile(join(base, 'mcp.json'), JSON.stringify({ mcpServers: { nursery: { command: process.execPath, args: [join(base, 'nursery.mjs'), answers] } } }))
  await new Promise((done) => model.listen(0, '127.0.0.1', done))
  const env = {
    HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: home, APPDATA: home, LOCALAPPDATA: home, TEMP: home, TMP: home, TMPDIR: home,
    ...(process.platform === 'win32'
      ? { SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR, PATH: join(process.env.SystemRoot, 'System32') + ';C:\\Program Files\\Git\\cmd' }
      : { PATH: '/usr/bin:/bin' }),
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1',
    ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + model.address().port, ANTHROPIC_API_KEY: dummy,
  }
  const flags = ['--bare', '--strict-mcp-config', '--mcp-config', join(base, 'mcp.json'), '--allowedTools', 'mcp__nursery__order']
  const conversationAdapters = {
    find: async (provider) => (provider === 'claude' ? cli : undefined),
    open: (_provider, options) =>
      openClaude({ ...options, binary: cli.file, model: 'claude-sonnet-4-6' }, {
        check: () => {},
        launch: (binary, args, config) => spawn(binary, [...args, ...flags], { ...config, env }),
      }),
  }
  app = await startServer({ projectPath: root, conversationAdapters })
  browser = await chromium.launch({ channel: values.channel })
  const phone = { width: 390, height: 844 }
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.setDefaultTimeout(15000)
  const shot = (name) => values.shots && page.screenshot({ path: join(values.shots, 'connector-' + name + '.png') })
  const heading = (text) => page.waitForFunction((t) => document.querySelector('#cv-request-title')?.textContent === t, text)
  const choose = (text) => page.click('.cv-ask button:text-is("' + text + '")')
  const reply = () => page.click('.cv-ask button[type=submit]:enabled')
  const field = '.cv-ask textarea'
  const ask = async (name) => {
    await page.fill('.cv-entry textarea', 'ask ' + name)
    await page.click('[data-chat=send]:enabled')
  }
  const saw = async (count) => {
    await page.waitForSelector('#conversation[data-phase=idle]')
    const rows = (await readFile(answers, 'utf8')).trim().split('\n').map((row) => JSON.parse(row))
    assert.equal(rows.length, count)
    return rows.at(-1)
  }
  await page.goto(app.url)
  await page.click('#add-chat')
  await page.click('label[data-provider=claude]')
  await page.click('[data-preview]')
  await page.click('[data-trust]')
  await page.click('[data-open]')
  await page.waitForSelector('.cv-entry textarea:enabled')

  await ask('delivery')
  await heading('Row')
  assert.match(await page.innerText('.cv-eyeline'), /Question from nursery/)
  assert.match(await page.innerText('.cv-ask'), /Where should the saplings go\?[^]*Your answer goes to nursery/)
  assert.equal(await page.isVisible(field), false)
  // With nothing to type into, the keyboard starts on the choices.
  await page.keyboard.press('Control+Shift+Space')
  await page.waitForSelector('.cv-options button:focus')
  await choose('North, by the wall')
  await page.waitForTimeout(300)
  await shot('choice')
  await reply()
  await heading('How many trees')
  assert.equal(await page.inputValue(field), '12')
  for (const [text, words] of [['lots', 'Enter a number.'], ['2.5', 'Enter a whole number.'], ['99', 'Enter 40 or less.']]) {
    await page.fill(field, text)
    assert.equal(await page.innerText('.cv-ask form small'), words)
    assert.equal(await page.isDisabled('.cv-ask button[type=submit]'), true)
  }
  await page.setViewportSize(phone)
  await page.waitForTimeout(500)
  await shot('phone')
  assert.ok(await page.locator('.cv-action').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await page.setViewportSize({ width: 1280, height: 820 })
  await page.fill(field, '20')
  await reply()
  await heading('Extras')
  await choose('Stakes')
  await choose('Netting')
  await reply()
  await heading('Leave them at the gate?')
  await choose('No')
  await reply()
  await heading('Delivery day')
  await page.fill(field, '2026-02-30')
  assert.match(await page.innerText('.cv-ask form small'), /Enter a date/)
  await page.fill(field, '2026-12-28')
  await reply()
  await heading('Note for the driver')
  await choose('Skip')
  assert.deepEqual(await saw(1), {
    action: 'accept',
    content: { row: 'n', trees: 20, extras: ['Stakes', 'Netting'], gate: false, day: '2026-12-28' },
  })
  await page.waitForSelector('.cv-feed:has-text("The nursery has your answer.")')

  await ask('confirm')
  await heading('nursery asks you to confirm')
  await choose('Agree')
  assert.deepEqual(await saw(2), { action: 'accept', content: {} })

  await ask('page')
  await heading('Open a page on nursery.example.invalid?')
  await shot('page')
  await page.click('.cv-link button')
  await page.waitForSelector('#workspace[open] :text("https://nursery.example.invalid/sign-in?order=12")')
  await page.keyboard.press('Escape')
  await page.locator('#workspace').waitFor({ state: 'detached' })
  await choose('Continue')
  assert.equal((await saw(3)).action, 'accept')

  await ask('refuse')
  await heading('nursery asks you to confirm')
  await choose('Decline')
  assert.deepEqual(await saw(4), { action: 'decline' })
  assert.deepEqual(issues, [])
  console.log('Claude Code connector questions passed. Six kinds of answer, a page and a refusal.')
} catch (error) {
  console.error((await browser?.contexts()[0]?.pages()[0]?.innerText('#conversation').catch(() => ''))?.slice(-600))
  throw error
} finally {
  await browser?.close()
  await app?.close()
  model.closeAllConnections()
  model.close()
  if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = previous
  await rm(base, { recursive: true, force: true, maxRetries: 5 })
}
