// Exercise the actual composer with a fake private adapter. No microphone,
// speech service, local projects or messages leave this offline fixture.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { fixturePage } from './fixture-site.mjs'
import { assembleSite } from './site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' } } })
const browser = await chromium.launch({ channel: values.channel })
try {
  const files = await assembleSite()
  files.set(
    'composer.html',
    Buffer.from(
      '<link rel="stylesheet" href="studio.css"><link rel="stylesheet" href="conversation.css"><div id="conversation" style="width:330px;height:670px"></div>',
    ),
  )
  const { page, base, issues } = await fixturePage(browser, files, { width: 380, height: 840 })
  await page.goto(base + 'composer.html')
  await page.evaluate(async () => {
    const { conversationPanel } = await import('./conversation.js')
    window.sent = 0
    window.states = []
    window.aborted = []
    window.addEventListener('garden-voice', (e) => states.push(e.detail?.kind ?? 'off'))
    window.gardenDesktop = {
      dictation: {
        local: true,
        start: async () => true,
        finish: () =>
          new Promise((done) => {
            window.deliver = done
          }),
        cancel: (id) => aborted.push(id),
      },
    }
    class Utterance {
      constructor(text) {
        this.text = text
      }
    }
    window.SpeechSynthesisUtterance = Utterance
    const synth = new EventTarget()
    synth.getVoices = () =>
      ['default', 'alternate', 'remote'].map((name) => ({
        name,
        voiceURI: name,
        lang: navigator.language,
        localService: name !== 'remote',
      }))
    synth.speak = (u) => {
      window.utterance = u
      window.reading = u.text
      window.selectedVoice = u.voice.voiceURI
    }
    synth.cancel = () => (window.reading = null)
    Object.defineProperty(window, 'speechSynthesis', { value: synth })
    window.panel = conversationPanel({
      root: document.querySelector('#conversation'),
      send() {
        sent++
      },
      voice: true,
      dismiss: () => {},
    })
    window.desk = {
      id: 'desk-a',
      session: 'first',
      provider: 'claude',
      name: 'Ada',
      turn: 1,
      state: 'idle',
      messages: [{ type: 'text', text: 'Done' }],
    }
    panel.show(desk)
  })
  const field = page.locator('.cv-entry textarea')
  const mic = page.locator('.cv-voice').first()
  const read = page.locator('.cv-voice').last()
  const picker = page.locator('.cv-voice-picker')
  assert.equal(await picker.locator('option').count(), 3)
  const expand = page.locator('[data-chat=focus]')
  assert.equal(await picker.isVisible(), false)
  await expand.click()
  await picker.selectOption('alternate')
  await expand.click()
  await field.fill('Draft')
  await page.evaluate(() => {
    const room = document.createElement('button')
    room.textContent = 'Office'
    document.body.append(room)
    room.focus()
  })
  await page.keyboard.down('Control')
  await page.keyboard.down('Shift')
  await page.keyboard.down('KeyM')
  await page.waitForSelector('.cv-voice[aria-pressed=true]')
  for (const key of ['KeyM', 'Shift', 'Control']) await page.keyboard.up(key)
  await page.evaluate(() => deliver('only'))
  await page.waitForFunction(() => document.querySelector('.cv-entry textarea').value === 'Draft only')
  assert.equal(await page.evaluate(() => sent), 0)
  await field.fill('Hello')
  await mic.focus()
  await page.keyboard.down('Space')
  await page.waitForSelector('.cv-voice[aria-pressed=true]')
  await page.keyboard.up('Space')
  await page.evaluate(() => deliver('Maya'))
  await page.waitForFunction(() => document.querySelector('.cv-entry textarea').value === 'Hello Maya')
  assert.equal(await page.evaluate(() => sent), 0)
  await read.click()
  assert.equal(await page.evaluate(() => reading), 'Done')
  assert.equal(await page.evaluate(() => selectedVoice), 'alternate')
  await page.keyboard.down('Control')
  await page.keyboard.down('Shift')
  await page.keyboard.down('KeyM')
  await page.waitForSelector('.cv-voice[aria-pressed=true]')
  assert.equal(await page.evaluate(() => reading), null)
  for (const key of ['KeyM', 'Shift', 'Control']) await page.keyboard.up(key)
  await page.evaluate(() => deliver('Wait'))
  await page.waitForFunction(() => document.querySelector('.cv-entry textarea').value.endsWith('Wait'))
  await read.click()
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => reading), null)
  await mic.hover()
  await page.mouse.down()
  await page.mouse.up()
  await page.evaluate(() => {
    panel.show({ ...desk, id: 'desk-b', session: 'second' })
    deliver('Late words')
  })
  assert.equal(await field.inputValue(), '')
  await mic.focus()
  await page.keyboard.down('Space')
  await page.evaluate(() =>
    panel.show({
      ...desk,
      id: 'desk-b',
      session: 'second',
      state: 'waiting',
      prompts: [{ key: 'approve', type: 'approval', title: 'Review', options: ['deny', 'allow'] }],
    }),
  )
  await page.keyboard.up('Space')
  assert.equal(await mic.isVisible(), false)
  assert.equal(await page.evaluate(() => states.at(-1)), 'off')
  assert.equal(await page.evaluate(() => aborted.length), 2)
  assert.equal(await page.evaluate(() => sent), 0)
  await page.evaluate(() => panel.hide())
  await page.evaluate(async () => {
    const { morningRounds } = await import('./morning-rounds.js')
    const story = document.createElement('section')
    document.body.append(story)
    const page = (html) => {
      story.innerHTML = html
    }
    const cards = ['First', 'Second', 'Last'].map((title) => ({ title, text: 'Report', action: 'Visit' }))
    await morningRounds({ story, page, active: () => true, project: 'Office' }, cards, () => {
      sent++
    })
  })
  await page.getByRole('button', { name: 'Read the round' }).click()
  assert.equal(await page.evaluate(() => reading), 'First. Report')
  await page.evaluate(() => utterance.onend())
  assert.equal(await page.evaluate(() => reading), 'Second. Report')
  await page.keyboard.press('Escape')
  await page.evaluate(() => utterance.onend())
  assert.equal(await page.evaluate(() => reading), null)
  assert.equal(await page.locator('section h3').textContent(), 'Second')
  assert.equal(await page.evaluate(() => sent), 0)
  await page.goto(base + '#conversation')
  await page.waitForSelector('#conversation .cv-action')
  assert.equal(await page.locator('.cv-voice').count(), 0)
  assert.deepEqual(issues, [])
  console.log('Local voice draft, interruption, desk switch, approval and demo isolation passed.')
} finally {
  await browser.close()
}
