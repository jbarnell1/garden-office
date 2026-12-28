// Real office, isolated state, synthetic chats and a simulated native picker.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-resume-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'private')
const browser = await chromium.launch({ channel: values.channel, headless: true })
async function check(phone) {
  const projectPath = join(root, phone ? 'Handheld' : 'Laptop')
  const sibling = join(root, phone ? 'Archive' : 'Library')
  await mkdir(projectPath)
  await mkdir(sibling)
  const hostId = randomUUID()
  const launches = []
  const queries = []
  const lookups = []
  const launch = () => startServer({
    projectPath,
    native: true,
    conversationAdapters: {
      find: async (provider) => ({ file: 'sample-' + provider, stamp: 'fixture' }),
      discover: async (cwd) => {
        lookups.push(cwd)
        return cwd !== sibling
          ? []
          : [{ hostId, title: 'Willow', at: Date.now(), stamp: 'stable', readOnly: false }]
      },
      async open(provider, { cwd, resumeId, emit, model, mode, listOnly }) {
        if (listOnly) {
          queries.push({provider,cwd})
          return [{cwd,id:hostId,ephemeral:false,source:'cli',updatedAt:Math.floor(Date.now()/1000),status:{type:'notLoaded'},name:'Rowan'}]
        }
        const visit = { provider, cwd, resumeId, model, mode }
        launches.push(visit)
        emit({ type: 'ready', hostId: resumeId, model })
        return {
          async close() {
            visit.closed = true
          },
          async send() {
            throw Error('No messages expected')
          },
        }
      },
    },
  })
  let app = await launch()
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 850 },
    reducedMotion: 'reduce',
  })
  const errors = []
  page.setDefaultTimeout(20000)
  page.on('response', (response) => {
    if (response.status() >= 400)
      errors.push(response.status() + ' ' + new URL(response.url()).pathname.split('/').at(-1))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (s) => page.click(s)
  const wait = (s) => page.waitForSelector(s)
  const shot = async (name) => {
    if (values.shots)
      await page.screenshot({ path: join(values.shots, 'resume-' + (phone ? 'phone-' : '') + name + '.png') })
  }
  try {
    await page.exposeFunction('pickSampleFolder', (remember) => app.workspaces.connect(sibling, remember))
    await page.addInitScript(() => {
      window.gardenDesktop = { chooseWorkspace: window.pickSampleFolder, projects: async () => [] }
    })
    await page.goto(app.url)
    await wait('#add-chat')
    await click('#add-chat')
    await click('[data-provider=claude]')
    assert.equal(await page.isVisible('[name=nickname]'), false)
    assert.equal(await page.isChecked('[name=remember]'), true)
    await click('[data-preview]')
    await wait('[data-trust]')
    assert.equal(launches.length, 0)
    assert.equal(await page.isDisabled('[data-open]'), true)
    await click('[data-back]')
    await wait('[name=nickname]')
    await click('[data-preferences] summary')
    await click('[data-manage]')
    await click('[data-persist]')
    await click('[data-pick]')
    await page.waitForSelector('select[name=tree] option:nth-child(2)', { state: 'attached' })
    await page.waitForFunction(() => !!document.querySelector('[name=tree]')?.value)
    await shot('setup')
    assert.deepEqual(lookups, [])
    await click('[data-browse]')
    await wait('button.chat-card:has-text("Willow")')
    assert.deepEqual(lookups, [sibling])
    await click('[data-provider=codex]')
    await click('[data-browse]')
    await wait('[data-history-review]')
    assert.equal(queries.length,0)
    await click('[data-browse]')
    await wait('button.chat-card:has-text("Rowan")')
    assert.deepEqual(queries,[{provider:'codex',cwd:sibling}])
    assert.equal(launches.length,0)
    assert.equal(await page.isVisible('[data-background]'), false)
    assert.equal(await page.isVisible('button.chat-card:has-text("Willow")'), false)
    await click('[data-provider=claude]')
    assert.equal(await page.isVisible('button.chat-card:has-text("Willow")'), false)
    assert.deepEqual(lookups, [sibling])
    await click('[data-browse]')
    await wait('button.chat-card:has-text("Willow")')
    await shot('picker')
    await click('button.chat-card:has-text("Willow")')
    await page.fill('[data-topic]', 'API review')
    await click('[data-continue]')
    await wait('[data-trust]')
    assert.equal(launches.length, 0)
    await click('[data-back]')
    await wait('input[name=nickname][value=Willow]')
    await page.selectOption('[name=preset]', 'sonnet')
    await page.selectOption('[name=mode]', 'plan')
    await click('[data-preview]')
    await wait('[data-trust]')
    assert.equal(launches.length, 0)
    await shot('check')
    await click('[data-trust]')
    await click('[data-open]')
    await wait('.cv-who strong:text-is("Willow")')
    assert.deepEqual(launches, [
      { provider: 'claude', cwd: sibling, resumeId: hostId, model: 'sonnet', mode: 'plan' },
    ])
    await page.fill('.cv-entry textarea', 'Draft in progress')
    await click('[data-chat=options]')
    await wait('[name=mode]')
    assert.equal(await page.inputValue('[name=mode]'), 'plan')
    await page.selectOption('[name=preset]', 'opus')
    await shot('settings')
    await click('.chat-setup button.primary')
    await wait('.cv-model:has-text("opus")')
    assert.equal(await page.inputValue('.cv-entry textarea'), 'Draft in progress')
    assert.equal(launches.length, 2)
    assert.ok(launches[0].closed)
    assert.equal(launches[1].resumeId, hostId)
    assert.equal(launches[1].mode, 'plan')
    assert.deepEqual(errors, [])
    await shot('chat')
    const beforePicker = lookups.length
    await click('[data-chat=new]')
    await wait('button.chat-card:has-text("Willow")')
    assert.equal(lookups.length, beforePicker)
    await page.selectOption('[name=tree]', '')
    await wait('details.linked-chats summary')
    assert.equal(await page.isVisible('button.chat-card:has-text("Willow")'),false)
    await page.fill('[data-return] input[type=search]', 'Willow')
    await wait('details.linked-chats[open] button.chat-card:has-text("Willow")')
    assert.equal(lookups.length, beforePicker)
    await shot('existing')
    await click('button.chat-card:has-text("Willow")')
    await wait('.cv-who strong:text-is("Willow")')
    assert.equal(await page.inputValue('.cv-entry textarea'), 'Draft in progress')
    assert.equal(launches.length, 2)
    await click('#projectSwitch')
    await click('[data-workspaces]')
    await wait('[data-workspace] .workspace-row:has-text("Saved")')
    assert.equal(await page.locator('[data-workspace] .workspace-row').count(), 1)
    await click('[data-workspace] [data-back]')
    await wait('#projectShelf')
    // Close the whole office with Willow still here. She is back at her desk
    // next time, with nothing to review and nothing sent.
    await page.goto('about:blank')
    await app.close()
    assert.ok(launches[1].closed)
    app = await launch()
    await page.goto(app.url)
    await wait('#people .person:has-text("Willow")')
    assert.equal(launches.length, 3)
    assert.deepEqual(
      [launches[2].resumeId, launches[2].cwd, launches[2].mode],
      [hostId, sibling, 'plan'],
    )
    await shot('back')
    // Ending the conversation is what sends someone home.
    await click('#people .person:has-text("Willow")')
    await wait('.cv-who strong:text-is("Willow")')
    await click('[data-chat=end]')
    await click('.cv-danger')
    await page.goto('about:blank')
    await app.close()
    app = await launch()
    await page.goto(app.url)
    await wait('#add-chat')
    await page.waitForTimeout(1500)
    assert.equal(launches.length, 3)
    assert.equal(await page.locator('#people .person:has-text("Willow")').count(), 0)
    assert.deepEqual(errors, [])
    console.log(phone ? 'Phone' : 'Laptop', 'verified')
  } catch (error) {
    await shot('error')
    console.error(errors, (await page.locator('body').innerText()).slice(-900))
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}
try {
  await check(false)
  await check(true)
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
