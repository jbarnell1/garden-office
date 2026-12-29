// Full local app and real HTTP routes, with in-memory providers only.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { mock } from 'node:test'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'office-chat-'))
const previous = process.env.GARDEN_OFFICE_HOME
let browser
async function exercise(touch) {
  const label = touch ? 'Phone' : 'Laptop'
  const path = join(root, label)
  await mkdir(path)
  const hosts = []
  let failNextOpen = false
  let expireNextOpen = false
  let releaseSend, releasePreview
  let failSend = false
  const conversationAdapters = {
    find: async (provider) => ({ file: 'synthetic-' + provider, stamp: 'fixture' }),
    async open(provider, { cwd, resumeId, emit }) {
      if (failNextOpen) {
        failNextOpen = false
        throw Error('simulated startup failure')
      }
      const host = { provider, cwd, id: resumeId || randomUUID(), messages: [], decisions: [], emit }
      hosts.push(host)
      // Exercise the provisional row while the older desk is still active.
      if (hosts.length === 2) await new Promise((resolve) => setTimeout(resolve, 450))
      const model = { codex: 'gpt-5', claude: 'claude-sonnet-4', copilot: 'fixture-model' }[provider]
      emit({ type: 'ready', hostId: host.id, model })
      // Move the service clock past expiry only while this fixture opens.
      // Browser time stays unchanged. No two-minute wait or fake response.
      let clock
      if (expireNextOpen) {
        expireNextOpen = false
        const later = Date.now() + 120001
        clock = mock.method(Date, 'now', () => later)
      }
      return {
        async send(text) {
          host.messages.push(text)
          if (failSend) {
            failSend = false
            await new Promise((resolve) => {
              releaseSend = resolve
            })
            throw Error('fixture lost provider acknowledgement')
          }
          if (text === 'Unfinished attempt') {
            emit({ type: 'text', text: 'Unverified partial result' })
            emit({ type: 'error', text: 'Fixture stopped', providerLimit: { kind: 'usage' } })
            return
          }
          if (text.startsWith('Hold')) return
          if (text.startsWith('Check')) {
            emit({ type: 'tool', text: 'Checking a sample…' })
            emit({
              type: 'approval',
              key: 1,
              title: 'Write report?',
              detail: 'sample.txt',
              options: ['allow', 'deny'],
            })
          } else {
            emit({ type: 'text', text: 'A sample ' })
            emit({ type: 'text', text: 'reply.' })
            emit({ type: 'done' })
          }
        },
        async interrupt() {
          host.interrupted = true
          emit({ type: 'done' })
        },
        async respond(key, value) {
          host.decisions.push([key, value])
          if (key === 1)
            emit({
              type: 'approval',
              key: 2,
              title: 'Read file?',
              detail: 'notes.txt',
              options: ['allow', 'deny'],
            })
          if (key === 2) emit({ type: 'question', key: 3, title: 'Which coast?' })
          if (key === 3) {
            if (provider === 'copilot') emit({ type: 'usage', tokens: 88, limit: 100 })
            emit({ type: 'text', text: 'The coast is clear.\n\n|Coast|Status|\n|---|---|\n|West|Ready|\n\n~~~mermaid\nflowchart TD\nA[Check] --> B[Ready]\n~~~' })
            emit({ type: 'done' })
          }
        },
        async close() {
          clock?.mock.restore()
          host.closed = true
        },
      }
    },
  }
  const launch = () => startServer({ projectPath: path, conversationAdapters })
  let app = await launch()
  const p = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  const issues = []
  p.on('pageerror', (e) => issues.push(e.stack))
  p.setDefaultTimeout(13000)
  const shot = async (name) => {
    if (values.shots) await p.screenshot({ path: join(values.shots, label + '-' + name + '.png') })
  }
  const click = (s) => (touch ? p.tap(s) : p.click(s))
  const wait = (s) => p.waitForSelector(s)
  const entry = '#conversation .cv-entry textarea'
  const worker = (name) => wait('#conversation .cv-who strong:text-is("' + name + '")')
  const connect = async (resume = false) => {
    if (!resume) await click('[data-preview]')
    await wait('[data-trust]')
    assert.equal(await p.isDisabled('[data-open]'), true)
    await click('[data-trust]')
    await click('[data-open]')
  }
  const send = async (text) => {
    await p.fill(entry, text)
    await click('[data-chat=send]')
  }
  try {
    let losePassResponse = false
    let delayPreview = false
    let shortenReview = false
    const withdrawn = []
    const isAction = (req, name) =>
      req.url() === app.url + 'api/conversations' && req.postDataJSON().action === name
    const withdrawal = () => p.waitForResponse((response) => isAction(response.request(), 'withdrawPass'))
    const held = new Promise((resolve) => {
      releasePreview = resolve
    })
    let drop = false,
      withdraw = false
    await p.route('**/*', async (route) => {
      const req = route.request()
      if (!req.url().startsWith(app.url)) return route.abort()
      if (isAction(req, 'withdrawPass')) {
        const body = req.postDataJSON()
        assert.deepEqual(Object.keys(body).sort(), ['action', 'confirm', 'id', 'turn'])
        withdrawn.push(body.confirm)
      }
      if (shortenReview && isAction(req, 'previewPass')) {
        shortenReview = false
        const response = await route.fetch()
        const data = await response.json()
        assert.ok(data.validForMs > 0 && data.validForMs <= 120000)
        return route.fulfill({ response, json: { ...data, validForMs: 2000 } })
      }
      if (delayPreview && isAction(req, 'previewPass')) {
        delayPreview = false
        const response = await route.fetch()
        await held
        return route.fulfill({ response })
      }
      if (
        losePassResponse &&
        req.url() === app.url + 'api/conversations' &&
        req.postDataJSON().action === 'pass'
      ) {
        losePassResponse = false
        const result = await route.fetch()
        assert.equal((await result.json()).status, 'ok')
        return route.fulfill({ status: 503 })
      }
      if (withdraw && req.url() === app.url + 'api/conversations') {
        const body = req.postDataJSON()
        if (body.action === 'status' && !body.id && !body.revision) {
          const replace = withdraw === 'replace'
          withdraw = false
          hosts[1].emit({ type: 'resolved', key: replace ? 2 : 4 })
          if (replace)
            hosts[1].emit({ type: 'approval', title: 'Replacement?', key: 5, options: ['deny', 'allow'] })
        }
      }
      if (drop && req.url() === app.url + 'api/conversations' && req.postDataJSON().action === 'status') {
        drop = false
        return route.fulfill({ status: 503 })
      }
      return route.continue()
    })
    await p.goto(app.url)
    await wait('#add-chat')
    if (touch) await click('#add-chat')
    else {
      await p.keyboard.press('?')
      const search = '#shortcuts input[type=search]'
      await p.fill(search, 'switch agent')
      await wait('#shortcuts [data-command=conversations]:has-text("Ctrl+Shift+Y")')
      await p.press(search, 'Enter')
      await wait('#chat-list input:focus')
      await p.keyboard.press('Escape')
      await p.keyboard.press('Control+Shift+o')
      await wait('.chat-launch')
      assert.equal(hosts.length, 0)
    }
    await click('label[data-provider=codex]')
    await click('.chat-launch [data-preferences] summary')
    await p.fill('.chat-launch [name=nickname]', 'Finch')
    const topic = touch ? 'HQ · Intake' : 'The coast'
    await p.fill('.chat-launch [name=topic]', topic)
    await p.check('.chat-launch [name=remember]')
    await shot('new')
    await connect()
    await worker('Finch')
    await p.setInputFiles('#conversation input[type=file]', {
      name: 'shore.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('daybreak'),
    })
    await send('Check this file')
    await wait('.cv-action button:text-is("Decline")')
    await shot('permission')
    // May a real waiting conversation visit Reception and keep the same
    // provider request? Physical selection cannot grant a permission.
    await click('[data-chat=back]')
    await p.keyboard.press('q')
    await click('#hq-visit [data-purpose]')
    await wait('#headquarters [data-visit]')
    await wait('[data-hq-guest]:has-text("Finch")')
    await shot('reception')
    await click('[data-hq-guest]')
    await p.waitForSelector('#hq-visit', { state: 'hidden' })
    await wait('.cv-action button:text-is("Decline")')
    assert.deepEqual(hosts[0].decisions, [])
    if (!touch) {
      await p.focus('.cv-action button:text-is("Allow once")')
      await p.keyboard.press('Control+Shift+Y')
      await p.keyboard.press('Control+Shift+o')
      assert.equal(await p.locator('dialog[open]').count(), 0)
      assert.deepEqual(hosts[0].decisions, [])
    }
    await click('.cv-action button:text-is("Decline")')
    await wait('.cv-action:has-text("Read file?")')
    await click('.cv-action button:text-is("Allow once")')
    await p.fill('[aria-label="Your answer"]', 'West')
    if (!touch) {
      await p.keyboard.press('Control+Shift+Y')
      assert.equal(await p.locator('dialog[open]').count(), 0)
      assert.equal(hosts[0].decisions.length, 2)
      assert.equal(await p.inputValue('[aria-label="Your answer"]'), 'West')
    }
    await click('.cv-action button:text-is("Reply")')
    await wait('.cv-feed:has-text("coast is clear")')
    for(const kind of ['table','diagram']){
      await click('.cv-open-sheet:text-is("Expand '+kind+'")')
      await wait('#conversation.cv-focus '+(kind==='table'?'.cv-table':'.cv-drawing')+':focus')
      await p.keyboard.press('Escape')
      await wait('#conversation:not(.cv-focus) .cv-entry textarea')
    }
    assert.match(hosts[0].messages[0], /daybreak/)
    assert.deepEqual(hosts[0].decisions, [
      [1, { decision: 'deny' }],
      [2, { decision: 'allow' }],
      [3, { answer: 'West' }],
    ])
    await send('Hold this turn')
    await wait('[data-chat=interrupt]')
    await p.fill(entry, 'A private draft')
    if (touch) await click('[data-chat=new]')
    else await p.keyboard.press('Control+Shift+o')
    await wait('.chat-launch')
    assert.equal(await p.isChecked('input[name=provider][value=codex]'), true)
    await click('label[data-provider=claude]')
    await click('.chat-launch [data-preferences] summary')
    await p.fill('.chat-launch [name=nickname]', 'Clover')
    await connect()
    await worker('Clover')
    assert.equal(await p.inputValue(entry), '')
    assert.equal(hosts[0].cwd, hosts[1].cwd)
    assert.notEqual(hosts[0].id, hosts[1].id)
    assert.equal(hosts[0].closed, undefined)
    assert.deepEqual(hosts[1].messages, [])
    await send('Hello')
    await wait('.cv-feed:has-text("A sample reply.")')
    await shot('ready')
    if (touch) {
      await click('[data-chat=switch]')
      await click('#chat-list [data-row]:has-text("Finch")')
    } else {
      await p.focus(entry)
      await p.keyboard.press('Control+Shift+Y')
      await wait('#chat-list input:focus')
      await p.keyboard.type(topic)
      await p.keyboard.press('ArrowDown')
      await wait('#chat-list [data-row]:focus:has-text("Finch")')
      await p.keyboard.press('ArrowUp')
      await wait('#chat-list input:focus')
      await p.keyboard.press('Enter')
      assert.equal(hosts.length, 2)
    }
    await worker('Finch')
    assert.equal(await p.inputValue(entry), 'A private draft')
    await click('[data-chat=interrupt]')
    if (!touch) {
      await wait('.cv-confirm [data-cancel]:focus')
      await p.keyboard.press('Control+Shift+o')
      await p.keyboard.press('Control+Shift+Y')
      assert.equal(await p.locator('dialog[open]').count(), 0)
      assert.equal(hosts[0].interrupted, undefined)
    }
    await click('.cv-danger')
    await wait('#conversation .cv-state:has-text("Ready")')
    assert.ok(hosts[0].interrupted)
    await shot('draft')
    drop = true
    const failed = p.waitForResponse((r) => r.status() === 503)
    hosts[0].emit({ type: 'note', text: 'Before reconnect' })
    await failed
    hosts[0].emit({ type: 'note', text: 'After reconnect' })
    await wait('.cv-feed:has-text("After reconnect")')
    assert.equal(await p.inputValue(entry), 'A private draft')
    assert.equal(hosts[0].messages.length, 2)
    const planReply = '.cv-feed button:text-is("Suggest team")'
    if (touch) {
      await click(planReply)
      await wait('.tp-review')
      assert.match(await p.textContent('.tp-review'), /Check this file/)
      assert.match(await p.textContent('.tp-review'), /coast is clear/)
      assert.equal(await p.locator('.tp-review [data-trust]').count(), 0)
      await shot('quick-review')
      await click('.tp-review [data-cancel-review]')
      assert.equal(await p.inputValue(entry), 'A private draft')
      assert.equal(hosts[0].messages.length, 2)
    } else assert.equal(await p.locator(planReply).count(), 0)
    await click('.cv-feed button:text-is("Forward")')
    await wait('#chat-forward textarea')
    assert.match(await p.inputValue('#chat-forward textarea'), /coast is clear/)
    assert.equal(hosts[1].messages.length, 1)
    await p.fill('#chat-forward textarea', 'Reviewed reference')
    await click('#chat-forward [data-plan-reply]')
    await wait('.tp-goal')
    assert.equal(await p.inputValue('.tp-goal [name=goal]'), '')
    assert.equal(await p.inputValue('.tp-goal [name=context]'), 'Reviewed reference')
    await p.fill('.tp-goal [name=context]', 'Edited reference')
    await click('.tp-goal [data-back-draft]')
    await wait('#chat-forward textarea')
    assert.equal(await p.inputValue('#chat-forward textarea'), 'Edited reference')
    assert.equal(hosts[1].messages.length, 1)
    await p.keyboard.press('Escape')
    await click('.cv-feed button:text-is("Forward")')
    await wait('#chat-forward textarea')
    await p.fill('#chat-forward textarea', 'Reviewed sample')
    await click('#chat-forward [data-forward]')
    await worker('Clover')
    assert.deepEqual(hosts[1].messages, ['Hello', 'Reviewed sample'])
    await click('[data-chat=switch]')
    await click('#chat-list [data-row]:has-text("Finch")')
    await worker('Finch')
    assert.equal(await p.inputValue(entry), 'A private draft')
    await click('[data-chat=profile]')
    await click('[data-act=worker]')
    await p.fill('#worker [name=nickname]', 'Willow')
    await click('#worker [type=submit]')
    await click('[data-act=resumeConversation]')
    await worker('Willow')
    assert.equal(await p.inputValue(entry), 'A private draft')
    await click('[data-chat=end]')
    await click('.cv-danger')
    await click('[data-act=conversations]')
    await p.fill('#chat-list input[type=search]', topic)
    assert.equal(await p.locator('#chat-list [data-row]').count(), 1)
    await click('#chat-list [data-row]:has-text("Willow")')
    await connect(true)
    await worker('Willow')
    assert.equal(hosts[2].id, hosts[0].id)
    assert.equal(hosts[0].closed, true)
    assert.equal(hosts.filter((h) => !h.closed).length, 2)
    if (!touch) {
      for (const name of ['Ollie', 'June', 'Iris']) {
        await click('[data-chat=new]')
        await click('.chat-launch [data-preferences] summary')
        await p.fill('.chat-launch [name=nickname]', name)
        if (name === 'Iris') await wait('.chat-location:has-text("New floor")')
        await connect()
        await worker(name)
      }
      await send('Hello upstairs')
      await wait('.cv-feed:has-text("A sample reply.")')
      await shot('upstairs')
      assert.deepEqual(hosts.at(-1).messages, ['Hello upstairs'])
      // The first drop reconnects at once. A second one keeps the desk and its
      // conversation, and the office tries again by itself.
      const before = hosts.length
      hosts.at(-1).emit({ type: 'exit', text: 'Fixture dropped' })
      await wait('.cv-feed:has-text("The connection dropped and is back.")')
      await wait('.cv-feed:has-text("A sample reply.")')
      assert.equal(hosts.length, before + 1)
      assert.equal(hosts.at(-1).messages.length, 0)
      await shot('reconnected')
      hosts.at(-1).emit({ type: 'exit', text: 'Fixture ended' })
      await wait('.cv-feed:has-text("Fixture ended This desk is kept.")')
      await wait('.cv-feed:has-text("A sample reply.")')
      await worker('Iris')
      // Only a person empties the desk.
      await click('[data-chat=end]')
      await click('.cv-danger')
      await click('[data-act=conversations]')
      await click('#chat-list [data-row]:has-text("Clover")')
      await worker('Clover')
      await p.setInputFiles(
        '#conversation input[type=file]',
        Array.from({ length: 4 }, (_, i) => ({
          name: 'sample' + i + '.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('synthetic'),
        })),
      )
      await wait('.cv-files button:not([disabled])')
      await p.waitForFunction(
        () => document.querySelectorAll('.cv-files button:not([disabled])').length === 4,
      )
      await p.reload()
      await click('[data-act=conversations]')
      await click('#chat-list [data-row]:has-text("Clover")')
      await worker('Clover')
      await click('[data-chat=discard]')
      await click('.cv-danger')
      // The hidden file input itself is always writable to Playwright.
      // Wait for the actual picker button to be usable after confirmation.
      await wait('[data-chat=attach]:not([disabled])')
      await p.setInputFiles('#conversation input[type=file]', {
        name: 'fresh.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('new text'),
      })
      await wait('.cv-files button:not([disabled]):has-text("fresh.txt")')
      await click('.cv-inspect summary')
      await wait('.cv-inspect pre:has-text("new text")')
      await click('.cv-inspect summary')
      await send('After reload')
      await wait('.cv-feed:has-text("After reload")')
      assert.match(hosts[1].messages.at(-1), /new text/)
      assert.doesNotMatch(hosts[1].messages.at(-1), /synthetic/)
    }
    // Verify independently waiting providers, withdrawal, keyboard focus and
    // a partially drafted answer. No navigation can send a decision.
    if (touch) {
      await click('[data-chat=switch]')
      await click('#chat-list [data-row]:has-text("Clover")')
      await worker('Clover')
    }
    await send('Hold the sample check')
    await wait('[data-chat=interrupt]')
    await click('[data-chat=new]')
    await click('label[data-provider=copilot]')
    assert.equal(await p.inputValue('.chat-launch [name=model]'), '')
    await click('.chat-launch [data-preferences] summary')
    await p.fill('.chat-launch [name=nickname]', 'Piper')
    await shot('copilot')
    await click('[data-preview]')
    await wait('.chat-review:has-text("GitHub Copilot CLI")')
    await wait('.chat-review:has-text("synthetic-copilot")')
    await click('[data-trust]')
    await click('[data-open]')
    await worker('Piper')
    await wait('.cv-provider:text-is("Copilot")')
    const piper = hosts.at(-1)
    assert.equal(piper.provider, 'copilot')
    await send('Hold the preview')
    await wait('[data-chat=interrupt]')
    await p.fill(entry, 'Draft for Piper')
    piper.emit({ type: 'question', key: 3, title: 'Which hill?',choices:['Maple','Birch'],multiSelect:true,step:2,total:3 })
    await click('.cv-question button:has-text("Maple")')
    await click('.cv-question button:has-text("Birch")')
    assert.equal(await p.inputValue('[aria-label="Your answer"]'),'Maple, Birch')
    await click('.cv-question button:has-text("Maple")')
    assert.equal(await p.inputValue('[aria-label="Your answer"]'),'Birch')
    assert.equal(await p.innerText('.cv-question .cv-eyeline span'),'2 of 3')
    await click('[data-chat=focus]')
    await wait('#conversation.cv-focus')
    await p.keyboard.press('Escape')
    await wait('#conversation:not(.cv-focus) .cv-question')
    await p.fill('[aria-label="Your answer"]', 'Meadow')
    await click('[data-chat=switch]')
    const next = '#chat-list [data-next] [data-row]'
    await wait(next + ':has-text("Piper")')
    const clover = hosts[1]
    const request = { type: 'approval', title: 'Sample check?', options: ['deny', 'allow'] }
    clover.emit({ ...request, key: 4 })
    await wait(next + ':has-text("Clover")')
    withdraw = true
    await click(next)
    await wait('#chat-list [data-request-note]:has-text("request changed")')
    assert.deepEqual(clover.decisions, [])
    await wait(next + ':has-text("Piper")')
    await p.keyboard.press('Escape')
    await click('[data-chat=switch]')
    await wait(next + ':has-text("Piper")')
    clover.emit({ ...request, key: 2 })
    await wait(next + ':has-text("Clover")')
    await shot('waiting')
    await p.fill('#chat-list input[type=search]', 'Piper')
    assert.equal(await p.locator('#chat-list [data-row]').count(), 1)
    await p.fill('#chat-list input[type=search]', '')
    if (touch) await click(next)
    else await p.locator(next).press('Enter')
    await worker('Clover')
    await wait('.cv-action:has-text("Sample check?")')
    if (!touch) {
      await wait('.cv-action:focus')
      await p.keyboard.press('Control+Shift+Space')
      await wait('.cv-approval strong:focus')
    }
    assert.deepEqual(clover.decisions, [])
    await click('[data-chat=switch]')
    await click(next + ':has-text("Piper")')
    await worker('Piper')
    if (!touch) {
      await p.locator('.cv-log').focus()
      await p.keyboard.press('Control+Shift+Space')
      await wait('[aria-label="Your answer"]:focus')
    }
    assert.equal(await p.inputValue('[aria-label="Your answer"]'), 'Meadow')
    assert.deepEqual(piper.decisions, [])
    await click('.cv-action button:text-is("Reply")')
    await wait('.cv-feed:has-text("coast is clear")')
    assert.deepEqual(piper.decisions, [[3, { answer: 'Meadow' }]])
    assert.equal(await p.inputValue(entry), 'Draft for Piper')
    await click('[data-chat=back]')
    await click('#gather')
    await wait('.standup-card:has-text("Clover")')
    assert.doesNotMatch(await p.innerText('.standup-card'), /Sample check|Draft for Piper/)
    await wait('[data-act=openDecision]')
    await click('[data-act=advance]')
    for (let i = 0; i < 6 && !(await p.isVisible('[data-act=openReply]')); i++)
      await click('[data-act=advance]')
    await wait('.standup-card:has-text("Piper")')
    assert.doesNotMatch(await p.innerText('.standup-card'), /coast is clear|Draft for Piper/)
    await shot('standup-reply')
    await click('[data-act=openReply]')
    await worker('Piper')
    await wait('.cv-feed:has-text("coast is clear")')
    assert.equal(await p.inputValue(entry), 'Draft for Piper')
    await click('[data-chat=back]')
    await click('#gather')
    await wait('[data-act=openDecision]')
    await shot('standup-request')
    withdraw = 'replace'
    await click('[data-act=openDecision]')
    await wait('.standup-card:has-text("That request changed")')
    assert.equal(await p.locator('[data-act=openDecision]').count(), 0)
    assert.deepEqual(clover.decisions, [])
    await click('[data-act=leave]')
    await click('#gather')
    await click('[data-act=openDecision]')
    await worker('Clover')
    await wait('.cv-action:has-text("Replacement?")')
    assert.deepEqual(clover.decisions, [])
    await click('[data-chat=switch]')
    await click('#chat-list [data-row]:has-text("Piper")')
    await worker('Piper')
    assert.equal(await p.isVisible('[data-chat=pass]'), false)
    await p.fill(entry, '')
    const pass = '[data-chat=pass]'
    await wait(pass + ':has-text("Context nearly full")')
    await wait('.cv-usage:has-text("12% context left")')
    await shot('low-context')
    if (touch) await click(pass)
    else await p.locator(pass).press('Enter')
    await wait('#desk-pass [data-pass-provider]:enabled')
    await wait('[data-pass-context]:has-text("weekly plan usage is separate")')
    assert.equal(piper.closed, undefined)
    assert.equal(hosts.at(-1), piper)
    await p.selectOption('[data-pass-provider]', 'claude')
    await click('[data-pass-prefer]')
    await wait('[data-pass-forget]:enabled')
    await p.keyboard.press('Escape')
    await send('Measure booking overlap')
    await wait(pass + ':text-is("Pass the desk")')
    await send('Unfinished attempt')
    await wait('.cv-usage:has-text("Usage limit reported")')
    await wait(pass + ':text-is("Recover checkpoint")')
    await shot('recover')
    await click('[data-chat=switch]')
    await p.fill('#chat-list input[type=search]', 'checkpoint piper limit copilot')
    const only = '#chat-list [data-row]'
    await wait(only + ':has-text("Recover checkpoint")')
    assert.equal(await p.locator(only).count(), 1)
    assert.doesNotMatch(await p.innerText(only), /Unfinished attempt|Unverified partial/)
    await p.keyboard.press('Enter')
    await worker('Piper')
    await wait(pass + ':text-is("Recover checkpoint")')
    await click('[data-chat=back]')
    await click('#gather')
    await wait('.standup-card')
    for (let i = 0; i < 6 && !(await p.isVisible('[data-act=openCheckpoint]')); i++)
      await click('[data-act=advance]')
    await wait('[data-act=openCheckpoint]')
    const moment = await p.innerText('.standup-card')
    assert.match(moment, /Usage limit/)
    assert.doesNotMatch(moment, /Measure booking|Unverified partial|Unfinished attempt|Fixture stopped/)
    await shot('recovery-standup')
    await click('[data-act=openCheckpoint]')
    await worker('Piper')
    assert.equal(hosts.at(-1), piper)
    await click(pass)
    await wait('[data-pass-recovery]')
    await wait('[data-pass-provider]:enabled')
    assert.equal(await p.inputValue('[data-pass-provider]'), 'claude')
    const recovered = await p.inputValue('[data-pass-note]')
    assert.match(recovered, /Measure booking overlap/)
    assert.match(recovered, /A sample reply/)
    assert.doesNotMatch(recovered, /Unverified partial result|Unfinished attempt/)
    assert.ok(await p.isDisabled('[data-pass-send]'))
    assert.equal(hosts.at(-1), piper)
    await shot('checkpoint-choice')
    await click('[data-pass-forget]')
    await p.locator('[data-pass-forget]').waitFor({ state: 'hidden' })
    assert.equal(await p.inputValue('[data-pass-provider]'), '')
    await p.selectOption('[data-pass-provider]', 'claude')
    const base = 'Verify the booking boundary.'
    const evidence = 'The empty booking test passed.'
    const nextStep = 'Try one overlapping booking. Stop before editing.'
    const note = base + '\n\nEvidence\n' + evidence + '\n\nNext step\n' + nextStep
    await p.fill('[data-pass-note]', base)
    await click('[data-pass-guide] summary')
    await p.fill('[data-pass-evidence]', evidence)
    await p.fill('[data-pass-next]', nextStep)
    await p.fill('[data-pass-goal]', 'a'.repeat(8000))
    assert.ok(await p.isDisabled('[data-pass-preview]'))
    await p.fill('[data-pass-goal]', '')
    await shot('checkpoint')
    const reviewNote = async () => {
      await click('[data-pass-preview]')
      await wait('[data-pass-binary]:has-text("synthetic-claude")')
      assert.equal(await p.inputValue('[data-pass-note]'), note)
      assert.ok(await p.isDisabled('[data-pass-send]'))
      await click('[data-pass-trust]')
    }
    // Stub the browser API. Never inspect or change the workstation clipboard.
    await p.evaluate(() => {
      window.copies = []
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          async writeText(text) {
            window.copies.push(text)
            if (window.copies.length === 1) throw Error('Denied')
            if (window.copies.length === 3)
              return new Promise((_, reject) => {
                window.denyCopy = () => reject(Error('Late denial'))
              })
          },
        },
      })
    })
    const copy = '[data-pass-copy]'
    assert.ok(await p.isHidden(copy))
    shortenReview = true
    const timedOut = withdrawal()
    await reviewNote()
    await p.locator('[data-pass-send]').focus()
    await wait('[data-pass-renew]:focus')
    assert.ok(await p.isVisible('[data-pass-timeout]'))
    assert.ok(await p.isHidden('[data-pass-trust]'))
    assert.equal((await (await timedOut).json()).status, 'ok')
    assert.equal(await p.isChecked('[data-pass-trust]'), false)
    assert.ok(await p.isDisabled('[data-pass-send]'))
    assert.equal(await p.inputValue('[data-pass-note]'), note)
    assert.equal(hosts.at(-1), piper)
    await shot('review-expired')
    assert.deepEqual(await p.evaluate(() => window.copies), [])
    await click(copy)
    await wait('[data-pass-copied]:has-text("selected note")')
    assert.equal(
      await p
        .locator('[data-pass-note]:focus')
        .evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)),
      note,
    )
    await p.locator('[data-pass-renew]').press('Enter')
    await wait('[data-pass-trust]:enabled')
    assert.equal(await p.isChecked('[data-pass-trust]'), false)
    assert.ok(await p.isDisabled('[data-pass-send]'))
    assert.equal(await p.inputValue('[data-pass-note]'), note)
    assert.equal(await p.textContent('[data-pass-copied]'), '')
    if (touch) await click(copy)
    else await p.locator(copy).press('Enter')
    await wait('[data-pass-copied]:has-text("Note copied")')
    await shot('review-copy')
    assert.deepEqual(await p.evaluate(() => window.copies), [note, note])
    assert.equal(await p.isChecked('[data-pass-trust]'), false)
    assert.ok(await p.isDisabled('[data-pass-send]'))
    assert.equal(hosts.at(-1), piper)
    await click(copy)
    await click('[data-pass-trust]')
    const backWithdrawal = withdrawal()
    await click('[data-pass-back]')
    assert.equal((await (await backWithdrawal).json()).status, 'ok')
    assert.equal(await p.inputValue('[data-pass-note]'), base)
    assert.equal(await p.inputValue('[data-pass-next]'), nextStep)
    await click('[data-pass-remember]')
    assert.ok(await p.isHidden(copy))
    await reviewNote()
    await p.evaluate(() => window.denyCopy())
    assert.equal(await p.textContent('[data-pass-copied]'), '')
    assert.equal(await p.isChecked('[data-pass-trust]'), true)
    assert.deepEqual(await p.evaluate(() => window.copies), [note, note, note])
    const escapeWithdrawal = withdrawal()
    await p.keyboard.press('Escape')
    assert.equal((await (await escapeWithdrawal).json()).status, 'ok')
    await click(pass)
    await wait('[data-pass-provider]:enabled')
    assert.equal(await p.inputValue('[data-pass-evidence]'), evidence)
    assert.equal(await p.inputValue('[data-pass-provider]'), '')
    assert.equal(await p.isChecked('[data-pass-remember]'), true)
    await p.selectOption('[data-pass-provider]', 'claude')
    // Close while the first preview is in transit. Its late confirmation
    // must be withdrawn without consuming the replacement sheet's approval.
    delayPreview = true
    const requested = p.waitForRequest((req) => isAction(req, 'previewPass'))
    await click('[data-pass-preview]')
    await requested
    await p.keyboard.press('Escape')
    await click(pass)
    await wait('[data-pass-provider]:enabled')
    await p.selectOption('[data-pass-provider]', 'claude')
    await reviewNote()
    const lateWithdrawal = withdrawal()
    releasePreview()
    assert.equal((await (await lateWithdrawal).json()).status, 'ok')
    assert.equal(new Set(withdrawn).size, 4)
    assert.equal(await p.isDisabled('[data-pass-send]'), false)
    assert.equal(hosts.at(-1), piper)
    failNextOpen = true
    await click('[data-pass-send]')
    await wait('[data-pass-status]:has-text("No note was sent")')
    assert.equal(hosts.at(-1), piper)
    assert.equal(piper.closed, undefined)
    assert.equal(await p.inputValue('[data-pass-note]'), base)
    assert.equal(await p.isChecked('[data-pass-trust]'), false)
    await reviewNote()
    expireNextOpen = true
    await click('[data-pass-send]')
    await wait('[data-pass-status]:has-text("Review expired during setup")')
    await wait('[data-pass-preview]:focus')
    assert.equal(hosts.at(-1).closed, true)
    assert.deepEqual(hosts.at(-1).messages, [])
    assert.equal(piper.closed, undefined)
    assert.equal(await p.inputValue('[data-pass-note]'), base)
    assert.equal(await p.inputValue('[data-pass-evidence]'), evidence)
    assert.equal(await p.inputValue('[data-pass-next]'), nextStep)
    assert.equal(await p.isChecked('[data-pass-trust]'), false)
    assert.ok(await p.isDisabled('[data-pass-send]'))
    assert.ok(await p.isHidden('[data-pass-check]'))
    await shot('expired-setup')
    await reviewNote()
    await shot('handover')
    await click('[data-pass-send]')
    await wait('.cv-previous:has-text("Copilot")')
    await worker('Piper')
    await wait('.cv-feed:has-text("A sample reply")')
    assert.equal(piper.closed, true)
    assert.equal(await p.isVisible('.cv-usage'), false)
    assert.equal(await p.innerText(pass), 'Pass the desk')
    assert.equal(hosts.at(-1).provider, 'claude')
    assert.deepEqual(hosts.at(-1).messages, [note])
    assert.equal(hosts.at(-1).cwd, piper.cwd)
    await shot('continued')
    // Customize the middle visit, then change providers a second time.
    await click('[data-chat=profile]')
    await click('[data-act=worker]')
    await p.fill('#worker [name=nickname]', 'Linden')
    await p.fill('#worker [name=role]', 'Boundary reviewer')
    await click('#worker label:has(input[value=Rosehip])')
    await click('#worker [type=submit]')
    await click('[data-act=resumeConversation]')
    await worker('Linden')
    await click(pass)
    await wait('[data-pass-provider]:enabled')
    await p.selectOption('[data-pass-provider]', 'codex')
    assert.equal(await p.inputValue('[data-pass-note]'), '')
    await p.fill('[data-pass-note]', 'Verify only the new case.')
    await p.check('[data-pass-remember]')
    await click('[data-pass-preview]')
    await wait('[data-pass-binary]:has-text("synthetic-codex")')
    await click('[data-pass-trust]')
    await click('[data-pass-send]')
    await wait('.cv-previous:has-text("Claude")')
    await worker('Linden')
    assert.deepEqual(hosts.at(-1).messages, ['Verify only the new case.'])
    assert.equal(hosts.at(-1).cwd, piper.cwd)
    await click('[data-chat=profile]')
    await click('[data-act=worker]')
    await wait('#worker .fitting')
    assert.equal(await p.inputValue('#worker [name=role]'), 'Boundary reviewer')
    assert.ok(await p.isChecked('#worker input[value=Rosehip]'))
    await shot('inherited-look')
    assert.equal(await p.innerText('#worker [type=reset]'), 'Cancel')
    await p.fill('#worker [name=nickname]', 'Olive')
    await click('#worker [type=submit]')
    await click('[data-act=worker]')
    await wait('#worker .fitting')
    assert.equal(await p.innerText('#worker [type=reset]'), 'Restore prior look')
    await click('#worker [type=reset]')
    await click('[data-act=resumeConversation]')
    await worker('Linden')
    assert.deepEqual(hosts.at(-1).messages, ['Verify only the new case.'])

    const move = async (provider, note) => {
      await click(pass)
      await wait('[data-pass-provider]:enabled')
      await p.selectOption('[data-pass-provider]', provider)
      await p.fill('[data-pass-note]', note)
      await click('[data-pass-preview]')
      await click('[data-pass-trust]')
      await click('[data-pass-send]')
    }
    const beforeLoss = hosts.length
    losePassResponse = true
    await move('claude', 'One delivery despite a lost response.')
    await wait('[data-pass-check]:focus')
    assert.ok(await p.isDisabled('[data-pass-send]'))
    assert.ok(await p.isDisabled('[data-pass-back]'))
    await click('[data-pass-check]')
    await wait('#chat-list [data-row]:has-text("Passed from Codex")')
    await p.fill('#chat-list input', 'Passed from Codex')
    await p.press('#chat-list input', 'Enter')
    await worker('Linden')
    await wait('.cv-previous:has-text("Codex")')
    assert.equal(hosts.length, beforeLoss + 1)
    assert.deepEqual(hosts.at(-1).messages, ['One delivery despite a lost response.'])

    failSend = true
    await move('codex', 'No duplicate delivery.')
    await wait('[data-pass-status]:has-text("Closing this window")')
    await p.keyboard.press('Escape')
    await p.keyboard.press('Control+Shift+y')
    await wait('#chat-list [data-row]:has-text("Sending note from Claude")')
    assert.equal(typeof releaseSend, 'function')
    releaseSend()
    await wait('[data-pass-warning]:has-text("Check Codex history")')
    assert.equal(await p.isVisible('#chat-list [data-row]:has-text("Sending note")'), false)
    assert.doesNotMatch(await p.innerText('[data-pass-warning]'), /No duplicate delivery|fixture/)
    await shot('unconfirmed')
    await p.reload()
    await click('[data-act=conversations]')
    await wait('[data-pass-warning]:has-text("Check Codex history")')
    await click('[data-pass-warning] button')
    assert.equal(await p.isVisible('[data-pass-warning]'), false)
    assert.equal(hosts.length, beforeLoss + 2)
    assert.deepEqual(hosts.at(-1).messages, ['No duplicate delivery.'])
    assert.equal(withdrawn.length, 4)

    // Restart the whole service. Only the explicitly saved arrival should
    // retain its origin. Checking it never sends the handover note again.
    const savedId = hosts[beforeLoss - 1].id
    await p.goto('about:blank')
    await app.close()
    app = await launch()
    await p.goto(app.url)
    await click('[data-act=conversations]')
    await wait('#chat-list [data-row]:has-text("Passed from Claude Code")')
    assert.equal(await p.isVisible('[data-pass-warning]'), false)
    await p.fill('#chat-list input', 'Passed from Claude Code')
    assert.equal(await p.locator('#chat-list [data-row]').count(), 1)
    await p.press('#chat-list input', 'Enter')
    await wait('[data-resume-origin]:has-text("Passed from Claude Code")')
    assert.ok(await p.isDisabled('[data-open]'))
    // Whoever was open came back with nothing sent. The desk that was passed
    // on had ended, so it still waits for a review.
    const returned = hosts.slice(beforeLoss + 2)
    assert.ok(returned.every((h) => h.id !== savedId && !h.messages.length))
    await shot('resume-arrival')
    await click('[data-trust]')
    await click('[data-open]')
    await wait('.cv-previous:has-text("Claude Code")')
    assert.equal(hosts.at(-1).provider, 'codex')
    assert.equal(hosts.at(-1).id, savedId)
    assert.deepEqual(hosts.at(-1).messages, [])
    assert.equal(await p.inputValue(entry), '')

    // A deliberately saved note is recoverable after a full restart.
    // Ordinary edits stay private to this window, even after a save.
    const localCopy = 'Review tomorrow’s test report'
    await p.fill(entry, localCopy)
    await click('[data-chat=draft]')
    await click('[data-chat=saveDraft]')
    await wait('[data-chat=draft]:text-is("Saved draft")')
    await p.fill(entry, 'Later unsaved edit')
    await click('[data-chat=end]')
    await click('.cv-danger')
    await p.goto('about:blank')
    await app.close()
    app = await launch()
    await p.goto(app.url)
    await click('[data-act=conversations]')
    await wait('#chat-list [data-row]:has-text("Saved draft")')
    await p.fill('#chat-list input', 'Saved draft')
    assert.equal(await p.locator('#chat-list [data-row]').count(), 1)
    assert.doesNotMatch(await p.locator('#chat-list').innerText(), /test report|unsaved edit/)
    const drafted = () => hosts.filter((h) => h.id === savedId).length
    const beforeResume = drafted()
    await p.press('#chat-list input', 'Enter')
    await wait('[data-trust]')
    assert.equal(await p.isDisabled('[data-open]'), true)
    assert.equal(drafted(), beforeResume)
    await click('[data-trust]')
    await click('[data-open]')
    await wait('[data-chat=draft]')
    assert.equal(hosts.at(-1).id, savedId)
    assert.equal(await p.inputValue(entry), '')
    await click('[data-chat=draft]')
    await shot('restore-text')
    await p.fill(entry, 'New draft')
    assert.equal(await p.isDisabled('[data-chat=readDraft]'), true)
    await p.fill(entry, '')
    await click('[data-chat=readDraft]')
    await p.waitForFunction(
      ([field, text]) => document.querySelector(field).value === text,
      [entry, localCopy],
    )
    await click('[data-chat=draft]')
    await click('[data-chat=clearDraft]')
    await wait('[data-chat=draft]:has-text("Save draft")')
    assert.equal(await p.inputValue(entry), localCopy)
    assert.deepEqual(hosts.at(-1).messages, [])
    assert.deepEqual(issues, [])
    console.log(
      label,
      'passed. Attachment, approval, refusal, question, independent agents, draft, interrupt, reconnect, forwarding, restart, Copilot and waiting desks.',
    )
  } catch (error) {
    await shot('error')
    console.error(issues, (await p.locator('body').innerText()).slice(-1300))
    throw error
  } finally {
    mock.restoreAll()
    releaseSend?.()
    releasePreview?.()
    await p.close()
    await app.close()
  }
}
try {
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  browser = await chromium.launch({ channel: values.channel, headless: true })
  await exercise(false)
  await exercise(true)
} finally {
  await browser?.close()
  if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = previous
  await rm(root, { recursive: true, force: true })
}
