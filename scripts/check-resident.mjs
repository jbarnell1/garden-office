// Exercise the real scheduler, storage, office and conversation UI with
// synthetic releases and one private, simulated conversation.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright'
import { workerFixture } from './quality/worker-fixture.mjs'
import { projectKey } from '../observer/project.mjs'
import { recordHook } from '../observer/record.mjs'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'resident-check-'))
const sessions = [],
  sends = [],
  reads = [],
  issues = []
let app,
  page,
  browser,
  phase = 'open'
try {
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const projectPath = join(root, 'Sample')
  await mkdir(projectPath)
  const launch = () =>
    startServer({
      projectPath,
      async residentRead(source, signal, topics) {
        assert.equal(topics, true)
        reads.push(source)
        if (source === 'papers')
          return { tag: '2612.12345', published: Date.UTC(2026, 11, 8), topics: ['evaluation'] }
        if (reads.length > 3) throw Error('Offline')
        const v = reads.length < 3 ? 1 : 2
        return { tag: 'v1.0.' + v, published: Date.UTC(2026, 1, v), topics: ['delegation'] }
      },
      conversationAdapters: {
        find: async (name) => ({ file: 'sample-' + name, stamp: 'fixture' }),
        async open(provider, { emit, resumeId }) {
          sessions.push(resumeId || randomUUID())
          emit({ type: 'ready', hostId: sessions.at(-1) })
          return {
            async send(text) {
              sends.push(text)
              emit({ type: 'text', text: 'Sample reply with a public source. ' + text.split('\n').at(-1) })
              emit({ type: 'done' })
            },
            async close() {},
          }
        },
      },
    })
  app = await launch()
  browser = await chromium.launch({ channel: values.channel, headless: true })
  page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(17000)
  page.on('pageerror', (error) => issues.push(error.name))
  await page.route('**/*', (route) =>
    route.request().url().startsWith(app.url) ? route.continue() : route.abort(),
  )
  const wait = (selector) => page.locator(selector).waitFor()
  const click = (selector) => page.click(selector)
  const close = () => page.keyboard.press('Escape')
  const shot = async (name) => {
    if (!values.shots) return
    await mkdir(values.shots, { recursive: true })
    await page.screenshot({ path: join(values.shots, name + '.png') })
  }
  await page.goto(app.url)
  await wait('[data-act=invite]')
  await click('#more')
  await click('#sheet [data-act=resident]')
  await page.selectOption('[name=source]', 'codex')
  await page.locator('[name=quiet]').uncheck()
  assert.equal(await page.isChecked('[name=topics]'), false)
  await page.check('[name=topics]')
  await shot('setup')
  phase = 'local rehearsal report'
  const blocked = {
    trace: ['stage', 'pass', 'replay', 'race'],
    passed: true,
    opens: 0,
    sends: 0,
    successes: 0,
  }
  const chooseFile = async (name, data) =>
    page.setInputFiles('#iris-trial input', {
      name,
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ at: Date.now(), ...data })),
    })
  const chooseReport = (rows) => chooseFile('result-0.json', { prior: 4, rows })
  await click('#iris-trial summary')
  await chooseReport([{ ...blocked, trace: ['pass', 'replay', 'race', '<script>'] }])
  await wait('[data-trial-note]:has-text("Choose one")')
  const sampleRows = [blocked, { ...blocked, trace: ['suspend', 'fail', 'race', 'pass'], sends: 1 }]
  await chooseReport(sampleRows)
  await wait('[data-trial-note]:has-text("Unverified report")')
  await wait('[data-trial-page]:has-text("Case 2 of 2")')
  await wait('[data-trial-finding]:has-text("disagree")')
  await page.locator('[data-trial-next]').press('Enter')
  await wait('[data-trial-title]:has-text("file was added")')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('[data-trial-detail] summary')
  assert.equal(await page.locator('#iris-trial li').count(), 4)
  await wait('[data-trial-counts]:has-text("Sends 0")')
  await page.waitForFunction(
    () =>
      document.querySelector('[data-trial-clear]').getBoundingClientRect().bottom <=
      document.querySelector('#sheet').getBoundingClientRect().bottom,
  )
  await shot('trial-phone')
  assert.ok(await page.locator('#iris-trial').evaluate((node) => node.scrollWidth <= node.clientWidth + 1))
  await click('[data-trial-clear]')
  assert.equal(await page.isVisible('[data-trial-story]'), false)
  const interrupted = { state: 'unconfirmed', calls: 3, verified: 16 }
  await chooseFile('outcome.json', interrupted)
  await wait('[data-trial-rule]:has-text("no reason")')
  await wait('[data-trial-page]:has-text("Attempts 3")')
  assert.equal(await page.isVisible('[data-trial-detail]'), false)
  assert.equal(await page.isVisible('[data-trial-next]'), false)
  await chooseFile('outcome.json', { ...interrupted, reason: 'format' })
  await wait('[data-trial-rule]:has-text("allowed test format")')
  await wait('[data-trial-finding]:has-text("Never retry")')
  await shot('outcome-phone')
  await page.locator('[data-trial-clear]').press('Enter')
  assert.ok(await page.locator('[data-trial-open]').evaluate((el) => document.activeElement === el))
  await chooseReport(sampleRows)
  await wait('[data-trial-detail]')
  await click('#iris-trial summary')
  await page.waitForFunction(() => !document.querySelector('[data-trial-title]').textContent)
  await page.setViewportSize({ width: 1280, height: 800 })
  assert.equal(await page.isChecked('[name=topics]'), true)
  assert.deepEqual(reads, [])
  phase = 'first release'
  await click('[data-resident-start]')
  await wait('[data-resident-tag]:text-is("v1.0.1")')
  await wait('[data-resident-hint]:has-text("handoff")')
  await click('[data-resident-follow]')
  await wait('[data-resident-follow]:text-is("Remove follow-up")')
  await shot('release')
  await click('[data-resident-fit]')
  await wait('[data-fit-evidence]:has-text("couldn’t match")')
  await click('[data-fit-question]')
  await wait('#chat-forward textarea')
  assert.match(await page.inputValue('#chat-forward textarea'), /Count turns/)
  assert.equal(sends.length, 0)
  await close()
  await click('#more')
  await click('#sheet [data-act=resident]')
  await click('[data-resident-visit]')
  await wait('#profile [data-act=resident]')
  await click('[data-brief-question]')
  await wait('[data-brief-answer]:has-text("Codex v1.0.1")')
  await click('[data-period=monday]')
  await click('[data-brief-source] summary')
  assert.equal(
    await page.inputValue('[data-brief-source] textarea'),
    'https://github.com/openai/codex/releases/tag/v1.0.1',
  )
  await shot('iris')
  await click('#profile [data-act=resident]')
  phase = 'duplicate'
  await click('[data-resident-run]')
  await wait('[data-resident-progress]:has-text("No new release")')
  assert.match(await page.innerText('[data-resident-position]'), /1 of 1/)
  await click('[data-resident-seen]')
  await wait('[data-resident-seen]:text-is("Read")')
  await close()
  await click('#profile [data-act=dismiss]')
  assert.ok(await page.isDisabled('#gather'))
  phase = 'second release'
  await click('#people .person:has-text("Iris")')
  await click('#profile [data-act=resident]')
  await click('[data-resident-run]')
  await wait('[data-resident-position]:has-text("of 2")')
  await close()
  await click('#profile [data-act=dismiss]')
  phase = 'standup'
  await click('#gather')
  await wait('.standup-card:has-text("v1.0.2")')
  await shot('standup')
  await click('.standup-card [data-act=resident]')
  await wait('[data-resident-tag]:text-is("v1.0.2")')
  await click('[data-resident-visit]')
  await wait('#profile [data-act=resident]')
  phase = 'restart'
  await page.goto('about:blank')
  await app.close()
  await recordHook(
    await projectKey(projectPath),
    'codex',
    {
      cwd: projectPath,
      session_id: 'private-example',
      agent_id: 'helper',
      hook_event_name: 'SubagentStop',
    },
    Date.now() - 60000,
  )
  app = await launch()
  await page.goto(app.url)
  await wait('#people .person:has-text("Iris")')
  assert.equal(reads.length, 3)
  phase = 'proposal'
  await click('#people .person:has-text("Iris")')
  await click('[data-brief-question]')
  await click('[data-period=follow]')
  await wait('[data-brief-answer]:has-text("Codex v1.0.1")')
  await click('[data-period=new]')
  await wait('[data-brief-answer]:has-text("Codex v1.0.2")')
  await wait('[data-brief-hint]:has-text("handoff")')
  await click('[data-brief-fit]')
  await wait('[data-fit-evidence]:has-text("helper activity")')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('fit-phone')
  await click('[data-fit-sources] summary')
  assert.equal(await page.locator('[data-fit-sources] textarea').count(), 2)
  await click('[data-fit-plan]')
  await page.setViewportSize({ width: 1280, height: 800 })
  await wait('#sheet [name=goal]')
  assert.match(await page.inputValue('#sheet [name=goal]'), /Codex v1\.0\.2.*handoff/)
  assert.match(
    await page.inputValue('#sheet [name=context]'),
    /github.com\/openai\/codex\/releases\/tag\/v1\.0\.2/,
  )
  const comparison = await page.inputValue('#sheet [name=context]')
  assert.match(comparison, /Keep the current relay/)
  assert.match(comparison, /v1\.0\.1/)
  assert.doesNotMatch(comparison, /helper activity|private-example/)
  await page.fill('#sheet [name=goal]', 'Edited, still a draft')
  await shot('proposal')
  assert.deepEqual(sessions, [])
  await close()
  phase = 'experiment brief'
  await click('[data-brief-fit]')
  await click('[data-fit-experiment]')
  await wait('#sheet [name=goal]')
  assert.match(await page.inputValue('#sheet [name=goal]'), /reversible experiment.*Codex v1\.0\.2/)
  const brief = await page.inputValue('#sheet [name=context]')
  assert.match(brief, /Planning only.*baseline.*independent reviewer/)
  assert.doesNotMatch(brief, /helper activity|private-example/)
  assert.deepEqual(sessions, [])
  await close()
  await click('#profile [data-act=dismiss]')
  phase = 'new conversation'
  await click('#people .person:has-text("Iris")')
  await click('#profile [data-act=resident]')
  await click('[data-resident-ask]')
  const first = page.locator('#chat-forward textarea')
  await first.fill('Draft only, for a new conversation')
  await click('[data-new-draft]')
  await click('[data-tools] summary')
  await page.fill('[data-tool-names]', 'garden-office-missing-command')
  await click('[data-tool-check]')
  await wait('[data-tool-results]:has-text("Not found")')
  assert.deepEqual(sessions, [])
  await click('[data-tools] summary')
  await click('label[data-provider=codex]')
  if (await page.isVisible('.chat-launch [data-preferences]:not([open]) summary'))
    await page.click('.chat-launch [data-preferences] summary')
  await page.fill('.chat-launch [name=nickname]', 'Rue')
  assert.equal(await page.inputValue('.chat-launch [name=topic]'), 'Iris · Codex')
  await page.check('.chat-launch [name=remember]')
  await click('[data-preview]')
  await click('[data-back]')
  await click('[data-preview]')
  await click('[data-trust]')
  await click('[data-open]')
  await wait('.cv-entry textarea')
  assert.equal(await page.inputValue('.cv-entry textarea'), 'Draft only, for a new conversation')
  assert.deepEqual(sends, [])
  await shot('draft')
  await page.fill('.cv-entry textarea', '')
  await click('[data-chat=back]')
  phase = 'question review'
  await click('#people .person:has-text("Iris")')
  await click('[data-brief-question]')
  await click('[data-brief-ask]')
  const prompt = page.locator('#chat-forward textarea')
  const url = 'https://github.com/openai/codex/releases/tag/v1.0.2'
  assert.ok((await prompt.inputValue()).endsWith(url))
  assert.deepEqual(sends, [])
  await prompt.fill('Discuss this sample only.\n' + url)
  await click('#chat-forward button.primary')
  await wait('.cv-feed:has-text("Sample reply")')
  assert.deepEqual(sends, ['Discuss this sample only.\n' + url])
  phase = 'experiment checkpoint'
  await click('[data-chat=pass]')
  await wait('[data-pass-provider]:enabled')
  await page.selectOption('[data-pass-provider]', 'claude')
  await click('[data-pass-guide] summary')
  await wait('[data-pass-finding]')
  await page.selectOption('[data-pass-finding]', { label: 'Codex v1.0.2 · Delegation' })
  await page.fill('[data-pass-next]', 'My own step')
  assert.ok(await page.isDisabled('[data-pass-insert]'))
  await page.fill('[data-pass-next]', '')
  await page.fill('[data-pass-note]', 'a'.repeat(7900))
  await click('[data-pass-insert]')
  await wait('[data-pass-status]:has-text("Shorten the note")')
  assert.equal(await page.inputValue('[data-pass-next]'), '')
  assert.equal((await page.inputValue('[data-pass-note]')).length, 7900)
  await page.fill('[data-pass-note]', 'Check the sample handoff.')
  await page.fill('[data-pass-evidence]', 'One simulated result at revision abc123.')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.locator('[data-pass-plans]').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await page.locator('[data-pass-insert]').press('Enter')
  await page.waitForFunction(() =>
    document.querySelector('[data-pass-next]').value.includes('One planning reply'),
  )
  const plan = await page.inputValue('[data-pass-next]')
  assert.ok(plan.includes(brief))
  assert.ok(plan.includes(url))
  assert.doesNotMatch(plan, /helper activity|private-example/)
  assert.equal(await page.isVisible('[data-pass-plans]'), false)
  await shot('experiment-checkpoint-phone')
  await click('[data-pass-preview]')
  await wait('[data-pass-trust]')
  assert.equal(
    await page.inputValue('[data-pass-note]'),
    'Check the sample handoff.\n\nEvidence\nOne simulated result at revision abc123.\n\nNext step\n' + plan,
  )
  assert.ok(await page.isDisabled('[data-pass-send]'))
  await click('[data-pass-back]')
  assert.equal(await page.inputValue('[data-pass-next]'), plan)
  await page.keyboard.press('Escape')
  assert.equal(sessions.length, 1)
  assert.equal(sends.length, 1)
  await page.setViewportSize({ width: 1280, height: 800 })
  await click('[data-chat=back]')
  phase = 'link a conversation and visit it'
  const talk = async () => {
    await click('#people .person:has-text("Iris")')
    await click('#profile [data-act=irisTalk]')
  }
  await talk()
  await wait('[data-discuss-choice]')
  assert.ok(await page.isDisabled('[data-discuss-link]'))
  await page.selectOption('[data-discuss-choice]', '0')
  assert.match(await page.innerText('[data-discuss-detail]'), /Rue.*Iris · Codex/)
  await click('[data-discuss-link]')
  await wait('[data-discuss-open]:has-text("Visit conversation")')
  await page.selectOption('[data-discuss-period]', 'week')
  await shot('linked')
  await click('[data-discuss-open]')
  await wait('.cv-feed:has-text("Sample reply")')
  const draft = await page.inputValue('.cv-entry textarea')
  assert.match(draft, /Last 7 days · 2 of 2 saved/)
  assert.ok(draft.includes(url))
  await page.fill('.cv-entry textarea', 'My own unsent message')
  await click('[data-chat=back]')
  await talk()
  await page.selectOption('[data-discuss-period]', 'follow')
  await click('[data-discuss-open]')
  await wait('#iris-discussion [role=status]:has-text("attention")')
  await click('[data-discuss-open]')
  await wait('.cv-entry textarea')
  assert.equal(await page.inputValue('.cv-entry textarea'), 'My own unsent message')
  assert.equal(sessions.length, 1)
  assert.equal(sends.length, 1)
  // Someone still open would come back alone after a restart. End this visit
  // so the saved link is all that is left.
  await click('[data-chat=end]')
  await click('.cv-danger')
  phase = 'resume with a draft'
  await page.goto('about:blank')
  await app.close()
  app = await launch()
  await page.goto(app.url)
  await click('#people .person:has-text("Iris")')
  await click('[data-brief-question]')
  await click('[data-brief-ask]')
  await click('[data-saved-draft] summary')
  assert.match(await page.innerText('[data-saved-draft]'), /Linked to Iris/)
  assert.match(await page.innerText('[data-saved-draft]'), /Rue.*Iris · Codex/)
  await click('[data-resume-draft]')
  await click('[data-preview]')
  await click('[data-back]')
  await click('[data-back-draft]')
  assert.ok((await page.inputValue('#chat-forward textarea')).endsWith(url))
  await click('[data-saved-draft] summary')
  await click('[data-resume-draft]')
  await click('[data-preview]')
  await click('[data-trust]')
  await click('[data-open]')
  await wait('.cv-entry textarea')
  assert.ok((await page.inputValue('.cv-entry textarea')).endsWith(url))
  assert.equal(sessions.length, 2)
  assert.equal(sessions[1], sessions[0])
  assert.equal(sends.length, 1)
  await click('[data-chat=end]')
  await click('.cv-danger')
  phase = 'reopen exact linked thread and unlink'
  await page.goto('about:blank')
  await app.close()
  app = await launch()
  await page.goto(app.url)
  await page.setViewportSize({ width: 390, height: 844 })
  await talk()
  await wait('[data-discuss-open]:has-text("Review and resume")')
  await page.selectOption('[data-discuss-period]', 'follow')
  await shot('linked-phone')
  await click('[data-discuss-open]')
  await click('[data-preview]')
  assert.equal(sessions.length, 2)
  assert.equal(await page.isDisabled('[data-open]'), true)
  await click('[data-trust]')
  await click('[data-open]')
  await wait('.cv-entry textarea')
  assert.ok((await page.inputValue('.cv-entry textarea')).endsWith('/v1.0.1'))
  assert.equal(sessions.length, 3)
  assert.equal(sessions[2], sessions[0])
  assert.equal(sends.length, 1)
  phase = 'pass one reviewed experiment after reconnect'
  await page.fill('.cv-entry textarea', 'Recheck the sample.')
  await click('[data-chat=send]')
  await wait('[data-chat=pass]')
  await click('[data-chat=pass]')
  await wait('[data-pass-provider]:enabled')
  await page.selectOption('[data-pass-provider]', 'claude')
  await page.fill('[data-pass-note]', 'Carry over this test only.')
  await click('[data-pass-guide] summary')
  await page.selectOption('[data-pass-finding]', { label: 'Codex v1.0.2 · Delegation' })
  await click('[data-pass-insert]')
  await page.locator('[data-pass-plans]').waitFor({ state: 'hidden' })
  assert.equal(await page.inputValue('[data-pass-next]'), plan)
  await click('[data-pass-preview]')
  await wait('[data-pass-trust]')
  assert.equal(sessions.length, 3)
  assert.equal(sends.length, 2)
  await click('[data-pass-trust]')
  await click('[data-pass-send]')
  await wait('.cv-previous:has-text("Codex")')
  await wait('.cv-who strong:has-text("Rue")')
  await wait('.cv-feed:has-text("Sample reply")')
  assert.equal(sessions.length, 4)
  assert.notEqual(sessions[3], sessions[0])
  assert.deepEqual(sends.slice(1), [
    'Recheck the sample.',
    'Carry over this test only.\n\nNext step\n' + plan,
  ])
  await click('[data-chat=back]')
  phase = 'unlink the original conversation'
  await talk()
  await wait('[data-discuss-open]:has-text("Review and resume")')
  await click('[data-discuss-clear]')
  await wait('[data-discuss-choice]')
  assert.match(await page.innerText('[data-discuss-choice]'), /Rue/)
  await close()
  await click('#profile [data-act=dismiss]')
  await page.setViewportSize({ width: 1280, height: 800 })
  phase = 'limit and failure'
  await click('#people .person:has-text("Iris")')
  await click('#profile [data-act=resident]')
  await click('[data-resident-run]')
  await wait('[data-resident-progress]:has-text("Last check failed")')
  await wait('[data-resident-state]:has-text("Daily limit")')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('phone')
  await click('[data-resident-pause]')
  await wait('[data-resident-resume]')
  phase = 'retirement'
  await click('[data-resident-history] summary')
  await click('[data-resident-edit]')
  await page.check('[name=quietDesk]')
  await page.uncheck('[name=topics]')
  await page.selectOption('[name=interval]', '12')
  await page.selectOption('[name=keep]', '1')
  await wait('[data-resident-removal]')
  await page.locator('[data-resident-truncate]').check()
  await click('[data-resident-save]')
  await wait('[data-resident-state]:has-text("Paused")')
  if (!(await page.isVisible('[data-resident-retire]'))) await click('[data-resident-history] summary')
  await wait('[data-resident-interval]:has-text("12")')
  assert.equal(await page.textContent('[data-resident-position]'), '1 of 1')
  await wait('[data-resident-quiet-desk]:has-text("desk only")')
  assert.equal(await page.isVisible('[data-resident-hint]'), false)
  await click('[data-resident-retire]')
  await click('[data-resident-confirm]')
  await wait('[data-resident-start]')
  await close()
  await page.locator('#profile [data-act=resident]').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#people .person:has-text("Iris")').count(), 0)
  phase = 'signed worker'
  await click('#more')
  await click('#sheet [data-act=resident]')
  await click('[data-worker-pair] summary')
  const { fingerprint, raw, issue } = workerFixture()
  const file = (raw) => ({ name: 'status.json', mimeType: 'application/json', buffer: Buffer.from(raw) })
  await page.setInputFiles('[data-worker-pair] input[type=file]', file(raw))
  await wait('[data-worker-summary]:has-text("Codex")')
  await page.fill('[data-worker-key]', 'a'.repeat(24))
  await click('[data-worker-connect]')
  await wait('[data-resident-note]:has-text("mismatch")')
  await page.fill('[data-worker-key]', fingerprint)
  await click('[data-worker-connect]')
  await wait('[data-resident-state]:has-text("Recent report")')
  assert.equal(await page.isVisible('[data-resident-run]'), false)
  await shot('paired-phone')
  await click('[data-worker-linked] summary')
  const report = async (raw) => {
    await page.setInputFiles('[data-worker-linked] input[type=file]', file(raw))
    await click('[data-worker-import]')
  }
  await report(raw)
  await wait('[data-resident-note]:has-text("Already")')
  await page.evaluate((raw) => {
    window.showOpenFilePicker = async () => [{ getFile: async () => new File([raw], 'status.json') }]
  }, issue(2))
  await click('[data-worker-follow]')
  await wait('[data-worker-status]:has-text("Following")')
  await click('[data-worker-follow]')
  await wait('[data-worker-status]:has-text("stopped")')
  phase = 'local experiment decisions'
  for (const [key, label] of [
    ['defer', 'Deferred'],
    ['reopen', 'Published'],
    ['keep', 'Keeping current'],
  ]) {
    await click('[data-resident-fit]')
    await click('[data-fit-decision] summary')
    await click('[data-fit-' + key + ']')
    await page.locator('#sheet').waitFor({ state: 'hidden' })
    await click('#more')
    await click('#sheet [data-act=resident]')
    await wait('[data-resident-published]:has-text("' + label + '")')
  }
  await click('[data-worker-linked] summary')
  await report(issue(3, {}, true))
  await wait('[data-resident-state]:has-text("Worker stopped")')
  await click('[data-resident-history] summary')
  await click('[data-resident-retire]')
  await click('[data-resident-confirm]')
  await wait('[data-resident-note]:has-text("Disconnected")')
  assert.deepEqual(reads, Array(4).fill('codex'))
  phase = 'review research and save matched measurements'
  const before = sends.length
  await page.selectOption('[name=source]', 'papers')
  await wait('[data-resident-privacy]:has-text("Hugging Face")')
  await page.locator('[name=quiet]').uncheck()
  await page.fill('[name=budget]', '8')
  await page.check('[name=topics]')
  assert.equal(reads.length, 4)
  await click('[data-resident-start]')
  await wait('[data-resident-tag]:has-text("2612.12345")')
  await click('[data-resident-fit]')
  await click('[data-fit-sources] summary')
  assert.equal(await page.inputValue('[data-fit-sources] textarea'), 'https://arxiv.org/abs/2612.12345')
  await click('[data-fit-trial] summary')
  for (const [field, value] of Object.entries({
    cases: 3,
    before: 2,
    after: 3,
    beforeCalls: 12,
    afterCalls: 10,
  })) {
    await page.fill('[data-fit-trial] input[name=' + field + ']', String(value))
  }
  await click('[data-fit-trial] button[type=submit]')
  await page.locator('#sheet').waitFor({ state: 'hidden' })
  await click('#more')
  await click('#sheet [data-act=resident]')
  await click('[data-resident-fit]')
  await wait('[data-fit-trial] summary:has-text("2/3 → 3/3")')
  await close()
  assert.equal(sends.length, before)
  assert.deepEqual(reads, [...Array(4).fill('codex'), 'papers'])
  assert.deepEqual(issues, [])
  console.log(
    'Resident passed. Release checks, standup, proposal, linked chat, catch-up, draft protection, three restarts, retirement and research measurements.',
  )
} catch (error) {
  console.error('Resident check failed during', phase, issues, error.message)
  process.exitCode = 1
} finally {
  await browser?.close()
  await app?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
